import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { formatSaDate } from "@/lib/admin-guests";
import {
  guestsToCsv,
  issueGuestLink,
  listGuests,
  releaseCashGift,
  releaseClaim,
} from "@/server/admin/guests";
import { getGuestSummary } from "@/server/claims";
import { getGuestList } from "@/server/guest-list";

const db = drizzle(env.DB, { schema });
const actorEmail = "organiser@example.com";
const NOW = Date.UTC(2026, 10, 26);
const context = { db, actorEmail, nowMs: NOW };

beforeEach(async () => {
  await db.delete(schema.auditLog);
  await db.delete(schema.cashGifts);
  await db.delete(schema.claims);
  await db.delete(schema.magicLinks);
  await db.delete(schema.suggestions);
  await db.delete(schema.guestDevices);
  await db.delete(schema.guests);
  await db.delete(schema.items);
  await db.delete(schema.categories);
  await db.insert(schema.categories).values({ id: 1, name: "Sleep", emoji: "🛏️", sort: 1 });
  await db.insert(schema.items).values([
    { id: 1, type: "gift", status: "published", categoryId: 1, title: "Night light", qty: 2 },
    { id: 2, type: "gift", status: "archived", categoryId: 1, title: "High chair" },
    { id: 3, type: "gift", status: "draft", categoryId: 1, title: "Monitor" },
    { id: 4, type: "fund", status: "published", categoryId: 1, title: "Pram fund" },
  ]);
  await db.insert(schema.guests).values([
    { id: 1, name: "Naledi", email: "naledi@example.com", deviceTokenHash: "h1", createdAt: NOW },
    { id: 2, name: "Gran", email: null, deviceTokenHash: "h2", createdAt: NOW },
    { id: 3, name: "Sipho", email: null, deviceTokenHash: "h3", createdAt: NOW },
  ]);
  await db.insert(schema.claims).values([
    { id: 1, itemId: 1, guestId: 1, createdAt: NOW },
    { id: 2, itemId: 2, guestId: 1, createdAt: NOW + 1 },
    { id: 3, itemId: 3, guestId: 2, createdAt: NOW + 2 },
    { id: 4, itemId: 1, guestId: 2, createdAt: NOW + 3 },
  ]);
  await db
    .insert(schema.cashGifts)
    .values([{ id: 1, itemId: 4, guestId: 1, note: "Congrats!", createdAt: NOW + 4 }]);
});

describe("listGuests", () => {
  it("lists claims on archived and draft items with title and status", async () => {
    const list = await listGuests({ db });
    expect(list.map((guest) => guest.name)).toEqual(["Gran", "Naledi", "Sipho"]);
    const naledi = list.find((guest) => guest.name === "Naledi");
    expect(naledi?.email).toBe("naledi@example.com");
    expect(naledi?.claims.map((c) => [c.itemTitle, c.itemStatus])).toEqual([
      ["Night light", "published"],
      ["High chair", "archived"],
    ]);
    expect(naledi?.cashGifts).toMatchObject([{ itemTitle: "Pram fund", note: "Congrats!" }]);
    const gran = list.find((guest) => guest.name === "Gran");
    expect(gran?.claims.map((c) => c.itemStatus)).toEqual(["draft", "published"]);
    expect(list.find((guest) => guest.name === "Sipho")?.claims).toEqual([]);
  });

  it("filters by name, ignoring case", async () => {
    expect((await listGuests({ db, query: "  NAL " })).map((guest) => guest.name)).toEqual([
      "Naledi",
    ]);
    expect(await listGuests({ db, query: "zzz" })).toEqual([]);
  });
});

