import { z } from "zod";

/**
 * The only thing a model does here: read a sentence and point at its parts.
 * Amounts come back as the text that was said, never as a computed number.
 */
export interface SentenceModel {
  read(sentence: string): Promise<unknown>;
}

const text = z.string().max(120);

export const modelReply = z.object({
  items: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({
          kind: z.literal("entry"),
          label: text,
          direction: z.enum(["in", "out"]).nullable(),
          book: z.enum(["business", "personal"]).nullable(),
          amount: text.optional(),
          quantity: text.optional(),
          unitPrice: text.optional(),
        }),
        z.object({
          kind: z.literal("transfer"),
          label: text,
          from: z.enum(["business", "personal"]),
          to: z.enum(["business", "personal"]),
          amount: text,
        }),
      ]),
    )
    .max(10),
});

export type ModelReply = z.infer<typeof modelReply>;
export type ModelItem = ModelReply["items"][number];

/** Answers from a fixed list of hand-written replies. It never calls a real model. */
export class FakeModel implements SentenceModel {
  private readonly replies: Map<string, unknown>;

  constructor(cases: Iterable<{ sentence: string; reply: unknown }>) {
    this.replies = new Map([...cases].map((c) => [c.sentence, c.reply]));
  }

  async read(sentence: string): Promise<unknown> {
    if (!this.replies.has(sentence)) throw new Error("no fake reply for this sentence");
    return this.replies.get(sentence);
  }
}
