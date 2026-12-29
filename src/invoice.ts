import { formatCents, parseCents } from "./money.ts";
import { makeReading, type EntryDraft, type Reading } from "./reading.ts";

/** An invoice as printed. Every field is the text on the page. */
export interface PrintedInvoice {
  lines: { item: string; quantity: string; unitPrice: string; subtotal: string }[];
  total: string;
}

/**
 * A photo has no spoken sentence to check against, but an invoice repeats itself:
 * quantity x price must equal the subtotal, and the subtotals must add up to the
 * total. What gets saved is the printed subtotal, never our own product.
 */
export function readInvoice(invoice: PrintedInvoice, id: string): Reading {
  const warnings: string[] = [];
  const drafts: EntryDraft[] = [];
  let sum = 0;

  invoice.lines.forEach((line, index) => {
    const subtotal = parseCents(line.subtotal);
    if (!subtotal) {
      warnings.push(`${line.item}: cannot read the subtotal`);
      return;
    }
    sum += subtotal;
    const problem = lineAddsUp(line.quantity, line.unitPrice, subtotal)
      ? null
      : `${line.quantity} x ${line.unitPrice} is not ${line.subtotal}`;
    if (problem) warnings.push(`${line.item}: ${problem}`);
    drafts.push({
      kind: "entry", key: `${id}:${index}`, label: line.item, cents: subtotal,
      direction: "out", book: "business", problem,
    });
  });

  const total = parseCents(invoice.total);
  if (total === null) warnings.push("cannot read the printed total");
  else if (total !== sum) warnings.push(`lines add up to ${formatCents(sum)}, the page says ${formatCents(total)}`);
  return makeReading("invoice", drafts, warnings);
}

function lineAddsUp(quantityText: string, priceText: string, subtotal: number): boolean {
  // Quantities can be fractional ("1,5" metres), so they are kept in hundredths too.
  const quantity = parseCents(quantityText);
  const price = parseCents(priceText);
  if (!quantity || !price) return false;
  return BigInt(quantity) * BigInt(price) === BigInt(subtotal) * 100n;
}
