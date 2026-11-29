import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { getGuestList } from "@/server/guest-list";
import {
  GuestTokenSchema,
  cancelClaim,
  chooseFund,
  chooseFundForNewGuest,
  getCashNote,
  withdrawFund,
  createGuest,
  findGuest,
  getGuestSummary,
  hashGuestToken,
  newGuestToken,
  reserveForNewGuest,
  renameGuest,
  reserveGift,
} from "@/server/claims";

const db = drizzle(env.DB, { schema });
const NOW = Date.UTC(2026, 10, 27);

async function addItem(values: Partial<typeof schema.items.$inferInsert> & { id: number }) {
  await db.insert(schema.items).values({
    type: "gift",
    status: "published",
    categoryId: 1,
    title: `Item ${values.id}`,
    ...values,
  });
}

async function addGuest(name: string) {
  const { guest } = await createGuest({ db, name, nowMs: NOW });
  return guest;
}

async function claimCount(itemId: number) {
  return (await db.select().from(schema.claims).where(eq(schema.claims.itemId, itemId))).length;
}

beforeEach(async () => {
  await db.delete(schema.cashGifts);
  await db.delete(schema.claims);
  await db.delete(schema.magicLinks);
  await db.delete(schema.suggestions);
  await db.delete(schema.guestDevices);
  await db.delete(schema.guests);
  await db.delete(schema.items);
  await db.delete(schema.categories);
  await db.insert(schema.categories).values({ id: 1, name: "Sleep", emoji: "🛏️", sort: 1 });
});

