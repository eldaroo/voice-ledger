import { parseCents } from "./money.ts";

const QUANTITY_WORDS: Record<string, number> = {
  dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

// "20 mil" is 20,000, but the only digits in it are "20". Reading words as amounts
// is easy to get wrong by a factor of a thousand, so these sentences are refused.
const AMOUNT_WORDS = new RegExp(
  "(?<![\\p{L}])(?:" +
    "mil|miles|mill[oó]n|millones|cien|cientos?|\\p{L}+cient[oa]s|quinient[oa]s|lucas?|" +
    "veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|" +
    "hundred|thousand|million|grand|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety" +
    ")(?![\\p{L}])|\\d\\s*k(?![\\p{L}])",
  "iu",
);

export function hasAmountWords(sentence: string): boolean {
  return AMOUNT_WORDS.test(sentence);
}

export function saysEach(sentence: string): boolean {
  return /\bcada\s+un[oa]\b|\bc\/u\b|\beach\b|\bapiece\b/i.test(sentence);
}

/**
 * The numbers that were really said. Each one can be used once: if "300" was said
 * once, only one entry can be built on it. Whatever is left at the end was heard
 * but not explained by any entry.
 */
export class SaidNumbers {
  private readonly left: { raw: string; cents: number | null }[];
  private readonly words: Set<string>;

  constructor(sentence: string) {
    this.left = (sentence.match(/\d[\d.,]*/g) ?? []).map((token) => {
      const raw = token.replace(/[.,]+$/, "");
      return { raw, cents: parseCents(raw) };
    });
    this.words = new Set(sentence.toLowerCase().split(/[^\p{L}]+/u));
  }

  get isEmpty(): boolean {
    return this.left.length === 0;
  }

  /** Numbers no entry has used yet, as they were written. */
  get unused(): string[] {
    return this.left.map((n) => n.raw);
  }

  /** Use up one amount. False means it was not said, or was already used. */
  takeAmount(cents: number): boolean {
    const at = this.left.findIndex((n) => n.cents === cents);
    if (cents <= 0 || at === -1) return false;
    this.left.splice(at, 1);
    return true;
  }

  /** Use up a quantity and a unit price together, or neither. */
  takeQuantityAndPrice(quantity: number, priceCents: number): boolean {
    const before = [...this.left];
    if (this.takeAmount(priceCents)) {
      const spoken = [...this.words].some((word) => QUANTITY_WORDS[word] === quantity);
      if (this.takeAmount(quantity * 100) || spoken) return true;
    }
    this.left.splice(0, this.left.length, ...before);
    return false;
  }
}
