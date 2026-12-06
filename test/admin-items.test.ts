import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { ItemInputSchema, ItemUpdateSchema, toFieldErrors } from "@/lib/admin-items";
import { getGuestList } from "@/server/guest-list";
import {
  createItem,
  deleteItem,
  duplicateItem,
  getItem,
  listItems,
  reorderCategoryItems,
  setItemStatus,
  updateItem,
} from "@/server/admin/items";

const db = drizzle(env.DB, { schema });
const actorEmail = "organiser@example.com";
const NOW = Date.UTC(2026, 10, 26);
const context = { db, actorEmail, nowMs: NOW, bucket: env.IMAGES };

const validGift = { type: "gift", title: "Night light", categoryId: 1, qty: 2 };

function errorsFor(input: unknown) {
  const parsed = ItemInputSchema.safeParse(input);
  if (parsed.success) throw new Error("The input was accepted");
  return toFieldErrors(parsed.error);
}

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
  await db.insert(schema.categories).values([
    { id: 1, name: "Sleep", emoji: "🛏️", sort: 2 },
    { id: 2, name: "Bath", emoji: "🛁", sort: 1 },
  ]);
});

function parseGift(input: unknown) {
  const parsed = ItemInputSchema.parse(input);
  return parsed;
}

describe("gift input schema", () => {
  it("accepts a valid gift and applies defaults", () => {
    expect(parseGift(validGift)).toEqual({ ...validGift, note: "" });
  });

  it("trims the title", () => {
    expect(parseGift({ ...validGift, title: "  Cot  " }).title).toBe("Cot");
  });

  it.each([
    ["an unknown field", { ...validGift, colour: "blue" }, "colour"],
    ["an http link", { ...validGift, link: "http://example.com" }, "link"],
    ["a javascript link", { ...validGift, link: "javascript:alert(1)" }, "link"],
    ["qty 0", { ...validGift, qty: 0 }, "qty"],
    ["qty 51", { ...validGift, qty: 51 }, "qty"],
    ["an empty title", { ...validGift, title: "   " }, "title"],
    ["a long title", { ...validGift, title: "x".repeat(81) }, "title"],
    ["a long note", { ...validGift, note: "x".repeat(281) }, "note"],
    ["a long emoji", { ...validGift, emoji: "x".repeat(9) }, "emoji"],
    ["a missing category", { type: "gift", title: "Cot", qty: 1 }, "categoryId"],
    ["a zero category", { ...validGift, categoryId: 0 }, "categoryId"],
  ])("refuses %s", (_name, input, field) => {
    expect(errorsFor(input)).toHaveProperty(field);
  });

  it("refuses an unknown type", () => {
    expect(ItemInputSchema.safeParse({ ...validGift, type: "loan" }).success).toBe(false);
  });
});

describe("createItem", () => {
  it("refuses a category that does not exist", async () => {
    const result = await createItem(context, parseGift({ ...validGift, categoryId: 99 }));
    expect(result).toEqual({ kind: "invalid", errors: { categoryId: "Choose a category" } });
    expect(await db.select().from(schema.auditLog)).toHaveLength(0);
  });

  it("creates a draft with updated_by and one audit row", async () => {
    const result = await createItem(
      context,
      parseGift({ ...validGift, link: "https://example.com/x" }),
    );
    if (result.kind !== "created") throw new Error("The item was not created");
    expect(result.item).toMatchObject({
      status: "draft",
      title: "Night light",
      updatedBy: actorEmail,
      categoryName: "Sleep",
      claimCount: 0,
    });

    const rows = await db.select().from(schema.auditLog);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actorEmail,
      action: "item.create",
      entity: "item",
      entityId: result.item.id,
      at: NOW,
    });
    expect(JSON.parse(rows[0]?.diffJson ?? "")).toEqual({
      type: [null, "gift"],
      status: [null, "draft"],
      categoryId: [null, 1],
      title: [null, "Night light"],
      note: [null, ""],
      link: [null, "https://example.com/x"],
      emoji: [null, null],
      imageUrls: [null, []],
      qty: [null, 2],
    });
  });

  it("appends to the end of the category", async () => {
    const first = await createItem(context, parseGift(validGift));
    const second = await createItem(context, parseGift({ ...validGift, title: "Cot" }));
    if (first.kind !== "created" || second.kind !== "created") throw new Error("Not created");
    expect(second.item.sort).toBe(first.item.sort + 1);
  });
});