describe("guest token", () => {
  it("makes 32 random bytes as base64url", () => {
    const token = newGuestToken();
    expect(GuestTokenSchema.safeParse(token).success).toBe(true);
    expect(newGuestToken()).not.toBe(token);
  });

  it("stores only the SHA-256 hash and finds the guest by token", async () => {
    const { guest, token } = await createGuest({ db, name: "Ann", nowMs: NOW });
    const [row] = await db.select().from(schema.guests);
    expect(row?.deviceTokenHash).toBe(await hashGuestToken(token));
    expect(row?.deviceTokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(await findGuest({ db, token })).toEqual(guest);
    expect(await findGuest({ db, token: newGuestToken() })).toBeUndefined();
    expect(await findGuest({ db, token: "not a token" })).toBeUndefined();
    expect(await findGuest({ db, token: undefined })).toBeUndefined();
  });
});

describe("reserveGift", () => {
  it("gives exactly one of two parallel claims the last slot", async () => {
    await addItem({ id: 1, qty: 1 });
    const [ann, ben] = [await addGuest("Ann"), await addGuest("Ben")];
    const results = await Promise.all([
      reserveGift({ db, itemId: 1, guestId: ann.id, nowMs: NOW }),
      reserveGift({ db, itemId: 1, guestId: ben.id, nowMs: NOW }),
    ]);
    expect([...results].sort()).toEqual(["created", "taken"]);
    expect(await claimCount(1)).toBe(1);
  });

  it("takes three guests on quantity 3 and refuses a fourth", async () => {
    await addItem({ id: 1, qty: 3 });
    const guests = [
      await addGuest("Ann"),
      await addGuest("Ben"),
      await addGuest("Cy"),
      await addGuest("Di"),
    ];
    const results = [];
    for (const guest of guests) {
      results.push(await reserveGift({ db, itemId: 1, guestId: guest.id, nowMs: NOW }));
    }
    expect(results).toEqual(["created", "created", "created", "taken"]);
    expect(await claimCount(1)).toBe(3);
  });

  it("reports a repeat claim as already held and changes nothing", async () => {
    await addItem({ id: 1, qty: 2 });
    const ann = await addGuest("Ann");
    expect(await reserveGift({ db, itemId: 1, guestId: ann.id, nowMs: NOW })).toBe("created");
    expect(await reserveGift({ db, itemId: 1, guestId: ann.id, nowMs: NOW + 1 })).toBe("already");
    expect(await claimCount(1)).toBe(1);
  });

  it("reports already held when the item is full", async () => {
    await addItem({ id: 1, qty: 1 });
    const ann = await addGuest("Ann");
    await reserveGift({ db, itemId: 1, guestId: ann.id, nowMs: NOW });
    expect(await reserveGift({ db, itemId: 1, guestId: ann.id, nowMs: NOW })).toBe("already");
  });

  it("refuses draft, archived, fund and unknown items", async () => {
    await addItem({ id: 1, status: "draft" });
    await addItem({ id: 2, status: "archived" });
    await addItem({ id: 3, type: "fund" });
    const ann = await addGuest("Ann");
    for (const itemId of [1, 2, 3, 99]) {
      expect(await reserveGift({ db, itemId, guestId: ann.id, nowMs: NOW })).toBe("not-found");
    }
    expect(await db.select().from(schema.claims)).toEqual([]);
  });
});

describe("reserveForNewGuest", () => {
  it("keeps the guest and returns a token when the reserve succeeds", async () => {
    await addItem({ id: 1 });
    const { result, token } = await reserveForNewGuest({
      db,
      name: "Ann",
      itemId: 1,
      nowMs: NOW,
    });
    expect(result).toBe("created");
    expect(await findGuest({ db, token })).toMatchObject({ name: "Ann" });
  });

  it("gives a new guest one device row", async () => {
    const { guest, token } = await createGuest({ db, name: "Ann", nowMs: NOW });
    const devices = await db.select().from(schema.guestDevices);
    expect(devices).toEqual([
      { tokenHash: await hashGuestToken(token), guestId: guest.id, createdAt: NOW },
    ]);
  });

  it("leaves no guest or device after a refused reserve", async () => {
    await reserveForNewGuest({ db, name: "Ben", itemId: 99, nowMs: NOW });
    expect(await db.select().from(schema.guests)).toEqual([]);
    expect(await db.select().from(schema.guestDevices)).toEqual([]);
  });

  it("deletes the new guest when the gift is taken", async () => {
    await addItem({ id: 1, qty: 1 });
    const ann = await addGuest("Ann");
    await reserveGift({ db, itemId: 1, guestId: ann.id, nowMs: NOW });
    const outcome = await reserveForNewGuest({ db, name: "Ben", itemId: 1, nowMs: NOW });
    expect(outcome).toEqual({ result: "taken", token: undefined });
    expect((await db.select().from(schema.guests)).map((g) => g.name)).toEqual(["Ann"]);
  });

  it("deletes the new guest when the gift does not exist", async () => {
    const outcome = await reserveForNewGuest({ db, name: "Ben", itemId: 99, nowMs: NOW });
    expect(outcome).toEqual({ result: "not-found", token: undefined });
    expect(await db.select().from(schema.guests)).toEqual([]);
  });
});

describe("getGuestSummary", () => {
  it("returns the empty summary without a guest", async () => {
    expect(await getGuestSummary({ db, guest: undefined })).toEqual({
      name: null,
      claimedItemIds: [],
      fundItemIds: [],
      pendingSuggestions: [],
    });
  });

  it("lists the guest's own claims and funds only", async () => {
    await addItem({ id: 1 });
    await addItem({ id: 2 });
    await addItem({ id: 3, type: "fund" });
    const ann = await addGuest("Ann");
    const ben = await addGuest("Ben");
    await reserveGift({ db, itemId: 2, guestId: ann.id, nowMs: NOW });
    await reserveGift({ db, itemId: 1, guestId: ann.id, nowMs: NOW });
    await reserveGift({ db, itemId: 1, guestId: ben.id, nowMs: NOW });
    await db.insert(schema.cashGifts).values({ itemId: 3, guestId: ann.id, createdAt: NOW });
    expect(await getGuestSummary({ db, guest: ann })).toMatchObject({
      name: "Ann",
      claimedItemIds: [1, 2],
      fundItemIds: [3],
    });
  });
});

describe("cancelClaim", () => {
  it("removes only the caller's own claim", async () => {
    await addItem({ id: 1, qty: 2 });
    const [ann, ben] = [await addGuest("Ann"), await addGuest("Ben")];
    await reserveGift({ db, itemId: 1, guestId: ann.id, nowMs: NOW });
    await reserveGift({ db, itemId: 1, guestId: ben.id, nowMs: NOW });
    expect(await cancelClaim({ db, itemId: 1, guestId: ann.id })).toBe(true);
    expect(await cancelClaim({ db, itemId: 1, guestId: ann.id })).toBe(false);
    expect((await getGuestSummary({ db, guest: ben })).claimedItemIds).toEqual([1]);
    expect(await claimCount(1)).toBe(1);
  });

  it("refuses a guest who holds no claim and leaves the claim in place", async () => {
    await addItem({ id: 1, qty: 1 });
    const [ann, ben] = [await addGuest("Ann"), await addGuest("Ben")];
    await reserveGift({ db, itemId: 1, guestId: ann.id, nowMs: NOW });
    expect(await cancelClaim({ db, itemId: 1, guestId: ben.id })).toBe(false);
    expect(await claimCount(1)).toBe(1);
  });

  it("frees the slot so another guest can reserve", async () => {
    await addItem({ id: 1, qty: 1 });
    const [ann, ben] = [await addGuest("Ann"), await addGuest("Ben")];
    await reserveGift({ db, itemId: 1, guestId: ann.id, nowMs: NOW });
    expect(await reserveGift({ db, itemId: 1, guestId: ben.id, nowMs: NOW })).toBe("taken");
    await cancelClaim({ db, itemId: 1, guestId: ann.id });
    expect(await reserveGift({ db, itemId: 1, guestId: ben.id, nowMs: NOW })).toBe("created");
  });
});

describe("renameGuest", () => {
  it("changes the name the guest list shows in takenBy", async () => {
    await addItem({ id: 1, qty: 1 });
    const ann = await addGuest("Ann");
    await reserveGift({ db, itemId: 1, guestId: ann.id, nowMs: NOW });
    expect(await renameGuest({ db, guestId: ann.id, name: "Auntie Ann" })).toEqual({
      id: ann.id,
      name: "Auntie Ann",
    });
    const { items } = await getGuestList({ db });
    expect(items[0]).toMatchObject({ takenBy: ["Auntie Ann"] });
  });
});

describe("chooseFund", () => {
  it("stores the message and email and keeps the first note on a repeat", async () => {
    await addItem({ id: 1, type: "fund" });
    const ann = await addGuest("Ann");
    const first = await chooseFund({
      db,
      itemId: 1,
      guestId: ann.id,
      email: "ann@example.com",
      message: "For the pram",
      nowMs: NOW,
    });
    const again = await chooseFund({
      db,
      itemId: 1,
      guestId: ann.id,
      email: "other@example.com",
      message: "Changed",
      nowMs: NOW + 1,
    });
    expect([first, again]).toEqual(["created", "already"]);
    const rows = await db.select().from(schema.cashGifts);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ note: "For the pram", createdAt: NOW });
    const [guest] = await db.select().from(schema.guests);
    expect(guest?.email).toBe("ann@example.com");
  });

  it("leaves the stored email alone when none is given", async () => {
    await addItem({ id: 1, type: "fund" });
    await addItem({ id: 2, type: "fund" });
    const ann = await addGuest("Ann");
    await chooseFund({ db, itemId: 1, guestId: ann.id, email: "ann@example.com", nowMs: NOW });
    await chooseFund({ db, itemId: 2, guestId: ann.id, nowMs: NOW });
    const [guest] = await db.select().from(schema.guests);
    expect(guest?.email).toBe("ann@example.com");
  });

  it("refuses gift, draft, archived and unknown items", async () => {
    await addItem({ id: 1, type: "gift" });
    await addItem({ id: 2, type: "fund", status: "draft" });
    await addItem({ id: 3, type: "fund", status: "archived" });
    const ann = await addGuest("Ann");
    for (const itemId of [1, 2, 3, 99]) {
      expect(await chooseFund({ db, itemId, guestId: ann.id, nowMs: NOW })).toBe("not-found");
    }
    expect(await db.select().from(schema.cashGifts)).toEqual([]);
  });

  it("deletes a new guest after a refused choice", async () => {
    const outcome = await chooseFundForNewGuest({ db, name: "Ben", itemId: 99, nowMs: NOW });
    expect(outcome).toEqual({ result: "not-found", token: undefined });
    expect(await db.select().from(schema.guests)).toEqual([]);
    expect(await db.select().from(schema.guestDevices)).toEqual([]);
  });

  it("keeps a new guest after a successful choice", async () => {
    await addItem({ id: 1, type: "fund" });
    const { result, token } = await chooseFundForNewGuest({
      db,
      name: "Ben",
      itemId: 1,
      nowMs: NOW,
    });
    expect(result).toBe("created");
    expect(await findGuest({ db, token })).toMatchObject({ name: "Ben" });
  });
});

