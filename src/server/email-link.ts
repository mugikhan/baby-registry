import { desc, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { z } from "zod";
import * as schema from "@/db/schema";
import { TurnstileTokenSchema, type ClientKey } from "./brands";
import { toHex } from "./crypto";
import { sendEmail } from "./email";
import type { EmailConfig } from "./email-config";
import { manageLinkEmail } from "./email-templates";
import { issueEmailLink } from "./magic-links";
import { countFailure, windowEnd } from "./pin-attempt";

type Db = DrizzleD1Database<typeof schema>;

export const EMAIL_LINK_EMAIL_LIMIT = 3;
export const EMAIL_LINK_IP_LIMIT = 10;
export const EMAIL_LINK_WINDOW_MS = 60 * 60 * 1000;

export const EmailLinkBodySchema = z.strictObject({
  email: z
    .email()
    .max(254)
    .transform((email) => email.toLowerCase()),
  turnstileToken: TurnstileTokenSchema,
});

export type EmailLinkResult = "accepted" | "limited";

export async function hashEmail(email: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email));
  return toHex(new Uint8Array(digest));
}

/** Finds the newest guest with this email. Several guests may share one. */
async function findGuestByEmail({ db, email }: { db: Db; email: string }) {
  const [guest] = await db
    .select({ id: schema.guests.id })
    .from(schema.guests)
    .where(sql`lower(${schema.guests.email}) = ${email}`)
    .orderBy(desc(schema.guests.createdAt), desc(schema.guests.id))
    .limit(1);
  return guest;
}

/**
 * Counts the request, then looks up the guest. A known email gets a link.
 * The send runs through `defer` so a known and an unknown email answer alike.
 */
export async function requestEmailLink({
  db,
  config,
  origin,
  email,
  clientKey,
  nowMs,
  defer,
}: {
  db: Db;
  config: EmailConfig;
  origin: string;
  email: string;
  clientKey: ClientKey;
  nowMs: number;
  defer: (work: Promise<unknown>) => void;
}): Promise<EmailLinkResult> {
  const emailKey = `email-link:email:${await hashEmail(email)}`;
  const ipKey = `email-link:ip:${clientKey}`;
  const [emailLocked, ipLocked] = await Promise.all([
    windowEnd({
      db,
      key: emailKey,
      limit: EMAIL_LINK_EMAIL_LIMIT,
      windowMs: EMAIL_LINK_WINDOW_MS,
      now: nowMs,
    }),
    windowEnd({
      db,
      key: ipKey,
      limit: EMAIL_LINK_IP_LIMIT,
      windowMs: EMAIL_LINK_WINDOW_MS,
      now: nowMs,
    }),
  ]);
  if (emailLocked !== null || ipLocked !== null) return "limited";
  await db.batch([
    countFailure({ db, key: emailKey, windowMs: EMAIL_LINK_WINDOW_MS, now: nowMs }),
    countFailure({ db, key: ipKey, windowMs: EMAIL_LINK_WINDOW_MS, now: nowMs }),
  ]);

  const guest = await findGuestByEmail({ db, email });
  if (!guest) return "accepted";
  defer(
    (async () => {
      try {
        const token = await issueEmailLink({ db, guestId: guest.id, nowMs });
        const url = new URL(`/m/${token}`, origin).toString();
        await sendEmail({ db, config, message: { to: email, ...manageLinkEmail({ url }) }, nowMs });
      } catch (error) {
        console.error("The manage link email failed", error);
      }
    })(),
  );
  return "accepted";
}
