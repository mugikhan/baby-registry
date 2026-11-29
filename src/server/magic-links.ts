import { and, eq, gt } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import * as schema from "@/db/schema";
import type { ClientKey } from "./brands";
import { GuestTokenSchema, hashGuestToken, newGuestToken } from "./claims";
import { countFailure, windowEnd } from "./pin-attempt";

const { guests, magicLinks } = schema;

type Db = DrizzleD1Database<typeof schema>;

export const SELF_LINK_EXPIRES_AT_MS = Date.parse("2027-02-28T23:59:59+02:00");

export const MAGIC_LINK_LIMIT = 20;
export const MAGIC_LINK_WINDOW_MS = 15 * 60 * 1000;

export const MagicTokenSchema = GuestTokenSchema;

export type RedeemResult =
  | { kind: "ok"; guestId: number; deviceToken: string }
  | { kind: "invalid" }
  | { kind: "locked" };

const rateKey = (clientKey: ClientKey) => `client:magic:${clientKey}`;

/** Replaces the guest's links with one new link. Returns the plain token. */
export async function issueSelfLink({
  db,
  guestId,
  nowMs,
}: {
  db: Db;
  guestId: number;
  nowMs: number;
}): Promise<string> {
  const token = newGuestToken();
  await db.batch([
    db.delete(magicLinks).where(eq(magicLinks.guestId, guestId)),
    db.insert(magicLinks).values({
      tokenHash: await hashGuestToken(token),
      guestId,
      expiresAt: SELF_LINK_EXPIRES_AT_MS,
      createdAt: nowMs,
    }),
  ]);
  return token;
}

/**
 * Trades a valid link for a fresh device token. The database holds only hashes,
 * so the guest's old token cannot be handed out again.
 */
export async function redeemMagicLink({
  db,
  token,
  clientKey,
  nowMs,
}: {
  db: Db;
  token: string;
  clientKey: ClientKey;
  nowMs: number;
}): Promise<RedeemResult> {
  const key = rateKey(clientKey);
  const lockedUntil = await windowEnd({
    db,
    key,
    limit: MAGIC_LINK_LIMIT,
    windowMs: MAGIC_LINK_WINDOW_MS,
    now: nowMs,
  });
  if (lockedUntil !== null) return { kind: "locked" };

  const parsed = MagicTokenSchema.safeParse(token);
  const link = parsed.success
    ? await db.query.magicLinks.findFirst({
        columns: { guestId: true },
        where: and(
          eq(magicLinks.tokenHash, await hashGuestToken(parsed.data)),
          gt(magicLinks.expiresAt, nowMs),
        ),
      })
    : undefined;
  if (!link) {
    await countFailure({ db, key, windowMs: MAGIC_LINK_WINDOW_MS, now: nowMs });
    return { kind: "invalid" };
  }

  const deviceToken = newGuestToken();
  await db
    .update(guests)
    .set({ deviceTokenHash: await hashGuestToken(deviceToken) })
    .where(eq(guests.id, link.guestId));
  return { kind: "ok", guestId: link.guestId, deviceToken };
}
