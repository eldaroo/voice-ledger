// Money is always whole cents. Dollars and decimals exist only as text.

/** Largest amount a Postgres `integer` column holds. */
export const MAX_CENTS = 2_147_483_647;

/**
 * Turn a written number into cents, or null if it is not clearly a number.
 *
 * Both "1.250,75" and "1,250.75" are common here. The last separator is a decimal
 * point only when one or two digits follow it, so "1.000" and "1,000" are both a
 * thousand. Anything else ("1.2345", "1,234,56") is refused, never rounded.
 */
export function parseCents(raw: string): number | null {
  const text = raw.trim().replace(/^\$\s*/, "").replace(/[.,]+$/, "");
  if (!/^\d[\d.,]*$/.test(text)) return null;

  const last = Math.max(text.lastIndexOf("."), text.lastIndexOf(","));
  const hasDecimals = last !== -1 && text.length - last - 1 <= 2;
  const whole = hasDecimals ? text.slice(0, last) : text;
  const decimals = hasDecimals ? text.slice(last + 1) : "";

  const grouped = /^[1-9]\d{0,2}([.,])\d{3}(?:\1\d{3})*$/.exec(whole);
  if (!grouped && !/^\d+$/.test(whole)) return null;
  if (hasDecimals && grouped?.[1] === text[last]) return null;

  const cents = Number(whole.replace(/[.,]/g, "")) * 100 + Number(decimals.padEnd(2, "0"));
  return cents <= MAX_CENTS ? cents : null;
}

export function formatCents(cents: number): string {
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100).toLocaleString("en-US");
  return `${cents < 0 ? "-" : ""}$${dollars}.${String(abs % 100).padStart(2, "0")}`;
}
