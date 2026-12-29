# Voice ledger

Bookkeeping by voice for a one-person surfboard workshop. The owner says "vendí una
tabla a 650" and gets a draft entry to confirm.

This is the core of a private project first built in October 2026. It was extracted
and simplified in December 2026, so the git history here starts at the extraction.
The workshop, names and amounts in this repo are invented.

## The problem

A language model is good at reading a sentence like that and bad at being trusted
with money. It can drop an amount, invent one, or turn a sale into an expense, and
the result still looks fine.

## The rule

The model reads the sentence. Code decides the money.

- The model returns the amount as the text it heard. Code turns it into integer cents.
- An amount is accepted only if it was really said, and each number said counts once.
- A number that no entry uses is a warning, not a silent loss.
- If the model and the verb disagree on in or out, the app asks.
- An invoice must agree with itself: quantity x price, then the sum of the lines.
- Nothing is saved without a confirmation. Saved rows are never edited or deleted;
  a mistake is voided with an opposite entry.
- Workshop and personal money are two books. A transfer is one row with two ends.

[SENTENCES.md](SENTENCES.md) lists 20 tricky sentences and what happens to each.
Start reading at `src/reading.ts`, then `src/said.ts` and `src/ledger.ts`.

## A real bug

The first version kept the largest number in the sentence. When the owner described
two purchases at once, only the bigger one was saved and the other disappeared with
no error. The fix was to allow several entries per sentence and to check that every
number said ends up in one of them. Review caught a second case before release:
comparing sets of numbers would miss one of two equal amounts, so they are counted.

## Run it

Node 22.18 or newer. No keys, no network after install.

    npm install
    npm run check    # types, tests, demo
    npm run demo

The model is a fake with hand-written replies, some wrong on purpose. The tests show
what the code does with a reply. They do not measure how accurate a model is.

## Limits

- The check proves a number was said, not that it is on the right entry. If the model
  swaps two amounts, only the person confirming can notice.
- Amounts in words ("20 mil", "3 grand") are refused when recognised. The word list
  is short. Days and sizes ("el 14") cause false alarms.
- One currency. Dates like "yesterday" are not read. Invoices with tax, discounts or
  rounded lines go to review. Transfers cannot be voided, only sent back.
- The private app saves obvious entries at once and offers undo. Here every entry is
  confirmed. The one-use rule for numbers, the refusal of amounts in words and the
  database triggers were added during the extraction.
- Login, screens, voice capture and the real model call are not included.

No licence has been chosen yet, so all rights are reserved.
