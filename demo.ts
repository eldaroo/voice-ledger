// Offline demo. FAKE MODEL: every model reply here was written by hand.
import { readInvoice } from "./src/invoice.ts";
import { Ledger, type Decision } from "./src/ledger.ts";
import { FakeModel } from "./src/model.ts";
import { formatCents } from "./src/money.ts";
import { readSentence, type Reading } from "./src/reading.ts";
import { SENTENCES } from "./test/sentences.ts";

const ledger = await Ledger.open();
const model = new FakeModel(SENTENCES);

function show(title: string, reading: Reading) {
  console.log(`\n${title}\n  ${reading.status}`);
  for (const d of reading.drafts) {
    const where = d.kind === "transfer" ? `${d.from} -> ${d.to}` : `${d.direction ?? "in or out?"}, ${d.book ?? "which book?"}`;
    console.log(`  draft: ${d.label}, ${formatCents(d.cents)}, ${where}`);
  }
  for (const w of reading.warnings) console.log(`  warning: ${w}`);
}

console.log("Invented workshop. FAKE MODEL: replies are hand-written, no model is called.");
for (const [index, { sentence }] of SENTENCES.entries()) {
  const reading = await readSentence(model, sentence, `demo-${index}`);
  show(`"${sentence}"`, reading);
  if (reading.status !== "ready") continue; // the rest would wait for a person
  const yes: Record<string, Decision> = Object.fromEntries(reading.drafts.map((d) => [d.key, { save: true }]));
  await ledger.confirm(reading, yes);
  console.log("  confirmed and saved");
}

show("Invoice with one misread line", readInvoice({
  lines: [
    { item: "resin", quantity: "2", unitPrice: "46,00", subtotal: "92,00" },
    { item: "cloth", quantity: "1,5", unitPrice: "18,00", subtotal: "21,00" },
  ],
  total: "119,00",
}, "demo-invoice"));

const balances = async () =>
  `business ${formatCents(await ledger.balance("business"))}, personal ${formatCents(await ledger.balance("personal"))}`;
console.log(`\nBalances: ${await balances()}`);
await ledger.voidEntry(1, "sale cancelled");
console.log(`After voiding entry 1: ${await balances()}`);
console.log(`Rows kept: ${(await ledger.entries()).length} (the voided entry and its reversal are both there)`);
await ledger.close();