describe("withdrawFund", () => {
  it("removes only the owner's choice", async () => {
    await addItem({ id: 1, type: "fund" });
    const [ann, ben] = [await addGuest("Ann"), await addGuest("Ben")];
    await chooseFund({ db, itemId: 1, guestId: ann.id, nowMs: NOW });
    await chooseFund({ db, itemId: 1, guestId: ben.id, nowMs: NOW });
    expect(await withdrawFund({ db, itemId: 1, guestId: ann.id })).toBe(true);
    expect(await withdrawFund({ db, itemId: 1, guestId: ann.id })).toBe(false);
    const rows = await db.select().from(schema.cashGifts);
    expect(rows.map((row) => row.guestId)).toEqual([ben.id]);
  });
});

describe("funds in the guest list and summary", () => {
  it("shows only the giver count for a fund", async () => {
    await addItem({ id: 1, type: "fund" });
    const ann = await addGuest("Ann Secret");
    await chooseFund({
      db,
      itemId: 1,
      guestId: ann.id,
      email: "ann@example.com",
      message: "Secret message",
      nowMs: NOW,
    });
    const json = JSON.stringify(await getGuestList({ db }));
    expect(json).toContain('"givers":1');
    expect(json).not.toMatch(/Ann Secret|ann@example|Secret message/);
  });

  it("adds the cash note to the summary only when the guest holds a fund", async () => {
    await db.update(schema.settings).set({ cashNote: "Bring cash" });
    await addItem({ id: 1, type: "fund" });
    const ann = await addGuest("Ann");
    expect(await getGuestSummary({ db, guest: ann })).not.toHaveProperty("cashNote");
    await chooseFund({ db, itemId: 1, guestId: ann.id, nowMs: NOW });
    expect(await getGuestSummary({ db, guest: ann })).toMatchObject({ cashNote: "Bring cash" });
    expect(await getCashNote({ db })).toBe("Bring cash");
  });
});
