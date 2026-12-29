import { readFileSync } from "node:fs";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import type { Direction } from "./direction.ts";
import type { Book, Draft, Reading } from "./reading.ts";

export interface EntryRow {
  id: number;
  book: Book;
  amount_cents: number;
  label: string;
  source: string;
  key: string;
  voids_id: number | null;
}

/** What the person said about one draft. `direction` and `book` answer a question or correct a guess. */
export type Decision = { save: false } | { save: true; direction?: Direction; book?: Book };

export class LedgerError extends Error {}

const SCHEMA = new URL("./schema.sql", import.meta.url);

/** The only code that writes money. Balances are always added up from the rows. */
export class Ledger {
  private readonly db: PGlite;

  private constructor(db: PGlite) {
    this.db = db;
  }

  /** Create the tables in an empty Postgres, in memory by default. */
  static async open(db = new PGlite()): Promise<Ledger> {
    await db.exec(readFileSync(SCHEMA, "utf8"));
    return new Ledger(db);
  }

  /**
   * Save what the person approved: all of it or none. Every draft needs a decision,
   * and warnings have to be accepted explicitly.
   */
  async confirm(reading: Reading, decisions: Record<string, Decision>, options = { warningsSeen: false }) {
    if (reading.status === "refused") throw new LedgerError("nothing to save");
    if (reading.warnings.length > 0 && !options.warningsSeen) {
      throw new LedgerError("the warnings have not been reviewed");
    }
    await this.db.transaction(async (tx) => {
      for (const draft of reading.drafts) {
        const decision = decisions[draft.key];
        if (!decision) throw new LedgerError(`no decision for "${draft.label}"`);
        if (decision.save) await saveDraft(tx, draft, decision, reading.source);
      }
    });
  }

  /** Cancel an entry by adding its opposite. The original row stays. */
  async voidEntry(id: number, reason: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const { rows } = await tx.query<EntryRow>("select * from entries where id = $1", [id]);
      const original = rows[0];
      if (!original) throw new LedgerError(`no entry ${id}`);
      if (original.voids_id !== null) throw new LedgerError("a void cannot be voided");
      const added = await tx.query(
        `insert into entries (book, amount_cents, label, source, key, voids_id)
         values ($1, $2, $3, $4, $5, $6) on conflict do nothing returning id`,
        [original.book, -original.amount_cents, `void: ${original.label}`, reason, `void:${id}`, id],
      );
      if (added.rows.length === 0) throw new LedgerError(`entry ${id} is already void`);
    });
  }

  async balance(book: Book): Promise<number> {
    const { rows } = await this.db.query<{ cents: string }>(
      `select (coalesce((select sum(amount_cents) from entries where book = $1), 0)
             + coalesce((select sum(amount_cents) from transfers where to_book = $1), 0)
             - coalesce((select sum(amount_cents) from transfers where from_book = $1), 0))::text as cents`,
      [book],
    );
    return Number(rows[0]!.cents);
  }

  async entries(): Promise<EntryRow[]> {
    return (await this.db.query<EntryRow>("select * from entries order by id")).rows;
  }

  async close(): Promise<void> {
    await this.db.close();
  }
}

async function saveDraft(tx: Transaction, draft: Draft, answer: { direction?: Direction; book?: Book }, source: string) {
  if (draft.kind === "transfer") {
    return insertOnce(tx, "transfers", draft.key, {
      from_book: draft.from, to_book: draft.to, amount_cents: draft.cents, label: draft.label, source,
    });
  }
  if (draft.problem) throw new LedgerError(`"${draft.label}" cannot be saved: ${draft.problem}`);
  const direction = answer.direction ?? draft.direction;
  const book = answer.book ?? draft.book;
  if (!direction) throw new LedgerError(`"${draft.label}": did the money come in or go out?`);
  if (!book) throw new LedgerError(`"${draft.label}": which book?`);
  const amount_cents = direction === "in" ? draft.cents : -draft.cents;
  return insertOnce(tx, "entries", draft.key, { book, amount_cents, label: draft.label, source });
}

/** A repeated key with the same content is a retry. With different content it is a bug. */
async function insertOnce(
  tx: Transaction,
  table: "entries" | "transfers",
  key: string,
  row: Record<string, string | number>,
) {
  const columns = Object.keys(row);
  const marks = columns.map((_, i) => `$${i + 2}`).join(", ");
  const added = await tx.query(
    `insert into ${table} (key, ${columns.join(", ")}) values ($1, ${marks})
     on conflict (key) do nothing returning id`,
    [key, ...Object.values(row)],
  );
  if (added.rows.length > 0) return;
  const { rows } = await tx.query<Record<string, unknown>>(`select * from ${table} where key = $1`, [key]);
  if (columns.some((c) => rows[0]?.[c] !== row[c])) {
    throw new LedgerError(`key ${key} was already used for something else`);
  }
}
