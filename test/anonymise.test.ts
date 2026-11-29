import { env } from "cloudflare:workers";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { DELETE_AFTER_MS } from "@/lib/guest-deletion";
import { anonymiseGuests } from "@/server/admin/anonymise";
import { releaseCashGift, releaseClaim } from "@/server/admin/guests";
import { ClientKeySchema } from "@/server/brands";
import { createGuest, findGuest } from "@/server/claims";
import { issueEmailLink, issueSelfLink, redeemMagicLink } from "@/server/magic-links";

const db = drizzle(env.DB, { schema });
const actorEmail = "organiser@example.com";
const BEFORE = Date.UTC(2026, 10, 26);
const AFTER = DELETE_AFTER_MS + 1000;
const NAMES = ["Naledi Dlamini", "Gran Joy", "Sipho Nkosi"];

let tokens: string[] = [];
let ids: number[] = [];
let linkToken = "";

async function allText(): Promise<string> {
  const tables = await Promise.all([
    db.select().from(schema.guests),
    db.select().from(schema.claims),
    db.select().from(schema.cashGifts),
    db.select().from(schema.suggestions),
    db.select().from(schema.auditLog),
  ]);
  return JSON.stringify(tables);
}

beforeEach(async () => {
  await db.delete(schema.auditLog);
  await db.delete(schema.emailOutbox);
  await db.delete(schema.cashGifts);
  await db.delete(schema.claims);
  await db.delete(schema.magicLinks);
  await db.delete(schema.suggestions);
  await db.delete(schema.guestDevices);
  await db.delete(schema.guests);
  await db.delete(schema.items);
  await db.delete(schema.categories);
  await db.delete(schema.rateLimits);
  await db.insert(schema.categories).values({ id: 1, name: "Sleep", emoji: "🛏️", sort: 1 });
  await db.insert(schema.items).values([
    { id: 1, type: "gift", status: "published", categoryId: 1, title: "Night light", qty: 3 },
    { id: 2, type: "fund", status: "published", categoryId: 1, title: "Pram fund" },
  ]);
  tokens = [];
  ids = [];
  for (const name of NAMES) {
    const { guest, token } = await createGuest({ db, name, nowMs: BEFORE });
    tokens.push(token);
    ids.push(guest.id);
    await db
      .update(schema.guests)
      .set({ email: `${guest.name.split(" ")[0]?.toLowerCase()}@example.com` })
      .where(eqId(guest.id));
  }
  await db.insert(schema.claims).values([
    { itemId: 1, guestId: ids[0] ?? 0, note: "Secret note", createdAt: BEFORE },
    { itemId: 1, guestId: ids[1] ?? 0, createdAt: BEFORE },
    { itemId: 1, guestId: ids[2] ?? 0, createdAt: BEFORE },
  ]);
  await db
    .insert(schema.cashGifts)
    .values([{ itemId: 2, guestId: ids[0] ?? 0, note: "Congrats Naledi", createdAt: BEFORE }]);
  await db.insert(schema.suggestions).values({
    guestId: ids[1] ?? 0,
    title: "Cot",
    titleNorm: "cot",
    note: "From Gran Joy",
    createdAt: BEFORE,
  });
  await db.insert(schema.emailOutbox).values({
    toAddress: "naledi@example.com",
    subject: "Your link",
    text: "t",
    html: "h",
    createdAt: BEFORE,
  });
  linkToken = await issueSelfLink({ db, guestId: ids[0] ?? 0, nowMs: BEFORE });
  await issueEmailLink({ db, guestId: ids[1] ?? 0, nowMs: BEFORE });
});

function eqId(id: number) {
  return sql`${schema.guests.id} = ${id}`;
}

describe("anonymiseGuests", () => {
  it("refuses before the delete date and changes nothing", async () => {
    const before = await allText();
    const result = await anonymiseGuests({ db, actorEmail, nowMs: DELETE_AFTER_MS - 1 });
    expect(result).toEqual({ kind: "too-early" });
    expect(await allText()).toBe(before);
    expect(await db.select().from(schema.guestDevices)).toHaveLength(3);
  });

  it("removes every personal detail and keeps the choices", async () => {
    const result = await anonymiseGuests({ db, actorEmail, nowMs: AFTER });
    expect(result).toEqual({
      kind: "anonymised",
      counts: { guests: 3, devices: 3, links: 2, emails: 1 },
    });
    const guests = await db.select().from(schema.guests);
    expect(guests).toHaveLength(3);
    for (const guest of guests) {
      expect(guest.name).toBe(`Guest ${guest.id}`);
      expect(guest.email).toBeNull();
    }
    expect(new Set(guests.map((guest) => guest.deviceTokenHash)).size).toBe(3);
    expect(await db.select().from(schema.guestDevices)).toHaveLength(0);
    expect(await db.select().from(schema.magicLinks)).toHaveLength(0);
    expect(await db.select().from(schema.emailOutbox)).toHaveLength(0);
    const claims = await db.select().from(schema.claims);
    expect(claims).toHaveLength(3);
    expect(claims.every((claim) => claim.note === null)).toBe(true);
    const cash = await db.select().from(schema.cashGifts);
    expect(cash).toHaveLength(1);
    expect(cash[0]?.note).toBeNull();
    const suggestions = await db.select().from(schema.suggestions);
    expect(suggestions.map((s) => [s.title, s.note, s.guestId])).toEqual([["Cot", "", ids[1]]]);
  });

  it("keeps no guest name in the audit log", async () => {
    const [claim] = await db.select().from(schema.claims);
    const [gift] = await db.select().from(schema.cashGifts);
    if (!claim || !gift) throw new Error("seed missing");
    const context = { db, actorEmail, nowMs: BEFORE };
    await releaseClaim(context, { id: claim.id });
    await releaseCashGift(context, { id: gift.id });
    expect(await allText()).toContain("Naledi Dlamini");

    await anonymiseGuests({ db, actorEmail, nowMs: AFTER });
    const text = await allText();
    for (const name of NAMES) expect(text).not.toContain(name);
    for (const mail of ["naledi@", "gran@", "sipho@"]) expect(text).not.toContain(mail);
    const diffs = await db.select().from(schema.auditLog);
    const release = diffs.find((row) => row.action === "claim.release");
    expect(JSON.parse(release?.diffJson ?? "{}")).toEqual({ item: ["Night light", null] });
  });

  it("writes one audit row with counts only", async () => {
    await anonymiseGuests({ db, actorEmail, nowMs: AFTER });
    const rows = await db.select().from(schema.auditLog);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actorEmail,
      action: "guests.anonymise",
      entity: "guest",
      entityId: 0,
      at: AFTER,
    });
    expect(JSON.parse(rows[0]?.diffJson ?? "")).toEqual({
      guests: 3,
      devices: 3,
      links: 2,
      emails: 1,
    });
  });

  it("stops old device tokens and manage links working", async () => {
    expect(await findGuest({ db, token: tokens[0] })).toBeDefined();
    await anonymiseGuests({ db, actorEmail, nowMs: AFTER });
    for (const token of tokens) expect(await findGuest({ db, token })).toBeUndefined();
    const redeemed = await redeemMagicLink({
      db,
      token: linkToken,
      clientKey: ClientKeySchema.parse("1.2.3.4"),
      nowMs: AFTER,
    });
    expect(redeemed.kind).toBe("invalid");
  });
});
