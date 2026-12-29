// Tricky sentences and what must happen to each one.
//
// `reply` is what the model is pretended to have answered. All replies were written
// by hand for these tests, several of them wrong on purpose. None came from a real
// model, so this table says nothing about how accurate a model is.

import type { Reading } from "../src/reading.ts";

export interface SentenceCase {
  sentence: string;
  reply: unknown;
  status: Reading["status"];
  cents: number[]; // the drafts, in order, always positive
  why: string;
}

type Side = "in" | "out" | null;
type Book = "business" | "personal" | null;
const items = (...list: object[]) => ({ items: list });
const entry = (label: string, direction: Side, book: Book, amount: string) =>
  ({ kind: "entry", label, direction, book, amount });
const each = (label: string, quantity: string, unitPrice: string) =>
  ({ kind: "entry", label, direction: "out", book: "business", quantity, unitPrice });

export const SENTENCES: SentenceCase[] = [
  {
    sentence: "Vendí una tabla a 650",
    reply: items(entry("board sale", "in", "business", "650")),
    status: "ready", cents: [65000], why: "plain sale",
  },
  {
    sentence: "Pagué 1.250,75 de resina",
    reply: items(entry("resin", "out", "business", "1.250,75")),
    status: "ready", cents: [125075], why: "comma as decimal point",
  },
  {
    sentence: "Paid 1,250.75 for resin",
    reply: items(entry("resin", "out", "business", "1,250.75")),
    status: "ready", cents: [125075], why: "same amount, English separators",
  },
  {
    sentence: "Compré 4 quillas a 17,50 cada una",
    reply: items(each("fins", "4", "17,50")),
    status: "ready", cents: [7000], why: "code multiplies, not the model",
  },
  {
    sentence: "Bought two foam blocks at 95 each",
    reply: items(each("foam", "2", "95")),
    status: "ready", cents: [19000], why: "quantity said as a word",
  },
  {
    sentence: "Cobré 75 de un arreglo y gasté 75 en lija",
    reply: items(entry("repair", "in", "business", "75"), entry("sandpaper", "out", "business", "75")),
    status: "ready", cents: [7500, 7500], why: "same number said twice, two entries",
  },
  {
    sentence: "Pasé 260 del taller a personal",
    reply: items({ kind: "transfer", label: "to personal", from: "business", to: "personal", amount: "260" }),
    status: "ready", cents: [26000], why: "a transfer is not an expense",
  },
  {
    sentence: "Le di 90 a Bruno",
    reply: items(entry("Bruno", null, "business", "90")),
    status: "ask", cents: [9000], why: "payment, loan or refund? ask",
  },
  {
    sentence: "Spent 35",
    reply: items(entry("expense", "out", null, "35")),
    status: "ask", cents: [3500], why: "no hint about which book",
  },
  {
    sentence: "Sold a fish for 390",
    reply: items(entry("fish", "out", "business", "390")),
    status: "ask", cents: [39000], why: "a fish is a board; the model says out, the verb says in",
  },
  {
    sentence: "Compré cera por 12 y pan por 9",
    reply: items(entry("wax", "out", "business", "12")),
    status: "review", cents: [1200], why: "the 9 went missing",
  },
  {
    sentence: "Got 110 for a repair and bought resin",
    reply: items(entry("repair", "in", "business", "110"), entry("resin", "out", "business", "110")),
    status: "review", cents: [11000], why: "110 was said once, so it backs one entry",
  },
  {
    sentence: "Compré dos leashes a 28 cada uno",
    reply: items(entry("leashes", "out", "business", "28")),
    status: "review", cents: [2800], why: "the model missed the quantity",
  },
  {
    sentence: "Gasté 85 en pintura el 14",
    reply: items(entry("paint", "out", "business", "85")),
    status: "review", cents: [8500], why: "false alarm: 14 is a day",
  },
  {
    sentence: "Vendí una tabla a 720",
    reply: items(entry("board sale", "in", "business", "7200")),
    status: "refused", cents: [], why: "7200 was never said",
  },
  {
    sentence: "Bought three leashes at 28 each",
    reply: items(each("leashes", "5", "28")),
    status: "refused", cents: [], why: "the quantity 5 was never said",
  },
  {
    sentence: "Pagué 6 con 80 de cinta",
    reply: items(entry("tape", "out", "business", "6.80")),
    status: "refused", cents: [], why: "probably 6.80, but that is a guess",
  },
  {
    sentence: "Cobré 20 mil por un encargo",
    reply: items(entry("order", "in", "business", "20")),
    status: "refused", cents: [], why: "20 mil is 20,000, not 20",
  },
  {
    sentence: "Paid 3 grand for a planer",
    reply: items(entry("planer", "out", "business", "3")),
    status: "refused", cents: [], why: "amount partly in words",
  },
  {
    sentence: "Compré resina",
    reply: items(entry("resin", "out", "business", "60")),
    status: "refused", cents: [], why: "no amount, so the model is not even asked",
  },
];
