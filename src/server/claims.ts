import { and, eq, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { z } from "zod";
import * as schema from "@/db/schema";
import { GuestNameSchema } from "@/lib/guest-name";
import { toHex } from "./crypto";

const { cashGifts, claims, guestDevices, guests, items } = schema;

type Db = DrizzleD1Database<typeof schema>;

export const GUEST_COOKIE = "registry_guest";
export const GUEST_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

const TOKEN_BYTES = 32;

export const GuestTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const ClaimBodySchema = z.strictObject({
  itemId: z.number().int().positive(),
  name: GuestNameSchema.optional(),
});

export type ReserveResult = "created" | "already" | "taken" | "not-found";

export interface GuestSummary {
  name: string | null;
  claimedItemIds: number[];
  fundItemIds: number[];
}

export function newGuestToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export async function hashGuestToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return toHex(new Uint8Array(digest));
}

export function guestCookie({ token, secure }: { token: string; secure: boolean }): string {
  return `${GUEST_COOKIE}=${token}; Path=/; Max-Age=${GUEST_MAX_AGE_SECONDS}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}

export async function findGuest({
  db,
  token,
}: {
  db: Db;
  token: string | undefined;
}): Promise<{ id: number; name: string } | undefined> {
  const parsed = GuestTokenSchema.safeParse(token);
  if (!parsed.success) return undefined;
  const [row] = await db
    .select({ id: guests.id, name: guests.name })
    .from(guestDevices)
    .innerJoin(guests, eq(guests.id, guestDevices.guestId))
    .where(eq(guestDevices.tokenHash, await hashGuestToken(parsed.data)))
    .limit(1);
  return row;
}

export async function createGuest({
  db,
  name,
  nowMs,
}: {
  db: Db;
  name: string;
  nowMs: number;
}): Promise<{ guest: { id: number; name: string }; token: string }> {
  const token = newGuestToken();
  const tokenHash = await hashGuestToken(token);
  // The old Worker still reads guests.device_token_hash during a deploy.
  const [guestRows] = await db.batch([
    db
      .insert(guests)
      .values({ name, deviceTokenHash: tokenHash, createdAt: nowMs })
      .returning({ id: guests.id, name: guests.name }),
    db.insert(guestDevices).select(
      db
        .select({
          tokenHash: guests.deviceTokenHash,
          guestId: guests.id,
          createdAt: guests.createdAt,
        })
        .from(guests)
        .where(eq(guests.deviceTokenHash, tokenHash)),
    ),
  ]);
  const guest = guestRows[0];
  if (!guest) throw new Error("Guest insert returned no row");
  return { guest, token };
}

async function holdsClaim({ db, itemId, guestId }: { db: Db; itemId: number; guestId: number }) {
  const row = await db.query.claims.findFirst({
    columns: { id: true },
    where: and(eq(claims.itemId, itemId), eq(claims.guestId, guestId)),
  });
  return row !== undefined;
}

/** Reserves one slot with a single statement so parallel guests cannot oversell. */
export async function reserveGift({
  db,
  itemId,
  guestId,
  nowMs,
}: {
  db: Db;
  itemId: number;
  guestId: number;
  nowMs: number;
}): Promise<ReserveResult> {
  try {
    const result = await db.run(sql`
      INSERT INTO claims (item_id, guest_id, note, created_at)
      SELECT ${itemId}, ${guestId}, NULL, ${nowMs}
      WHERE (SELECT COUNT(*) FROM claims WHERE item_id = ${itemId})
          < (SELECT qty FROM items WHERE id = ${itemId} AND type = 'gift' AND status = 'published')
    `);
    if (result.meta.changes > 0) return "created";
  } catch (error) {
    // The UNIQUE(item_id, guest_id) index rejects a repeat claim.
    if (await holdsClaim({ db, itemId, guestId })) return "already";
    throw error;
  }
  if (await holdsClaim({ db, itemId, guestId })) return "already";
  const item = await db.query.items.findFirst({
    columns: { id: true },
    where: and(eq(items.id, itemId), eq(items.type, "gift"), eq(items.status, "published")),
  });
  return item ? "taken" : "not-found";
}

async function removeGuest({ db, guestId }: { db: Db; guestId: number }) {
  await db.batch([
    db.delete(guestDevices).where(eq(guestDevices.guestId, guestId)),
    db.delete(guests).where(eq(guests.id, guestId)),
  ]);
}

/** Creates the guest and reserves in one flow. A refused reserve deletes the new guest. */
export async function reserveForNewGuest({
  db,
  name,
  itemId,
  nowMs,
}: {
  db: Db;
  name: string;
  itemId: number;
  nowMs: number;
}): Promise<{ result: ReserveResult; token: string | undefined }> {
  const { guest, token } = await createGuest({ db, name, nowMs });
  try {
    const result = await reserveGift({ db, itemId, guestId: guest.id, nowMs });
    if (result === "created") return { result, token };
    await removeGuest({ db, guestId: guest.id });
    return { result, token: undefined };
  } catch (error) {
    await removeGuest({ db, guestId: guest.id });
    throw error;
  }
}

export async function getGuestSummary({
  db,
  guest,
}: {
  db: Db;
  guest: { id: number; name: string } | undefined;
}): Promise<GuestSummary> {
  if (!guest) return { name: null, claimedItemIds: [], fundItemIds: [] };
  const [claimRows, fundRows] = await Promise.all([
    db.select({ itemId: claims.itemId }).from(claims).where(eq(claims.guestId, guest.id)),
    db.select({ itemId: cashGifts.itemId }).from(cashGifts).where(eq(cashGifts.guestId, guest.id)),
  ]);
  return {
    name: guest.name,
    claimedItemIds: claimRows.map((row) => row.itemId).sort((a, b) => a - b),
    fundItemIds: fundRows.map((row) => row.itemId).sort((a, b) => a - b),
  };
}

export const RenameBodySchema = z.strictObject({ name: GuestNameSchema });

export const ItemIdParamSchema = z.coerce.number().int().positive();

/** Deletes the guest's own claim. Returns false when the guest holds no such claim. */
export async function cancelClaim({
  db,
  itemId,
  guestId,
}: {
  db: Db;
  itemId: number;
  guestId: number;
}): Promise<boolean> {
  const removed = await db
    .delete(claims)
    .where(and(eq(claims.itemId, itemId), eq(claims.guestId, guestId)))
    .returning({ id: claims.id });
  return removed.length > 0;
}

export async function renameGuest({
  db,
  guestId,
  name,
}: {
  db: Db;
  guestId: number;
  name: string;
}): Promise<{ id: number; name: string }> {
  const [guest] = await db
    .update(guests)
    .set({ name })
    .where(eq(guests.id, guestId))
    .returning({ id: guests.id, name: guests.name });
  if (!guest) throw new Error("Guest update returned no row");
  return guest;
}