describe("setItemStatus", () => {
  it("writes one audit row with the changed status and sets updated_by", async () => {
    const created = await createItem(
      { ...context, actorEmail: "first@example.com" },
      parseGift(validGift),
    );
    if (created.kind !== "created") throw new Error("Not created");
    await db.delete(schema.auditLog);

    const result = await setItemStatus(context, { id: created.item.id, status: "published" });
    expect(result).toMatchObject({ kind: "updated", item: { status: "published" } });

    const rows = await db.select().from(schema.auditLog);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actorEmail, action: "item.status", entityId: created.item.id });
    expect(JSON.parse(rows[0]?.diffJson ?? "")).toEqual({ status: ["draft", "published"] });
    expect((await getItem({ db, id: created.item.id }))?.updatedBy).toBe(actorEmail);
  });

  it("writes nothing when the status is unchanged", async () => {
    const created = await createItem(context, parseGift(validGift));
    if (created.kind !== "created") throw new Error("Not created");
    await db.delete(schema.auditLog);
    await setItemStatus(context, { id: created.item.id, status: "draft" });
    expect(await db.select().from(schema.auditLog)).toHaveLength(0);
  });

  it("reports an unknown item", async () => {
    expect(await setItemStatus(context, { id: 999, status: "published" })).toEqual({
      kind: "not-found",
    });
  });
});

describe("listItems", () => {
  it("lists every status in category, sort and id order with claim counts", async () => {
    await db.insert(schema.items).values([
      { id: 1, type: "gift", status: "published", categoryId: 1, title: "A", qty: 2, sort: 1 },
      { id: 2, type: "gift", status: "draft", categoryId: 2, title: "B", sort: 5 },
      { id: 3, type: "gift", status: "archived", categoryId: 2, title: "C", sort: 1 },
    ]);
    await db.insert(schema.guests).values({ id: 1, name: "G", deviceTokenHash: "h", createdAt: 1 });
    await db.insert(schema.claims).values({ itemId: 1, guestId: 1, createdAt: 1 });

    const list = await listItems({ db });
    expect(list.map((item) => [item.id, item.status, item.claimCount])).toEqual([
      [3, "archived", 0],
      [2, "draft", 0],
      [1, "published", 1],
    ]);
  });
});

const validFund = { type: "fund", title: "Pram fund", categoryId: 1 };

describe("fund input schema", () => {
  it("accepts a fund and applies defaults", () => {
    expect(ItemInputSchema.parse(validFund)).toEqual({ ...validFund, note: "" });
  });

  it.each([
    ["a qty", { ...validFund, qty: 1 }, "qty"],
    ["a link", { ...validFund, link: "https://example.com" }, "link"],
    ["an empty title", { ...validFund, title: " " }, "title"],
    ["a long title", { ...validFund, title: "x".repeat(81) }, "title"],
    ["a long note", { ...validFund, note: "x".repeat(281) }, "note"],
    ["a missing category", { type: "fund", title: "Pram" }, "categoryId"],
  ])("refuses %s", (_name, input, field) => {
    expect(errorsFor(input)).toHaveProperty(field);
  });

  it("creates a fund with qty 1 and one audit row", async () => {
    const result = await createItem(context, ItemInputSchema.parse(validFund));
    if (result.kind !== "created") throw new Error("Not created");
    expect(result.item).toMatchObject({ type: "fund", qty: 1, link: null, status: "draft" });
    expect(await db.select().from(schema.auditLog)).toHaveLength(1);
  });
});

async function seedClaimedGift() {
  await db.insert(schema.items).values({
    id: 1,
    type: "gift",
    status: "published",
    categoryId: 1,
    title: "Towels",
    qty: 3,
    sort: 1,
  });
  await db.insert(schema.guests).values([
    { id: 1, name: "A", deviceTokenHash: "a", createdAt: 1 },
    { id: 2, name: "B", deviceTokenHash: "b", createdAt: 1 },
  ]);
  await db.insert(schema.claims).values([
    { itemId: 1, guestId: 1, createdAt: 1 },
    { itemId: 1, guestId: 2, createdAt: 1 },
  ]);
}

