import { z } from "zod";
import { queryJson } from "./db";

const OutboxRowSchema = z.object({
  to_address: z.string(),
  subject: z.string(),
  text: z.string(),
});
const ResultSchema = z.array(z.object({ results: z.array(OutboxRowSchema) }));

export type OutboxRow = z.infer<typeof OutboxRowSchema>;

/** Reads the email outbox from the local D1 that the dev server uses. */
export function readOutbox(): OutboxRow[] {
  return ResultSchema.parse(
    queryJson("SELECT to_address, subject, text FROM email_outbox ORDER BY id"),
  ).flatMap((entry) => entry.results);
}

export function linkIn(row: OutboxRow): string {
  const match = row.text.match(/http:\/\/localhost:3000\/m\/[A-Za-z0-9_-]{43}/);
  if (!match) throw new Error("The email has no manage link");
  return match[0];
}
