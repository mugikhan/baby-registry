import { eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import * as schema from "@/db/schema";
import type { Pin, SessionSecret } from "./brands";
import { decryptPin, hmac, toHex } from "./crypto";

const { settings } = schema;

export type PinState = { expectedHmac: string; pinVersion: number };

export async function hashPin({
  secret,
  pin,
}: {
  secret: SessionSecret;
  pin: string;
}): Promise<string> {
  return toHex(await hmac({ secret, message: pin }));
}

/** Reads the PIN check and version in one query. The stored HMAC wins over `FAMILY_PIN`. */
export async function readPinState({
  db,
  familyPin,
  secret,
}: {
  db: DrizzleD1Database<typeof schema>;
  familyPin: Pin;
  secret: SessionSecret;
}): Promise<PinState> {
  const row = await db.query.settings.findFirst({
    columns: { pinHmac: true, pinVersion: true },
    where: eq(settings.id, 1),
  });
  return {
    expectedHmac: row?.pinHmac ?? (await hashPin({ secret, pin: familyPin })),
    pinVersion: row?.pinVersion ?? 1,
  };
}

/** Returns the PIN to show in an invite. */
export async function readCurrentPin({
  db,
  familyPin,
  secret,
}: {
  db: DrizzleD1Database<typeof schema>;
  familyPin: Pin;
  secret: SessionSecret;
}): Promise<string> {
  const row = await db.query.settings.findFirst({
    columns: { pinCipher: true },
    where: eq(settings.id, 1),
  });
  return row?.pinCipher ? decryptPin({ secret, cipher: row.pinCipher }) : familyPin;
}