describe("item update schema", () => {
  it("refuses a type change", () => {
    const parsed = ItemUpdateSchema.safeParse({ type: "fund" });
    if (parsed.success) throw new Error("The update was accepted");
    expect(Object.keys(toFieldErrors(parsed.error))).toEqual(["type"]);
  });

  it("refuses unknown and invalid fields", () => {
    expect(ItemUpdateSchema.safeParse({ qty: 0 }).success).toBe(false);
    expect(ItemUpdateSchema.safeParse({ link: "http://example.com" }).success).toBe(false);
    expect(ItemUpdateSchema.safeParse({ colour: "blue" }).success).toBe(false);
  });
});

describe("updateItem", () => {
  it("refuses a qty below the claim count", async () => {
    await seedClaimedGift();
    const result = await updateItem(context, { id: 1, input: { qty: 1 } });
    expect(result).toEqual({
      kind: "invalid",
      errors: { qty: "2 guests have already reserved this. Use 2 or more." },
    });
    expect(await db.select().from(schema.auditLog)).toHaveLength(0);
    expect((await getItem({ db, id: 1 }))?.qty).toBe(3);
  });

  it("accepts a qty equal to the claim count and audits only the change", async () => {
    await seedClaimedGift();
    const result = await updateItem(context, { id: 1, input: { qty: 2, title: "Towels" } });
    expect(result).toMatchObject({ kind: "updated", item: { qty: 2, updatedBy: actorEmail } });
    const rows = await db.select().from(schema.auditLog);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ action: "item.update", entityId: 1, actorEmail });
    expect(JSON.parse(rows[0]?.diffJson ?? "")).toEqual({ qty: [3, 2] });
  });

  it("clears a link and an emoji with null", async () => {
    const created = await createItem(
      context,
      ItemInputSchema.parse({ ...validGift, link: "https://example.com/x", emoji: "🌙" }),
    );
    if (created.kind !== "created") throw new Error("Not created");
    const result = await updateItem(context, {
      id: created.item.id,
      input: { link: null, emoji: null },
    });
    expect(result).toMatchObject({ kind: "updated", item: { link: null, emoji: null } });
  });

  it("writes nothing when no field changes", async () => {
    await seedClaimedGift();
    await updateItem(context, { id: 1, input: { title: "Towels", qty: 3 } });
    expect(await db.select().from(schema.auditLog)).toHaveLength(0);
  });

  it("refuses an unknown category and an unknown item", async () => {
    await seedClaimedGift();
    expect(await updateItem(context, { id: 1, input: { categoryId: 99 } })).toEqual({
      kind: "invalid",
      errors: { categoryId: "Choose a category" },
    });
    expect(await updateItem(context, { id: 999, input: { title: "x" } })).toEqual({
      kind: "not-found",
    });
  });

  it("keeps a fund's qty fixed and refuses a link", async () => {
    const created = await createItem(context, ItemInputSchema.parse(validFund));
    if (created.kind !== "created") throw new Error("Not created");
    const result = await updateItem(context, {
      id: created.item.id,
      input: { qty: 5, link: "https://example.com" },
    });
    expect(result).toMatchObject({ kind: "invalid", errors: { qty: expect.any(String) } });
    expect(await getItem({ db, id: created.item.id })).toMatchObject({ type: "fund", qty: 1 });
  });
});

describe("duplicateItem", () => {
  it("creates a draft copy at the end of the category with one audit row", async () => {
    await seedClaimedGift();
    const result = await duplicateItem(context, { id: 1 });
    if (result.kind !== "created") throw new Error("Not created");
    expect(result.item).toMatchObject({
      title: "Towels (copy)",
      status: "draft",
      type: "gift",
      qty: 3,
      claimCount: 0,
      sort: 2,
      updatedBy: actorEmail,
    });
    const rows = await db.select().from(schema.auditLog);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      action: "item.duplicate",
      entityId: result.item.id,
      actorEmail,
    });
    expect(JSON.parse(rows[0]?.diffJson ?? "").copiedFrom).toEqual([null, 1]);
  });

  it("truncates a long title to fit 80 characters", async () => {
    const created = await createItem(
      context,
      ItemInputSchema.parse({ ...validGift, title: "x".repeat(80) }),
    );
    if (created.kind !== "created") throw new Error("Not created");
    const result = await duplicateItem(context, { id: created.item.id });
    if (result.kind !== "created") throw new Error("Not created");
    expect(result.item.title).toHaveLength(80);
    expect(result.item.title.endsWith(" (copy)")).toBe(true);
  });

  it("reports an unknown item", async () => {
    expect(await duplicateItem(context, { id: 999 })).toEqual({ kind: "not-found" });
  });
});

