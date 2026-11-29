import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { ClientKeySchema } from "@/server/brands";
import { createGuest, hashGuestToken } from "@/server/claims";
import {
  EMAIL_LINK_EMAIL_LIMIT,
  EMAIL_LINK_IP_LIMIT,
  EMAIL_LINK_WINDOW_MS,
  EmailLinkBodySchema,
  hashEmail,
  requestEmailLink,
} from "@/server/email-link";
import { redeemMagicLink, EMAIL_LINK_TTL_MS } from "@/server/magic-links";

const db = drizzle(env.DB, { schema });
const NOW = Date.UTC(2027, 0, 30);
const ORIGIN = "https://registry.test";
const CLIENT = ClientKeySchema.parse("1.2.3.4");

async function ask({
  email,
  client = CLIENT,
  nowMs = NOW,
  mode = "outbox",
}: {
  email: string;
  client?: typeof CLIENT;
  nowMs?: number;
  mode?: "outbox" | "off";
}) {
  const work: Promise<unknown>[] = [];
  const result = await requestEmailLink({
    db,
    config: { mode },
    origin: ORIGIN,
    email,
    clientKey: client,
    nowMs,
    defer: (promise) => work.push(promise),
  });
  await Promise.all(work);
  return result;
}

async function addGuest(name: string, email: string | null, nowMs = NOW) {
  const { guest } = await createGuest({ db, name, nowMs });
  await db.update(schema.guests).set({ email }).where(eq(schema.guests.id, guest.id));
  return guest;
}

beforeEach(async () => {
  await db.delete(schema.emailOutbox);
  await db.delete(schema.magicLinks);
  await db.delete(schema.guestDevices);
  await db.delete(schema.guests);
  await db.delete(schema.rateLimits);
});

describe("EmailLinkBodySchema", () => {
  it("lowercases the email", () => {
    const parsed = EmailLinkBodySchema.parse({ email: "Gran@Example.COM", turnstileToken: "t" });
    expect(parsed.email).toBe("gran@example.com");
  });

  it("refuses a bad email and extra keys", () => {
    expect(EmailLinkBodySchema.safeParse({ email: "nope", turnstileToken: "t" }).success).toBe(
      false,
    );
    expect(
      EmailLinkBodySchema.safeParse({ email: "a@b.co", turnstileToken: "t", x: 1 }).success,
    ).toBe(false);
  });
});

describe("requestEmailLink", () => {
  it("sends one working 7-day link to a known email", async () => {
    const guest = await addGuest("Gran", "Gran@Example.com");
    expect(await ask({ email: "gran@example.com" })).toBe("accepted");

    const outbox = await db.select().from(schema.emailOutbox);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.toAddress).toBe("gran@example.com");
    expect(outbox[0]?.subject).toBe("Your baby shower gifts");
    expect(outbox[0]?.text).toContain("7 days");
    expect(outbox[0]?.text).toContain("ignore this email");
    expect(outbox[0]?.text).toContain("Ayesha & Mughees");

    const url = outbox[0]?.text.match(/https:\/\/registry\.test\/m\/([A-Za-z0-9_-]{43})/);
    expect(url).not.toBeNull();
    expect(outbox[0]?.html).toContain(url?.[0] ?? "missing");
    const links = await db.select().from(schema.magicLinks);
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({
      guestId: guest.id,
      source: "email",
      expiresAt: NOW + EMAIL_LINK_TTL_MS,
      tokenHash: await hashGuestToken(url?.[1] ?? ""),
    });
    const redeemed = await redeemMagicLink({
      db,
      token: url?.[1] ?? "",
      clientKey: CLIENT,
      nowMs: NOW + 1000,
    });
    expect(redeemed).toMatchObject({ kind: "ok", guestId: guest.id });
  });

  it("answers an unknown email the same way and sends nothing", async () => {
    await addGuest("Gran", "gran@example.com");
    expect(await ask({ email: "stranger@example.com" })).toBe("accepted");
    expect(await db.select().from(schema.emailOutbox)).toHaveLength(0);
    expect(await db.select().from(schema.magicLinks)).toHaveLength(0);
  });

  it("replaces the guest's older emailed link", async () => {
    await addGuest("Gran", "gran@example.com");
    await ask({ email: "gran@example.com" });
    await ask({ email: "gran@example.com", nowMs: NOW + 1000 });
    expect(await db.select().from(schema.magicLinks)).toHaveLength(1);
    expect(await db.select().from(schema.emailOutbox)).toHaveLength(2);
  });

  it("picks the most recent guest when several share an email", async () => {
    await addGuest("Older", "pair@example.com", NOW - 5000);
    const newer = await addGuest("Newer", "pair@example.com", NOW);
    await ask({ email: "pair@example.com" });
    const links = await db.select().from(schema.magicLinks);
    expect(links.map((link) => link.guestId)).toEqual([newer.id]);
  });

  it("sends nothing when email is off", async () => {
    await addGuest("Gran", "gran@example.com");
    await ask({ email: "gran@example.com", mode: "off" });
    expect(await db.select().from(schema.emailOutbox)).toHaveLength(0);
  });

  it("limits each email to 3 requests an hour, known or not", async () => {
    await addGuest("Gran", "gran@example.com");
    for (let i = 0; i < EMAIL_LINK_EMAIL_LIMIT; i++) {
      expect(await ask({ email: "gran@example.com" })).toBe("accepted");
    }
    expect(await ask({ email: "gran@example.com" })).toBe("limited");
    expect(await db.select().from(schema.emailOutbox)).toHaveLength(EMAIL_LINK_EMAIL_LIMIT);
    for (let i = 0; i < EMAIL_LINK_EMAIL_LIMIT; i++) await ask({ email: "x@example.com" });
    expect(await ask({ email: "x@example.com" })).toBe("limited");
    expect(await ask({ email: "gran@example.com", nowMs: NOW + EMAIL_LINK_WINDOW_MS })).toBe(
      "accepted",
    );
  });

  it("limits each IP to 10 requests an hour", async () => {
    for (let i = 0; i < EMAIL_LINK_IP_LIMIT; i++) {
      expect(await ask({ email: `guest${i}@example.com` })).toBe("accepted");
    }
    expect(await ask({ email: "another@example.com" })).toBe("limited");
    expect(
      await ask({ email: "another@example.com", client: ClientKeySchema.parse("5.6.7.8") }),
    ).toBe("accepted");
  });

  it("keeps the address out of the limit key", async () => {
    await ask({ email: "gran@example.com" });
    const keys = (await db.select().from(schema.rateLimits)).map((row) => row.key);
    expect(keys).toContain(`email-link:email:${await hashEmail("gran@example.com")}`);
    expect(keys.join()).not.toContain("gran");
  });
});
