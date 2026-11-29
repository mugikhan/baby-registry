import { count, sql } from "drizzle-orm";
import * as schema from "@/db/schema";
import { DELETE_AFTER_MS, type AnonymiseCounts } from "@/lib/guest-deletion";
import type { AdminContext } from "./items";

const { auditLog, cashGifts, claims, emailOutbox, guestDevices, guests, magicLinks, suggestions } =
  schema;

export type AnonymiseResult =
  | { kind: "anonymised"; counts: AnonymiseCounts }
  | { kind: "too-early" };

/** Removes every guest's personal details in one batch. Choices and suggestion titles stay. */
export async function anonymiseGuests({
  db,
  actorEmail,
  nowMs,
}: AdminContext): Promise<AnonymiseResult> {
  if (nowMs < DELETE_AFTER_MS) return { kind: "too-early" };

  const total = (
    table: typeof guests | typeof guestDevices | typeof magicLinks | typeof emailOutbox,
  ) => db.select({ n: count() }).from(table);
  const [[guestCount], [deviceCount], [linkCount], [emailCount]] = await Promise.all([
    total(guests),
    total(guestDevices),
    total(magicLinks),
    total(emailOutbox),
  ]);
  const counts: AnonymiseCounts = {
    guests: guestCount?.n ?? 0,
    devices: deviceCount?.n ?? 0,
    links: linkCount?.n ?? 0,
    emails: emailCount?.n ?? 0,
  };

  await db.batch([
    db.update(guests).set({
      name: sql`'Guest ' || ${guests.id}`,
      email: null,
      // The column is NOT NULL UNIQUE, so each row gets its own random value.
      deviceTokenHash: sql`lower(hex(randomblob(32)))`,
    }),
    db.delete(guestDevices),
    db.delete(magicLinks),
    db.delete(emailOutbox),
    db.update(claims).set({ note: null }),
    db.update(cashGifts).set({ note: null }),
    db.update(suggestions).set({ note: "" }),
    // Release diffs hold the guest's name under the `guest` key.
    db
      .update(auditLog)
      .set({ diffJson: sql`json_remove(${auditLog.diffJson}, '$.guest')` })
      .where(sql`${auditLog.action} IN ('claim.release', 'cash_gift.release')`),
    db.insert(auditLog).values({
      actorEmail,
      action: "guests.anonymise",
      entity: "guest",
      entityId: 0,
      diffJson: JSON.stringify(counts),
      at: nowMs,
    }),
  ]);
  return { kind: "anonymised", counts };
}