describe("archive and delete", () => {
  async function seedItem(status: "draft" | "published") {
    await db.insert(schema.items).values({
      id: 1,
      type: "gift",
      status,
      categoryId: 1,
      title: "Cot",
      qty: 2,
      sort: 1,
    });
    await db.insert(schema.guests).values({ id: 1, name: "G", deviceTokenHash: "h", createdAt: 1 });
  }

  it("hides an archived item from the guest list and returns it as a draft", async () => {
    await seedItem("published");
    expect((await getGuestList({ db })).items.map((item) => item.id)).toEqual([1]);

    await setItemStatus(context, { id: 1, status: "archived" });
    expect((await getGuestList({ db })).items).toHaveLength(0);

    await setItemStatus(context, { id: 1, status: "draft" });
    expect((await getGuestList({ db })).items).toHaveLength(0);
    const actions = (await db.select().from(schema.auditLog)).map((row) => row.diffJson);
    expect(actions.map((diff) => JSON.parse(diff))).toEqual([
      { status: ["published", "archived"] },
      { status: ["archived", "draft"] },
    ]);
  });

  it("deletes an unreserved item with one audit row holding its fields", async () => {
    await seedItem("draft");
    expect(await deleteItem(context, { id: 1 })).toEqual({ kind: "deleted" });
    expect(await getItem({ db, id: 1 })).toBeUndefined();

    const rows = await db.select().from(schema.auditLog);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actorEmail, action: "item.delete", entityId: 1 });
    expect(JSON.parse(rows[0]?.diffJson ?? "")).toMatchObject({
      title: ["Cot", null],
      status: ["draft", null],
      qty: [2, null],
    });
  });

  it("refuses to delete an item with a claim", async () => {
    await seedItem("published");
    await db.insert(schema.claims).values({ itemId: 1, guestId: 1, createdAt: 1 });
    expect(await deleteItem(context, { id: 1 })).toEqual({
      kind: "reserved",
      claimCount: 1,
      cashGiftCount: 0,
    });
    expect(await getItem({ db, id: 1 })).toBeDefined();
    expect(await db.select().from(schema.auditLog)).toHaveLength(0);
  });

  it("refuses to delete a fund with a cash gift", async () => {
    await seedItem("published");
    await db.insert(schema.cashGifts).values({ itemId: 1, guestId: 1, createdAt: 1 });
    expect(await deleteItem(context, { id: 1 })).toEqual({
      kind: "reserved",
      claimCount: 0,
      cashGiftCount: 1,
    });
    expect(await db.select().from(schema.auditLog)).toHaveLength(0);
  });

  it("reports an unknown item", async () => {
    expect(await deleteItem(context, { id: 999 })).toEqual({ kind: "not-found" });
  });
});

