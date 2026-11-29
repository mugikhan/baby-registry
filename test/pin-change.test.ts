import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { PinChangeSchema } from "@/lib/admin-settings";
import { changePin } from "@/server/admin/settings";
import {
  ClientKeySchema,
  PinSchema,
  SessionSecretSchema,
  TurnstileTokenSchema,
} from "@/server/brands";
import { decryptPin, encryptPin } from "@/server/crypto";
import { attemptPin } from "@/server/pin-attempt";
import { readCurrentPin, readPinState } from "@/server/pin-store";

const db = drizzle(env.DB, { schema });
const SECRET = SessionSecretSchema.parse("test-session-secret-at-least-32-bytes-long-0123456789");
const FAMILY_PIN = PinSchema.parse("2027");
const context = { db, actorEmail: "organiser@example.com", nowMs: Date.UTC(2026, 10, 26) };

async function tryPin(pin: string) {
  const { expectedHmac } = await readPinState({ db, familyPin: FAMILY_PIN, secret: SECRET });
  return attemptPin(
    { db, expectedHmac, secret: SECRET, verifyTurnstile: async () => true },
    {
      pin: PinSchema.parse(pin),
      turnstileToken: TurnstileTokenSchema.parse("token"),
      clientKey: ClientKeySchema.parse("pin-change"),
      now: context.nowMs,
    },
  );
}

beforeEach(async () => {
  await db.delete(schema.auditLog);
  await db.delete(schema.rateLimits);
  await db
    .update(schema.settings)
    .set({ pinHmac: null, pinCipher: null, pinVersion: 1 })
    .where(eq(schema.settings.id, 1));
});

describe("PinChangeSchema", () => {
  it("takes 4 digits that match", () => {
    expect(PinChangeSchema.safeParse({ pin: "1234", confirm: "1234" }).success).toBe(true);
  });

  it("refuses short, long and non-digit PINs", () => {
    for (const pin of ["123", "12345", "12a4", ""]) {
      expect(PinChangeSchema.safeParse({ pin, confirm: pin }).success).toBe(false);
    }
  });

  it("refuses PINs that differ", () => {
    const result = PinChangeSchema.safeParse({ pin: "1234", confirm: "1235" });
    expect(result.error?.issues[0]?.path).toEqual(["confirm"]);
  });
});

describe("PIN cipher", () => {
  it("round-trips and uses a new IV each time", async () => {
    const a = await encryptPin({ secret: SECRET, pin: "4321" });
    const b = await encryptPin({ secret: SECRET, pin: "4321" });
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[\w-]+\.[\w-]+$/);
    expect(await decryptPin({ secret: SECRET, cipher: a })).toBe("4321");
  });

  it("fails with another secret or a tampered value", async () => {
    const cipher = await encryptPin({ secret: SECRET, pin: "4321" });
    const other = SessionSecretSchema.parse("another-session-secret-at-least-32-bytes-0123456");
    await expect(decryptPin({ secret: other, cipher })).rejects.toThrow();
    await expect(decryptPin({ secret: SECRET, cipher: "bad" })).rejects.toThrow();
  });
});

describe("changePin", () => {
  it("uses FAMILY_PIN until the first change", async () => {
    expect(await tryPin("2027")).toEqual({ kind: "ok" });
    expect(await readCurrentPin({ db, familyPin: FAMILY_PIN, secret: SECRET })).toBe("2027");
  });

  it("makes the old PIN fail and the new PIN pass", async () => {
    await changePin(context, { pin: "9876", secret: SECRET });
    expect(await tryPin("2027")).toEqual({ kind: "wrong" });
    expect(await tryPin("9876")).toEqual({ kind: "ok" });
  });

  it("bumps the version on each change", async () => {
    await changePin(context, { pin: "9876", secret: SECRET });
    expect((await readPinState({ db, familyPin: FAMILY_PIN, secret: SECRET })).pinVersion).toBe(2);
    await changePin(context, { pin: "1111", secret: SECRET });
    expect((await readPinState({ db, familyPin: FAMILY_PIN, secret: SECRET })).pinVersion).toBe(3);
  });

  it("shows the new PIN to the invite", async () => {
    await changePin(context, { pin: "9876", secret: SECRET });
    expect(await readCurrentPin({ db, familyPin: FAMILY_PIN, secret: SECRET })).toBe("9876");
  });

  it("keeps the PIN out of the audit log and the stored cipher", async () => {
    await changePin(context, { pin: "9876", secret: SECRET });
    const [audit] = await db.select().from(schema.auditLog);
    expect(audit).toMatchObject({ action: "settings.pin", entity: "settings", entityId: 1 });
    expect(audit?.diffJson).not.toContain("9876");
    const row = await db.query.settings.findFirst({ where: eq(schema.settings.id, 1) });
    expect(row?.pinCipher).not.toContain("9876");
    expect(row?.pinHmac).toMatch(/^[0-9a-f]{64}$/);
  });
});
