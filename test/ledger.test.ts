import { PGlite } from "@electric-sql/pglite";
import fc from "fast-check";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { readInvoice } from "../src/invoice.ts";
import { Ledger } from "../src/ledger.ts";
import { makeReading, type Draft, type EntryDraft } from "../src/reading.ts";

// One Postgres for the file, because starting it is slow; fresh tables for every test.
const db = new PGlite();
let ledger: Ledger;
beforeEach(async () => {
  await db.exec("drop schema public cascade; create schema public;");
  ledger = await Ledger.open(db);
});
afterAll(() => db.close());

const draft = (over: Partial<EntryDraft> = {}): EntryDraft => ({
  kind: "entry", key: "a:0", label: "resin", cents: 6000, direction: "out", book: "business", problem: null, ...over,
});
const reading = (...drafts: Draft[]) => makeReading("said", drafts, []);
const yes = { save: true } as const;

describe("confirm", () => {
  it("saves with the sign that goes with the direction, in the right book only", async () => {
    await ledger.confirm(reading(draft(), draft({ key: "a:1", direction: "in", cents: 9000 })), { "a:0": yes, "a:1": yes });
    expect((await ledger.entries()).map((e) => e.amount_cents)).toEqual([-6000, 9000]);
    expect(await ledger.balance("business")).toBe(3000);
    expect(await ledger.balance("personal")).toBe(0);
  });

  it("does not guess an open question", async () => {
    const open = reading(draft({ direction: null, book: null }));
    await expect(ledger.confirm(open, { "a:0": yes })).rejects.toThrow(/come in or go out/);
    await expect(ledger.confirm(open, { "a:0": { save: true, direction: "in" } })).rejects.toThrow(/which book/);
    await ledger.confirm(open, { "a:0": { save: true, direction: "in", book: "personal" } });
    expect(await ledger.balance("personal")).toBe(6000);
  });

  it("saves everything or nothing", async () => {
    const two = reading(draft(), draft({ key: "a:1", label: "wax" }));
    await expect(ledger.confirm(two, { "a:0": yes })).rejects.toThrow(/no decision for "wax"/);
    expect(await ledger.entries()).toEqual([]);
    await ledger.confirm(two, { "a:0": yes, "a:1": { save: false } });
    expect(await ledger.entries()).toHaveLength(1);
  });

  it("needs the warnings to be seen, and never saves a refused reading", async () => {
    const odd = makeReading("said", [draft()], ["9 was said but no entry uses it"]);
    await expect(ledger.confirm(odd, { "a:0": yes })).rejects.toThrow(/not been reviewed/);
    await ledger.confirm(odd, { "a:0": yes }, { warningsSeen: true });
    await expect(ledger.confirm(reading(), {}, { warningsSeen: true })).rejects.toThrow(/nothing to save/);
  });

  it("treats a double tap as one save, and a reused key as an error", async () => {
    await ledger.confirm(reading(draft()), { "a:0": yes });
    await ledger.confirm(reading(draft()), { "a:0": yes });
    expect(await ledger.balance("business")).toBe(-6000);
    await expect(ledger.confirm(reading(draft({ cents: 7000 })), { "a:0": yes })).rejects.toThrow(/already used/);
  });
});

describe("void", () => {
  beforeEach(() => ledger.confirm(reading(draft()), { "a:0": yes }));

  it("adds the opposite entry, keeps the original, and works once", async () => {
    await ledger.voidEntry(1, "wrong amount");
    const rows = await ledger.entries();
    expect(rows.map((e) => [e.amount_cents, e.voids_id])).toEqual([[-6000, null], [6000, 1]]);
    expect(await ledger.balance("business")).toBe(0);
    await expect(ledger.voidEntry(1, "again")).rejects.toThrow(/already void/);
    await expect(ledger.voidEntry(2, "undo")).rejects.toThrow(/cannot be voided/);
  });

  it.each([
    "delete from entries", "update entries set amount_cents = 1",
    "truncate entries, transfers", "delete from transfers",
  ])("the database itself refuses: %s", async (statement) => {
    await expect(db.exec(statement)).rejects.toThrow(/append-only/);
  });
});

it("a transfer moves money between the books and never changes the total", async () => {
  const books = fc.constantFrom(["business", "personal"] as const, ["personal", "business"] as const);
  let run = 0;
  await fc.assert(fc.asyncProperty(fc.integer({ min: 1, max: 1_000_000 }), books, async (cents, [from, to]) => {
    const before = await ledger.balance(to);
    const key = `t:${run++}`;
    await ledger.confirm(reading({ kind: "transfer", key, label: "x", cents, from, to }), { [key]: yes });
    expect(await ledger.balance(to)).toBe(before + cents);
    expect((await ledger.balance("business")) + (await ledger.balance("personal"))).toBe(0);
  }), { numRuns: 50 });
});

describe("invoice", () => {
  const line = (item: string, quantity: string, unitPrice: string, subtotal: string) => ({ item, quantity, unitPrice, subtotal });

  it("accepts a page that adds up, with a fractional quantity", async () => {
    const page = { lines: [line("resin", "2", "46,00", "92,00"), line("cloth", "1,5", "18,00", "27,00")], total: "119,00" };
    const result = readInvoice(page, "inv");
    expect(result.status).toBe("ready");
    await ledger.confirm(result, { "inv:0": yes, "inv:1": yes });
    expect(await ledger.balance("business")).toBe(-11900);
  });

  it("blocks a line that does not multiply, even if the total matches", async () => {
    const result = readInvoice({ lines: [line("cloth", "1,5", "18,00", "21,00")], total: "21,00" }, "inv");
    expect(result.status).toBe("review");
    await expect(ledger.confirm(result, { "inv:0": yes }, { warningsSeen: true })).rejects.toThrow(/cannot be saved/);
  });

  it("warns when a line is missing or unreadable", () => {
    const missing = readInvoice({ lines: [line("resin", "2", "46,00", "92,00")], total: "119,00" }, "inv");
    expect(missing.warnings).toEqual(["lines add up to $92.00, the page says $119.00"]);
    const smudged = readInvoice({ lines: [line("resin", "2", "46,00", "9?")], total: "??" }, "inv");
    expect(smudged.status).toBe("refused");
    expect(smudged.warnings).toHaveLength(2);
  });
});
