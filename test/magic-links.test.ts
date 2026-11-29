import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { ClientKeySchema } from "@/server/brands";
import { createGuest, findGuest, hashGuestToken } from "@/server/claims";
import {
  MAGIC_LINK_LIMIT,
  MAGIC_LINK_WINDOW_MS,
  EMAIL_LINK_TTL_MS,
  SELF_LINK_EXPIRES_AT_MS,
  ORGANISER_LINK_TTL_MS,
  issueEmailLink,
  issueOrganiserLink,
  issueSelfLink,
  redeemMagicLink,
} from "@/server/magic-links";

const db = drizzle(env.DB, { schema });
const NOW = Date.UTC(2027, 0, 30);
const CLIENT = ClientKeySchema.parse("1.2.3.4");

function redeem(token: string, nowMs = NOW, clientKey = CLIENT) {
  return redeemMagicLink({ db, token, clientKey, nowMs });
}

async function addGuest(name = "Gran") {
  const { guest } = await createGuest({ db, name, nowMs: NOW });
  return guest;
}

beforeEach(async () => {
  await db.delete(schema.magicLinks);
  await db.delete(schema.claims);
  await db.delete(schema.suggestions);
  await db.delete(schema.guestDevices);
  await db.delete(schema.guests);
  await db.delete(schema.rateLimits);
});

describe("issueSelfLink", () => {
  it("stores only the hash and expires on 28 Feb 2027", async () => {
    const guest = await addGuest();
    const token = await issueSelfLink({ db, guestId: guest.id, nowMs: NOW });
    const rows = await db.select().from(schema.magicLinks);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.tokenHash).toBe(await hashGuestToken(token));
    expect(rows[0]?.tokenHash).not.toBe(token);
    expect(rows[0]?.expiresAt).toBe(SELF_LINK_EXPIRES_AT_MS);
    expect(SELF_LINK_EXPIRES_AT_MS).toBe(Date.UTC(2027, 1, 28, 21, 59, 59));
  });

  it("replaces the guest's old link and leaves other guests alone", async () => {
    const guest = await addGuest();
    const other = await addGuest("Gran Two");
    const first = await issueSelfLink({ db, guestId: guest.id, nowMs: NOW });
    const otherToken = await issueSelfLink({ db, guestId: other.id, nowMs: NOW });
    const second = await issueSelfLink({ db, guestId: guest.id, nowMs: NOW + 1000 });

    expect(await db.select().from(schema.magicLinks)).toHaveLength(2);
    expect((await redeem(first)).kind).toBe("invalid");
    expect((await redeem(second)).kind).toBe("ok");
    expect((await redeem(otherToken)).kind).toBe("ok");
  });
});

describe("issueEmailLink", () => {
  it("expires in 7 days and replaces only the guest's older email link", async () => {
    const guest = await addGuest();
    const selfToken = await issueSelfLink({ db, guestId: guest.id, nowMs: NOW });
    const first = await issueEmailLink({ db, guestId: guest.id, nowMs: NOW });
    const second = await issueEmailLink({ db, guestId: guest.id, nowMs: NOW + 1000 });
    const rows = await db.select().from(schema.magicLinks);
    const emailRows = rows.filter((row) => row.source === "email");
    expect(rows).toHaveLength(2);
    expect(emailRows[0]?.expiresAt).toBe(NOW + 1000 + EMAIL_LINK_TTL_MS);
    expect((await redeem(first)).kind).toBe("invalid");
    expect((await redeem(second)).kind).toBe("ok");
    expect((await redeem(selfToken)).kind).toBe("ok");
    expect((await redeem(second, NOW + 1000 + EMAIL_LINK_TTL_MS)).kind).toBe("invalid");
  });
});

