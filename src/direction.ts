export type Direction = "in" | "out";

// Phrases are checked first: "me pagó" is money in, "pagó" alone is money out.
const PHRASES_IN = /me (?:pagaron|pagó|depositaron|devolvieron|devolvió|reintegraron)|paid me|refunded me/g;

// "cobre" (copper) is left out on purpose; only the accented "cobré" means "I charged".
const WORDS_IN = new Set(
  "vendí vendi vendo vendimos vender vendió cobré cobro cobramos cobrar cobró recibí recibi sold received charged".split(" "),
);
const WORDS_OUT = new Set(
  "compré compre compramos comprar compró pagué pague pagamos pagar pagó gasté gaste gastamos gastar gastó bought paid spent".split(" "),
);

/** What the verbs say about where the money went. Null when silent or mixed. */
export function directionFromWords(sentence: string): Direction | null {
  const text = sentence.toLowerCase();
  const rest = text.replace(PHRASES_IN, " ");
  // Whole words only: "ventana" is not a sale.
  const words = rest.split(/[^\p{L}]+/u);
  const isIn = rest !== text || words.some((w) => WORDS_IN.has(w));
  const isOut = words.some((w) => WORDS_OUT.has(w));
  if (isIn === isOut) return null;
  return isIn ? "in" : "out";
}