describe("release", () => {
  it("removes only that claim and writes one audit row", async () => {
    expect(await releaseClaim(context, { id: 2 })).toEqual({ kind: "released" });
    const left = await db.select({ id: schema.claims.id }).from(schema.claims);
    expect(left.map((row) => row.id).sort()).toEqual([1, 3, 4]);
    expect(await db.select().from(schema.cashGifts)).toHaveLength(1);
    const audit = await db.select().from(schema.auditLog);
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      actorEmail,
      action: "claim.release",
      entity: "claim",
      entityId: 2,
      at: NOW,
    });
    expect(JSON.parse(audit[0]?.diffJson ?? "")).toEqual({
      guest: ["Naledi", null],
      item: ["High chair", null],
    });
  });

  it("removes a cash choice and writes a cash_gift audit row", async () => {
    expect(await releaseCashGift(context, { id: 1 })).toEqual({ kind: "released" });
    expect(await db.select().from(schema.cashGifts)).toHaveLength(0);
    expect(await db.select().from(schema.claims)).toHaveLength(4);
    const audit = await db.select().from(schema.auditLog);
    expect(audit).toMatchObject([{ entity: "cash_gift", entityId: 1 }]);
  });

  it("returns not-found and writes no audit row for a missing id", async () => {
    expect(await releaseClaim(context, { id: 99 })).toEqual({ kind: "not-found" });
    expect(await releaseCashGift(context, { id: 99 })).toEqual({ kind: "not-found" });
    expect(await db.select().from(schema.auditLog)).toHaveLength(0);
  });

  it("frees the gift for other guests", async () => {
    await releaseClaim(context, { id: 1 });
    const { items } = await getGuestList({ db });
    expect(items.find((item) => item.id === 1)).toMatchObject({ taken: 1 });
  });
});

describe("issueGuestLink", () => {
  it("returns a URL on the guest origin and audits it without the token", async () => {
    const result = await issueGuestLink(context, { id: 1, origin: "https://guests.example.com" });
    if (result.kind !== "issued") throw new Error("Expected a link");
    expect(result.url).toMatch(/^https:\/\/guests\.example\.com\/m\/[A-Za-z0-9_-]{43}$/);
    const links = await db.select().from(schema.magicLinks);
    expect(links).toMatchObject([{ guestId: 1, source: "organiser", expiresAt: NOW + 604800000 }]);
    const audit = await db.select().from(schema.auditLog);
    expect(audit).toMatchObject([{ action: "guest.link", entity: "guest", entityId: 1 }]);
    expect(audit[0]?.diffJson).not.toContain(result.url.split("/m/")[1]);
  });

  it("returns not-found for a missing guest", async () => {
    expect(await issueGuestLink(context, { id: 99, origin: "https://x.example" })).toEqual({
      kind: "not-found",
    });
    expect(await db.select().from(schema.magicLinks)).toHaveLength(0);
  });
});

describe("guestsToCsv", () => {
  it("writes the header, one row per choice and one row for a guest with none", async () => {
    const lines = guestsToCsv(await listGuests({ db })).split("\r\n");
    expect(lines[0]).toBe("guest,email,type,item,item status,message,date");
    expect(lines).toContain("Gran,,gift,Monitor,draft,,2026-11-26");
    expect(lines).toContain(
      "Naledi,naledi@example.com,cash,Pram fund,published,Congrats!,2026-11-26",
    );
    expect(lines).toContain("Sipho,,,,,,");
    expect(lines.at(-1)).toBe("");
    expect(lines).toHaveLength(1 + 4 + 1 + 1 + 1);
  });

  it("quotes commas, quotes and newlines", () => {
    const csv = guestsToCsv([
      {
        id: 1,
        name: 'Smith, "Jo"',
        email: null,
        claims: [],
        cashGifts: [
          {
            id: 1,
            itemId: 1,
            itemTitle: "Fund",
            itemStatus: "published",
            note: "line1\nline2",
            createdAt: NOW,
          },
        ],
      },
    ]);
    expect(csv).toContain('"Smith, ""Jo""",,cash,Fund,published,"line1\nline2",2026-11-26');
  });

  it.each(["=SUM(A1)", "+27 82 000 0000", "-5", "@cmd", "\tx", "\rx"])(
    "prefixes a formula cell %j with an apostrophe",
    (value) => {
      const csv = guestsToCsv([{ id: 1, name: value, email: null, claims: [], cashGifts: [] }]);
      const cell = csv.split("\r\n")[1]?.split(",")[0] ?? "";
      expect(cell.replace(/^"/, "").startsWith("'")).toBe(true);
    },
  );
});

describe("formatSaDate", () => {
  it("uses South African time", () => {
    expect(formatSaDate(Date.UTC(2026, 10, 26, 22, 30))).toBe("2026-11-27");
  });
});

describe("guest routes", () => {
  it("never return an email", async () => {
    const list = JSON.stringify(await getGuestList({ db }));
    const me = JSON.stringify(await getGuestSummary({ db, guest: { id: 1, name: "Naledi" } }));
    for (const body of [list, me]) {
      expect(body).not.toContain("@example.com");
      expect(body).not.toContain("email");
    }
  });
});
