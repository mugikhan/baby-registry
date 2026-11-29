import { and, eq, gt } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import * as schema from "@/db/schema";
import type { ClientKey } from "./brands";
import { GuestTokenSchema, hashGuestToken, newGuestToken } from "./claims";
import { countFailure, windowEnd } from "./pin-attempt";

const { guestDevices, magicLinks } = schema;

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

export const ORGANISER_LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const EMAIL_LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type LinkSource = (typeof magicLinks.$inferInsert)["source"];

async function issueLink({
  db,
  guestId,
  nowMs,
  source,
  expiresAt,
}: {
  db: Db;
  guestId: number;
  nowMs: number;
  source: NonNullable<LinkSource>;
  expiresAt: number;
}): Promise<string> {
  const token = newGuestToken();
  await db.batch([
    db
      .delete(magicLinks)
      .where(and(eq(magicLinks.guestId, guestId), eq(magicLinks.source, source))),
    db.insert(magicLinks).values({
      tokenHash: await hashGuestToken(token),
      guestId,
      source,
      expiresAt,
      createdAt: nowMs,
    }),
  ]);
  return token;
}

/** Replaces the guest's own link with one new link. Returns the plain token. */
export function issueSelfLink({
  db,
  guestId,
  nowMs,
}: {
  db: Db;
  guestId: number;
  nowMs: number;
}): Promise<string> {
  return issueLink({ db, guestId, nowMs, source: "self", expiresAt: SELF_LINK_EXPIRES_AT_MS });
}

/** Replaces the guest's older organiser links. Leaves the guest's own link alone. */
export function issueOrganiserLink({
  db,
  guestId,
  nowMs,
}: {
  db: Db;
  guestId: number;
  nowMs: number;
}): Promise<string> {
  return issueLink({
    db,
    guestId,
    nowMs,
    source: "organiser",
    expiresAt: nowMs + ORGANISER_LINK_TTL_MS,
  });
}

/** Replaces the guest's older emailed links. Leaves the other links alone. */
export function issueEmailLink({
  db,
  guestId,
  nowMs,
}: {
  db: Db;
  guestId: number;
  nowMs: number;
}): Promise<string> {
  return issueLink({
    db,
    guestId,
    nowMs,
    source: "email",
    expiresAt: nowMs + EMAIL_LINK_TTL_MS,
  });
}

/** Trades a valid link for a new device token. The guest keeps every older device. */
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
  await db.insert(guestDevices).values({
    tokenHash: await hashGuestToken(deviceToken),
    guestId: link.guestId,
    createdAt: nowMs,
  });
  return { kind: "ok", guestId: link.guestId, deviceToken };
}
