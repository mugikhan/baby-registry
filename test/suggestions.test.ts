import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { createGuest, getGuestSummary } from "@/server/claims";
import {
  CHECK_LIMIT,
  GUEST_PENDING_LIMIT,
  IP_DAILY_LIMIT,
  checkDuplicate,
  checkRateLimited,
  createSuggestion,
  createSuggestionForNewGuest,
} from "@/server/suggestions";

const db = drizzle(env.DB, { schema });
const NOW = Date.UTC(2026, 10, 27);
const IP = "203.0.113.7";

async function addGuest(name: string) {
  const { guest } = await createGuest({ db, name, nowMs: NOW });
  return guest;
}

function suggest(
  guestId: number,
  title: string,
  extra: { link?: string; clientKey?: string } = {},
) {
  return createSuggestion({
    db,
    guestId,
    input: { title, ...(extra.link ? { link: extra.link } : {}) },
    clientKey: extra.clientKey ?? IP,
    nowMs: NOW,
  });
}

beforeEach(async () => {
  await db.delete(schema.rateLimits);
  await db.delete(schema.suggestions);
  await db.delete(schema.guestDevices);
  await db.delete(schema.guests);
  await db.delete(schema.items);
  await db.delete(schema.categories);
  await db.insert(schema.categories).values({ id: 1, name: "Bath", emoji: "🛁", sort: 1 });
  await db.insert(schema.items).values([
    { id: 1, type: "gift", status: "published", categoryId: 1, title: "Hooded towels" },
    { id: 2, type: "gift", status: "draft", categoryId: 1, title: "Baby monitor" },
    { id: 3, type: "gift", status: "archived", categoryId: 1, title: "High chair" },
  ]);
});

describe("checkDuplicate", () => {
  it("matches towel to Hooded towels", async () => {
    expect(await checkDuplicate({ db, title: "towel" })).toEqual({
      duplicate: true,
      matches: [{ title: "Hooded towels", kind: "item" }],
    });
  });

  it("blocks on a draft item without showing its title", async () => {
    expect(await checkDuplicate({ db, title: "Baby monitor" })).toEqual({
      duplicate: true,
      matches: [],
    });
  });

  it("ignores an archived item", async () => {
    expect((await checkDuplicate({ db, title: "High chair" })).duplicate).toBe(false);
  });

  it("matches a pending suggestion by title and shows it", async () => {
    const ann = await addGuest("Ann");
    await suggest(ann.id, "Rocking chair");
    expect(await checkDuplicate({ db, title: "rocking chairs" })).toEqual({
      duplicate: true,
      matches: [{ title: "Rocking chair", kind: "suggestion" }],
    });
  });

  it("ignores a rejected suggestion", async () => {
    const ann = await addGuest("Ann");
    await suggest(ann.id, "Rocking chair");
    await db.update(schema.suggestions).set({ status: "rejected" });
    expect((await checkDuplicate({ db, title: "Rocking chair" })).duplicate).toBe(false);
  });

  it("matches an item by its link", async () => {
    await db
      .update(schema.items)
      .set({ link: "https://example.com/towels/" })
      .where(eq(schema.items.id, 1));
    const result = await checkDuplicate({
      db,
      title: "Cloth",
      link: "https://www.example.com/towels",
    });
    expect(result.duplicate).toBe(true);
  });
});

