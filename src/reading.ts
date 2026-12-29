import { directionFromWords, type Direction } from "./direction.ts";
import { modelReply, type ModelItem, type SentenceModel } from "./model.ts";
import { MAX_CENTS, parseCents } from "./money.ts";
import { hasAmountWords, SaidNumbers, saysEach } from "./said.ts";

export type Book = "business" | "personal";

export interface EntryDraft {
  kind: "entry";
  key: string;
  label: string;
  cents: number; // always positive; the sign comes from `direction` when saved
  direction: Direction | null; // null means "ask"
  book: Book | null; // null means "ask"
  problem: string | null; // a draft with a problem can be dropped but not saved
}

export interface TransferDraft {
  kind: "transfer";
  key: string;
  label: string;
  cents: number;
  from: Book;
  to: Book;
}

export type Draft = EntryDraft | TransferDraft;

/**
 * ready   - complete, waiting for a yes
 * ask     - a direction or a book is missing
 * review  - something does not add up; the person has to look at the warnings
 * refused - nothing here can be saved
 */
export interface Reading {
  status: "ready" | "ask" | "review" | "refused";
  source: string;
  drafts: Draft[];
  warnings: string[];
}

export function makeReading(source: string, drafts: Draft[], warnings: string[]): Reading {
  const asks = drafts.some((d) => d.kind === "entry" && (!d.direction || !d.book));
  const status = drafts.length === 0 ? "refused" : warnings.length ? "review" : asks ? "ask" : "ready";
  return { status, source, drafts, warnings };
}

/** `id` identifies this capture. Confirming the same id twice saves it once. */
export async function readSentence(model: SentenceModel, sentence: string, id: string): Promise<Reading> {
  const refuse = (why: string) => makeReading(sentence, [], [why]);
  if (new SaidNumbers(sentence).isEmpty) return refuse("no amount in digits");
  if (hasAmountWords(sentence)) return refuse("amount partly in words");

  let raw: unknown;
  try {
    raw = await model.read(sentence);
  } catch {
    return refuse("the model did not answer");
  }
  const reply = modelReply.safeParse(raw);
  if (!reply.success) return refuse("the model reply has the wrong shape");
  return checkItems(sentence, reply.data.items, id);
}

function checkItems(sentence: string, items: ModelItem[], id: string): Reading {
  const said = new SaidNumbers(sentence);
  const drafts: Draft[] = [];
  const warnings: string[] = [];

  items.forEach((item, index) => {
    const cents = resolveCents(item, said);
    if (cents === null) {
      warnings.push(`"${item.label}": amount was not said`);
      return;
    }
    const base = { key: `${id}:${index}`, label: item.label, cents };
    if (item.kind === "transfer") {
      if (item.from === item.to) warnings.push(`"${item.label}": transfer needs two different books`);
      else drafts.push({ ...base, kind: "transfer", from: item.from, to: item.to });
      return;
    }
    // With one entry, the verb in the sentence is about that entry. If it disagrees
    // with the model, neither wins: ask.
    const verb = items.length === 1 ? directionFromWords(sentence) : null;
    const direction = verb && item.direction && verb !== item.direction ? null : item.direction;
    drafts.push({ ...base, kind: "entry", direction, book: item.book, problem: null });
  });

  for (const number of said.unused) warnings.push(`${number} was said but no entry uses it`);
  if (saysEach(sentence) && !items.some((i) => i.kind === "entry" && i.quantity)) {
    warnings.push("a price per unit was said but no quantity was read");
  }
  return makeReading(sentence, drafts, warnings);
}

/** The model points at the text; this does the arithmetic. Null if it was not said. */
function resolveCents(item: ModelItem, said: SaidNumbers): number | null {
  if (item.kind === "entry" && (item.quantity || item.unitPrice)) {
    const price = parseCents(item.unitPrice ?? "");
    const quantity = /^\d{1,3}$/.test(item.quantity ?? "") ? Number(item.quantity) : 0;
    if (item.amount || price === null || quantity < 1) return null;
    const total = quantity * price;
    return total <= MAX_CENTS && said.takeQuantityAndPrice(quantity, price) ? total : null;
  }
  const cents = parseCents(item.amount ?? "");
  return cents !== null && said.takeAmount(cents) ? cents : null;
}
