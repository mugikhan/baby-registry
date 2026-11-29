import { execFileSync } from "node:child_process";
import { z } from "zod";

const OutboxRowSchema = z.object({
  to_address: z.string(),
  subject: z.string(),
  text: z.string(),
});
const ResultSchema = z.array(z.object({ results: z.array(OutboxRowSchema) }));

export type OutboxRow = z.infer<typeof OutboxRowSchema>;

/** Reads the email outbox from the local D1 that the dev server uses. */
export function readOutbox(): OutboxRow[] {
  const output = execFileSync(
    "pnpm",
    [
      "exec",
      "wrangler",
      "d1",
      "execute",
      "DB",
      "--local",
      "--json",
      "--command",
      "SELECT to_address, subject, text FROM email_outbox ORDER BY id",
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );
  return ResultSchema.parse(JSON.parse(output.slice(output.indexOf("[")))).flatMap(
    (entry) => entry.results,
  );
}

export function linkIn(row: OutboxRow): string {
  const match = row.text.match(/http:\/\/localhost:3000\/m\/[A-Za-z0-9_-]{43}/);
  if (!match) throw new Error("The email has no manage link");
  return match[0];
}