describe("createSuggestion", () => {
  it("stores the normalised fields", async () => {
    const ann = await addGuest("Ann");
    expect(
      (await suggest(ann.id, "Rocking Chair!", { link: "https://WWW.Shop.com/Chair/?a=1" })).result,
    ).toBe("created");
    const [row] = await db.select().from(schema.suggestions);
    expect(row).toMatchObject({
      guestId: ann.id,
      title: "Rocking Chair!",
      titleNorm: "rocking chair",
      linkNorm: "shop.com/Chair",
      status: "pending",
      note: "",
      decidedAt: null,
    });
  });

  it("refuses a duplicate with the visible matches", async () => {
    const ann = await addGuest("Ann");
    expect(await suggest(ann.id, "Towel")).toEqual({
      result: "duplicate",
      matches: [{ title: "Hooded towels", kind: "item" }],
    });
    expect(await db.select().from(schema.suggestions)).toHaveLength(0);
  });

  it("refuses a duplicate of a draft item with no matches to show", async () => {
    const ann = await addGuest("Ann");
    expect(await suggest(ann.id, "Baby monitor")).toEqual({ result: "duplicate", matches: [] });
  });

  it("refuses the 6th pending suggestion", async () => {
    const ann = await addGuest("Ann");
    const titles = ["Pram", "Cot mattress", "Rocking chair", "Play mat", "Bouncer"];
    expect(titles).toHaveLength(GUEST_PENDING_LIMIT);
    for (const [index, title] of titles.entries()) {
      expect((await suggest(ann.id, title, { clientKey: `ip-${index}` })).result).toBe("created");
    }
    expect((await suggest(ann.id, "Sling", { clientKey: "ip-9" })).result).toBe("guest-limit");
  });

  it("frees a slot when a suggestion is rejected", async () => {
    const ann = await addGuest("Ann");
    for (const title of ["Pram", "Cot mattress", "Rocking chair", "Play mat", "Bouncer"]) {
      await suggest(ann.id, title, { clientKey: title });
    }
    await db
      .update(schema.suggestions)
      .set({ status: "rejected" })
      .where(eq(schema.suggestions.title, "Pram"));
    expect((await suggest(ann.id, "Sling")).result).toBe("created");
  });

  it("refuses the 21st suggestion from one IP in a day", async () => {
    for (let n = 0; n < IP_DAILY_LIMIT; n += 1) {
      const guest = await addGuest(`Guest ${n}`);
      expect(
        (await suggest(guest.id, `Gadget number ${String.fromCharCode(97 + n)}x`)).result,
      ).toBe("created");
    }
    const last = await addGuest("Last");
    expect((await suggest(last.id, "One more gadget")).result).toBe("ip-limit");
    expect((await suggest(last.id, "One more gadget", { clientKey: "other-ip" })).result).toBe(
      "created",
    );
  });

  it("does not count a refused duplicate toward the IP limit", async () => {
    const ann = await addGuest("Ann");
    for (let n = 0; n < 3; n += 1) await suggest(ann.id, "Towel");
    expect(await db.select().from(schema.rateLimits)).toHaveLength(0);
  });

  it("starts a new IP window after a day", async () => {
    const ann = await addGuest("Ann");
    await suggest(ann.id, "Pram");
    await db
      .update(schema.rateLimits)
      .set({ count: IP_DAILY_LIMIT, windowStart: NOW - 25 * 3600_000 });
    expect((await suggest(ann.id, "Sling")).result).toBe("created");
  });

  it("refuses an unknown category", async () => {
    const ann = await addGuest("Ann");
    const outcome = await createSuggestion({
      db,
      guestId: ann.id,
      input: { title: "Sling", categoryId: 99 },
      clientKey: IP,
      nowMs: NOW,
    });
    expect(outcome.result).toBe("bad-category");
  });
});

describe("createSuggestionForNewGuest", () => {
  it("creates the guest with the suggestion", async () => {
    const outcome = await createSuggestionForNewGuest({
      db,
      name: "Joy",
      input: { title: "Sling" },
      clientKey: IP,
      nowMs: NOW,
    });
    expect(outcome.result).toBe("created");
    expect(outcome.token).toBeDefined();
    expect(await db.select().from(schema.guests)).toHaveLength(1);
  });

  it("removes the new guest when the suggestion is refused", async () => {
    const outcome = await createSuggestionForNewGuest({
      db,
      name: "Joy",
      input: { title: "Towel" },
      clientKey: IP,
      nowMs: NOW,
    });
    expect(outcome).toMatchObject({ result: "duplicate", token: undefined });
    expect(outcome.matches).toEqual([{ title: "Hooded towels", kind: "item" }]);
    expect(await db.select().from(schema.guests)).toHaveLength(0);
    expect(await db.select().from(schema.guestDevices)).toHaveLength(0);
  });
});

describe("pending suggestions in the guest summary", () => {
  it("lists only the guest's pending suggestions", async () => {
    const [ann, ben] = [await addGuest("Ann"), await addGuest("Ben")];
    await suggest(ann.id, "Sling");
    await suggest(ben.id, "Pram");
    const summary = await getGuestSummary({ db, guest: ann });
    expect(summary.pendingSuggestions.map((row) => row.title)).toEqual(["Sling"]);
  });
});

describe("checkRateLimited", () => {
  it("allows the limit and refuses the next check", async () => {
    for (let n = 0; n < CHECK_LIMIT; n += 1) {
      expect(await checkRateLimited({ db, clientKey: IP, now: NOW })).toBe(false);
    }
    expect(await checkRateLimited({ db, clientKey: IP, now: NOW })).toBe(true);
    expect(await checkRateLimited({ db, clientKey: "other", now: NOW })).toBe(false);
  });
});