describe("reorderCategoryItems", () => {
  beforeEach(async () => {
    await db.insert(schema.items).values([
      { id: 1, type: "gift", status: "published", categoryId: 1, title: "A", sort: 4 },
      { id: 2, type: "gift", status: "draft", categoryId: 1, title: "B", sort: 9 },
      { id: 3, type: "gift", status: "archived", categoryId: 1, title: "C", sort: 9 },
      { id: 4, type: "gift", status: "published", categoryId: 2, title: "D", sort: 1 },
    ]);
  });

  const idsIn = async (categoryId: number) =>
    (await listItems({ db })).filter((item) => item.categoryId === categoryId);

  it("writes a clean sequence for every status with one audit row", async () => {
    expect(await reorderCategoryItems(context, { categoryId: 1, itemIds: [3, 1, 2] })).toEqual({
      kind: "reordered",
    });
    const rows = await idsIn(1);
    expect(rows.map((item) => [item.id, item.sort, item.updatedBy])).toEqual([
      [3, 1, actorEmail],
      [1, 2, actorEmail],
      [2, 3, actorEmail],
    ]);
    expect((await idsIn(2))[0]?.sort).toBe(1);

    const audit = await db.select().from(schema.auditLog);
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      action: "item.reorder",
      entity: "category",
      entityId: 1,
      actorEmail,
    });
    expect(JSON.parse(audit[0]?.diffJson ?? "")).toEqual({
      order: [
        [1, 2, 3],
        [3, 1, 2],
      ],
    });
  });

  it("changes the guest list order", async () => {
    await db.update(schema.items).set({ status: "published" });
    await reorderCategoryItems(context, { categoryId: 1, itemIds: [2, 3, 1] });
    const guest = await getGuestList({ db });
    expect(guest.items.filter((item) => item.categoryId === 1).map((item) => item.id)).toEqual([
      2, 3, 1,
    ]);
  });

  it.each([
    ["a missing id", [1, 2]],
    ["an extra id", [1, 2, 3, 99]],
    ["an id from another category", [1, 2, 4]],
    ["a duplicate id", [1, 1, 2]],
    ["an empty list", []],
  ])("refuses %s and writes nothing", async (_name, itemIds) => {
    const result = await reorderCategoryItems(context, { categoryId: 1, itemIds });
    expect(result).toMatchObject({ kind: "invalid", errors: { itemIds: expect.any(String) } });
    expect((await idsIn(1)).map((item) => item.sort)).toEqual([4, 9, 9]);
    expect(await db.select().from(schema.auditLog)).toHaveLength(0);
  });

  it("writes nothing when the order and the sequence are already clean", async () => {
    await reorderCategoryItems(context, { categoryId: 1, itemIds: [1, 2, 3] });
    await reorderCategoryItems(context, { categoryId: 1, itemIds: [1, 2, 3] });
    expect(await db.select().from(schema.auditLog)).toHaveLength(1);
  });

  it("reports an unknown category", async () => {
    expect(await reorderCategoryItems(context, { categoryId: 99, itemIds: [] })).toEqual({
      kind: "not-found",
    });
  });
});

describe("photo links", () => {
  const links = ["https://example.com/a.jpg", "https://example.com/b.jpg"];

  it.each([
    ["more than 5 links", Array.from({ length: 6 }, (_, i) => `https://example.com/${i}.jpg`)],
    ["an http link", ["http://example.com/a.jpg"]],
    ["a repeated link", [links[0], links[0]]],
    ["text that is not a link", ["not a link"]],
  ])("refuses %s", (_name, imageUrls) => {
    expect(errorsFor({ ...validGift, imageUrls })).toEqual({
      imageUrls: expect.any(String),
    });
    expect(ItemUpdateSchema.safeParse({ imageUrls }).success).toBe(false);
  });

  it("names the rule in the field error", () => {
    expect(errorsFor({ ...validGift, imageUrls: ["http://example.com/a.jpg"] }).imageUrls).toBe(
      "Use up to 5 links that start with https://",
    );
  });

  it("creates, updates and duplicates with links and audits each change", async () => {
    const created = await createItem(
      context,
      ItemInputSchema.parse({ ...validGift, imageUrls: links }),
    );
    if (created.kind !== "created") throw new Error("Not created");
    expect(created.item.imageUrls).toEqual(links);
    const guest = await getGuestList({ db });
    expect(guest.items).toEqual([]);

    const next = [links[1] ?? ""];
    const updated = await updateItem(context, { id: created.item.id, input: { imageUrls: next } });
    expect(updated).toMatchObject({ kind: "updated", item: { imageUrls: next } });
    const unchanged = await updateItem(context, {
      id: created.item.id,
      input: { imageUrls: next },
    });
    expect(unchanged).toMatchObject({ kind: "updated", item: { imageUrls: next } });

    const copy = await duplicateItem(context, { id: created.item.id });
    if (copy.kind !== "created") throw new Error("Not created");
    expect(copy.item.imageUrls).toEqual(next);

    const audit = await db.select().from(schema.auditLog);
    const update = audit.find((row) => row.action === "item.update");
    expect(JSON.parse(update?.diffJson ?? "")).toEqual({ imageUrls: [links, next] });
    expect(audit.filter((row) => row.action === "item.update")).toHaveLength(1);
  });

  it("lists no links for an item created without them", async () => {
    const created = await createItem(context, ItemInputSchema.parse(validGift));
    if (created.kind !== "created") throw new Error("Not created");
    expect(created.item.imageUrls).toEqual([]);
  });
});
