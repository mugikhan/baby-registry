import { eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import * as schema from "@/db/schema";
import { getCashNote } from "./claims";
import { emailEnabled, sendEmail } from "./email";
import type { EmailConfig } from "./email-config";
import { confirmationEmail } from "./email-templates";
import { issueEmailLink } from "./magic-links";

type Db = DrizzleD1Database<typeof schema>;

/** Emails the guest a confirmation. Logs a failure and never rejects. */
export async function sendConfirmation({
  db,
  config,
  origin,
  guestId,
  itemId,
  email,
  nowMs,
}: {
  db: Db;
  config: EmailConfig;
  origin: string;
  guestId: number;
  itemId: number;
  email: string;
  nowMs: number;
}): Promise<void> {
  if (!emailEnabled(config)) return;
  try {
    const [guest, item] = await Promise.all([
      db.query.guests.findFirst({
        columns: { name: true },
        where: eq(schema.guests.id, guestId),
      }),
      db.query.items.findFirst({
        columns: { title: true, type: true },
        where: eq(schema.items.id, itemId),
      }),
    ]);
    if (!guest || !item) return;
    const token = await issueEmailLink({ db, guestId, nowMs });
    const content = confirmationEmail({
      name: guest.name,
      itemTitle: item.title,
      kind: item.type,
      cashNote: item.type === "fund" ? await getCashNote({ db }) : "",
      url: new URL(`/m/${token}`, origin).toString(),
    });
    await sendEmail({ db, config, message: { to: email, ...content }, nowMs });
  } catch (error) {
    console.error("The confirmation email failed", error);
  }
}
