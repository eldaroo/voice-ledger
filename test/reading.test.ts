import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sentenceTable } from "../scripts/table.ts";
import { directionFromWords } from "../src/direction.ts";
import { FakeModel } from "../src/model.ts";
import { formatCents, MAX_CENTS, parseCents } from "../src/money.ts";
import { readSentence } from "../src/reading.ts";
import { SENTENCES } from "./sentences.ts";

const read = (sentence: string, reply: unknown) =>
  readSentence(new FakeModel([{ sentence, reply }]), sentence, "t");
const entry = (amount: string) => ({ kind: "entry", label: "x", direction: "out", book: "business", amount });

describe("tricky sentences", () => {
  it.each(SENTENCES)("$status: $sentence", async ({ sentence, reply, status, cents }) => {
    const reading = await read(sentence, reply);
    expect(reading.status).toBe(status);
    expect(reading.drafts.map((d) => d.cents)).toEqual(cents);
  });

  it("SENTENCES.md matches the cases", () => {
    const file = readFileSync(new URL("../SENTENCES.md", import.meta.url), "utf8");
    expect(file.replaceAll("\r\n", "\n")).toBe(sentenceTable());
  });
});

describe("money text", () => {
  it.each([
    ["40", 4000], ["$40", 4000], ["40,5", 4050], ["1.000", 100000], ["1,000", 100000],
    ["1.234.567,89", 123456789], ["60.", 6000],
  ])("%s", (text, cents) => expect(parseCents(text)).toBe(cents));

  it.each(["", "abc", "-5", "1.2345", "1,234,56", "12.34.567", "0.500", "1 500", "40 x 3", "99999999999"])(
    "refuses %j", (text) => expect(parseCents(text)).toBeNull(),
  );

  it("reads back everything it prints", () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: MAX_CENTS }), (c) => parseCents(formatCents(c)) === c));
  });
});

describe("what the model may not do", () => {
  it("never yields an amount that was not said", async () => {
    const amount = fc.integer({ min: 1, max: 99999 });
    await fc.assert(fc.asyncProperty(amount, amount, async (said, claimed) => {
      const reading = await read(`Gasté ${said} en lija`, { items: [entry(String(claimed))] });
      expect(reading.drafts.map((d) => d.cents)).toEqual(said === claimed ? [said * 100] : []);
    }));
  });

  it("refuses a malformed reply and a model that is down", async () => {
    for (const reply of [null, "ok", { items: [{ ...entry("10"), direction: "sideways" }] }, { items: [{ ...entry("10"), amount: 10 }] }]) {
      expect((await read("Gasté 10", reply)).status).toBe("refused");
    }
    expect((await readSentence(new FakeModel([]), "Gasté 10", "t")).status).toBe("refused");
  });

  it("refuses a transfer from a book to itself", async () => {
    const reply = { items: [{ kind: "transfer", label: "x", from: "personal", to: "personal", amount: "10" }] };
    expect((await read("Pasé 10 a personal", reply)).status).toBe("refused");
  });

  it("notices money left out next to a transfer", async () => {
    const reply = { items: [{ kind: "transfer", label: "x", from: "business", to: "personal", amount: "50" }] };
    expect((await read("Pasé 50 a personal y gasté 8 en pan", reply)).status).toBe("review");
  });
});

it.each([
  ["Me pagó 80 por la tabla", "in"],
  ["Pagó 80 por la tabla", "out"],
  ["acabo de vender una tabla", "in"],
  ["arreglé la ventana", null], // window, not "venta" (sale)
  ["caño de cobre", null], // copper, not "cobré" (I charged)
  ["vendí una y compré otra", null],
])("direction of %j is %s", (sentence, expected) => expect(directionFromWords(sentence)).toBe(expected));