describe("issueOrganiserLink", () => {
  it("expires in 7 days and leaves the self link working", async () => {
    const guest = await addGuest();
    const selfToken = await issueSelfLink({ db, guestId: guest.id, nowMs: NOW });
    const token = await issueOrganiserLink({ db, guestId: guest.id, nowMs: NOW });
    const rows = await db.select().from(schema.magicLinks);
    const organiser = rows.find((row) => row.source === "organiser");
    expect(rows).toHaveLength(2);
    expect(organiser?.expiresAt).toBe(NOW + 7 * 24 * 60 * 60 * 1000);
    expect(ORGANISER_LINK_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(organiser?.tokenHash).toBe(await hashGuestToken(token));
    expect((await redeem(selfToken)).kind).toBe("ok");
    expect((await redeem(token)).kind).toBe("ok");
    expect((await redeem(token, NOW + ORGANISER_LINK_TTL_MS)).kind).toBe("invalid");
  });

  it("makes a new token each time and replaces only older organiser links", async () => {
    const guest = await addGuest();
    const selfToken = await issueSelfLink({ db, guestId: guest.id, nowMs: NOW });
    const first = await issueOrganiserLink({ db, guestId: guest.id, nowMs: NOW });
    const second = await issueOrganiserLink({ db, guestId: guest.id, nowMs: NOW + 1000 });
    expect(second).not.toBe(first);
    expect(await db.select().from(schema.magicLinks)).toHaveLength(2);
    expect((await redeem(first)).kind).toBe("invalid");
    expect((await redeem(second)).kind).toBe("ok");
    expect((await redeem(selfToken)).kind).toBe("ok");
  });

  it("does not replace the self link when the guest issues a new one", async () => {
    const guest = await addGuest();
    const token = await issueOrganiserLink({ db, guestId: guest.id, nowMs: NOW });
    await issueSelfLink({ db, guestId: guest.id, nowMs: NOW });
    expect((await redeem(token)).kind).toBe("ok");
  });
});

describe("redeemMagicLink", () => {
  it("returns a device token that finds the same guest, and keeps the link usable", async () => {
    const guest = await addGuest();
    const token = await issueSelfLink({ db, guestId: guest.id, nowMs: NOW });
    const result = await redeem(token);
    if (result.kind !== "ok") throw new Error(`Expected ok, got ${result.kind}`);
    expect(result.guestId).toBe(guest.id);
    expect(await findGuest({ db, token: result.deviceToken })).toEqual(guest);
    expect((await redeem(token)).kind).toBe("ok");
  });

  it("adds a device and keeps the old token working", async () => {
    const { guest, token: oldToken } = await createGuest({ db, name: "Gran", nowMs: NOW });
    const link = await issueSelfLink({ db, guestId: guest.id, nowMs: NOW });
    const result = await redeem(link);
    if (result.kind !== "ok") throw new Error(`Expected ok, got ${result.kind}`);
    expect(await db.select().from(schema.guestDevices)).toHaveLength(2);
    expect(await findGuest({ db, token: oldToken })).toEqual(guest);
    expect(await findGuest({ db, token: result.deviceToken })).toEqual(guest);
  });

  it("refuses an expired link", async () => {
    const guest = await addGuest();
    const token = await issueSelfLink({ db, guestId: guest.id, nowMs: NOW });
    await db
      .update(schema.magicLinks)
      .set({ expiresAt: NOW - 1 })
      .where(eq(schema.magicLinks.guestId, guest.id));
    expect((await redeem(token)).kind).toBe("invalid");
  });

  it("refuses an unknown or malformed token", async () => {
    expect((await redeem("A".repeat(43))).kind).toBe("invalid");
    expect((await redeem("short")).kind).toBe("invalid");
  });

  it("does not count a valid link toward the limit", async () => {
    const guest = await addGuest();
    const token = await issueSelfLink({ db, guestId: guest.id, nowMs: NOW });
    for (let i = 0; i < MAGIC_LINK_LIMIT + 5; i++) {
      expect((await redeem(token)).kind).toBe("ok");
    }
    expect(await db.select().from(schema.rateLimits)).toHaveLength(0);
  });

  it("locks a client after the limit, even for a valid link, until the window ends", async () => {
    const guest = await addGuest();
    const token = await issueSelfLink({ db, guestId: guest.id, nowMs: NOW });
    for (let i = 0; i < MAGIC_LINK_LIMIT; i++) {
      expect((await redeem("A".repeat(43))).kind).toBe("invalid");
    }
    expect((await redeem("A".repeat(43))).kind).toBe("locked");
    expect((await redeem(token)).kind).toBe("locked");

    const other = ClientKeySchema.parse("5.6.7.8");
    expect((await redeem(token, NOW, other)).kind).toBe("ok");
    expect((await redeem(token, NOW + MAGIC_LINK_WINDOW_MS + 1)).kind).toBe("ok");
  });
});
