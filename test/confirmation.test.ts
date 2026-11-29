import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { ClaimBodySchema, FundBodySchema, createGuest, reserveGift } from "@/server/claims";
import { sendConfirmation } from "@/server/confirmation";
import { manageLinkEmail, confirmationEmail } from "@/server/email-templates";
import { redeemMagicLink } from "@/server/magic-links";
import { ClientKeySchema } from "@/server/brands";

const db = drizzle(env.DB, { schema });
const NOW = Date.UTC(2027, 0, 30);
const ORIGIN = "https://registry.test";

async function setup() {
  await db.insert(schema.items).values([
    { id: 1, type: "gift", status: "published", categoryId: 1, title: "Hooded towels" },
    { id: 2, type: "fund", status: "published", categoryId: 1, title: "Pram fund" },
  ]);
  const { guest } = await createGuest({ db, name: "Joy <b>", nowMs: NOW });
  return guest;
}

function send({
  guestId,
  itemId,
  mode = "outbox",
}: {
  guestId: number;
  itemId: number;
  mode?: "outbox" | "off";
}) {
  return sendConfirmation({
    db,
    config: { mode },
    origin: ORIGIN,
    guestId,
    itemId,
    email: "joy@example.com",
    nowMs: NOW,
  });
}

beforeEach(async () => {
  await db.delete(schema.emailOutbox);
  await db.delete(schema.cashGifts);
  await db.delete(schema.claims);
  await db.delete(schema.magicLinks);
  await db.delete(schema.guestDevices);
  await db.delete(schema.guests);
  await db.delete(schema.items);
  await db.delete(schema.categories);
  await db.delete(schema.settings);
  await db.insert(schema.categories).values({ id: 1, name: "Sleep", emoji: "x", sort: 1 });
  await db.insert(schema.settings).values({ id: 1, title: "T", cashNote: "Bring cash <please>" });
});

describe("request bodies", () => {
  it("accepts email and confirm on a claim and a fund", () => {
    expect(ClaimBodySchema.safeParse({ itemId: 1, email: "a@b.co", confirm: true }).success).toBe(
      true,
    );
    expect(FundBodySchema.safeParse({ itemId: 1, email: "a@b.co", confirm: false }).success).toBe(
      true,
    );
    expect(ClaimBodySchema.safeParse({ itemId: 1, email: "nope" }).success).toBe(false);
    expect(ClaimBodySchema.safeParse({ itemId: 1, confirm: "yes" }).success).toBe(false);
  });
});

describe("reserveGift", () => {
  it("saves the email on a new claim only when one is given", async () => {
    const guest = await setup();
    await reserveGift({ db, itemId: 1, guestId: guest.id, nowMs: NOW });
    const before = await db.query.guests.findFirst({ where: eq(schema.guests.id, guest.id) });
    expect(before?.email).toBeNull();
    await db.delete(schema.claims);
    await reserveGift({ db, itemId: 1, guestId: guest.id, email: "joy@example.com", nowMs: NOW });
    const after = await db.query.guests.findFirst({ where: eq(schema.guests.id, guest.id) });
    expect(after?.email).toBe("joy@example.com");
  });
});

describe("sendConfirmation", () => {
  it("sends one gift confirmation with a working 7-day link", async () => {
    const guest = await setup();
    await send({ guestId: guest.id, itemId: 1 });
    const rows = await db.select().from(schema.emailOutbox);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.toAddress).toBe("joy@example.com");
    expect(rows[0]?.text).toContain("You are bringing Hooded towels.");
    expect(rows[0]?.text).toContain("Ayesha & Mughees");
    expect(rows[0]?.html).toContain("Joy &lt;b&gt;");
    expect(rows[0]?.html).not.toContain("<b>");
    const token = rows[0]?.text.match(/\/m\/([A-Za-z0-9_-]{43})/)?.[1] ?? "";
    const links = await db.select().from(schema.magicLinks);
    expect(links[0]).toMatchObject({ source: "email", expiresAt: NOW + 7 * 24 * 3600 * 1000 });
    const redeemed = await redeemMagicLink({
      db,
      token,
      clientKey: ClientKeySchema.parse("1.1.1.1"),
      nowMs: NOW + 1,
    });
    expect(redeemed).toMatchObject({ kind: "ok", guestId: guest.id });
  });

  it("adds the cash note for a fund", async () => {
    const guest = await setup();
    await send({ guestId: guest.id, itemId: 2 });
    const [row] = await db.select().from(schema.emailOutbox);
    expect(row?.text).toContain("You are giving cash to Pram fund.");
    expect(row?.text).toContain("Bring cash <please>");
    expect(row?.html).toContain("Bring cash &lt;please&gt;");
  });

  it("sends nothing when email is off", async () => {
    const guest = await setup();
    await send({ guestId: guest.id, itemId: 1, mode: "off" });
    expect(await db.select().from(schema.emailOutbox)).toHaveLength(0);
    expect(await db.select().from(schema.magicLinks)).toHaveLength(0);
  });

  it("logs and swallows a missing item", async () => {
    const guest = await setup();
    await expect(send({ guestId: guest.id, itemId: 99 })).resolves.toBeUndefined();
    expect(await db.select().from(schema.emailOutbox)).toHaveLength(0);
  });
});

describe("templates", () => {
  it("escapes values and carries no images or tracking", () => {
    const mail = confirmationEmail({
      name: "<script>",
      itemTitle: "A & B",
      kind: "gift",
      cashNote: "",
      url: "https://x.test/m/abc",
    });
    expect(mail.html).toContain("&lt;script&gt;");
    expect(mail.html).toContain("A &amp; B");
    expect(mail.html).not.toMatch(/<img|<script/);
    expect(manageLinkEmail({ url: "https://x.test/m/abc" }).subject).toBe("Your baby shower gifts");
  });
});
