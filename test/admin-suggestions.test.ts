import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { listActivity } from "@/server/admin/activity";
import { approveSuggestion, listSuggestions, rejectSuggestion } from "@/server/admin/suggestions";
import { createGuest } from "@/server/claims";
import { createSuggestion } from "@/server/suggestions";

const db = drizzle(env.DB, { schema });
const NOW = Date.UTC(2026, 10, 27);
const context = { db, actorEmail: "organiser@example.com", nowMs: NOW + 1000 };

let guestId = 0;

async function suggest(title: string, extra: { link?: string; categoryId?: number } = {}) {
  const outcome = await createSuggestion({
    db,
    guestId,
    input: { title, note: "A note", ...extra },
    clientKey: `ip-${title}`,
    nowMs: NOW,
  });
  expect(outcome.result).toBe("created");
  const [row] = await db
    .select()
    .from(schema.suggestions)
    .where(eq(schema.suggestions.title, title));
  if (!row) throw new Error("The suggestion was not stored");
  return row;
}

beforeEach(async () => {
  await db.delete(schema.auditLog);
  await db.delete(schema.rateLimits);
  await db.delete(schema.suggestions);
  await db.delete(schema.guestDevices);
  await db.delete(schema.guests);
  await db.delete(schema.items);
  await db.delete(schema.categories);
  await db.insert(schema.categories).values([
    { id: 1, name: "Sleep", emoji: "🛏️", sort: 2 },
    { id: 2, name: "Bath", emoji: "🛁", sort: 1 },
  ]);
  guestId = (await createGuest({ db, name: "Auntie Joy", nowMs: NOW })).guest.id;
});

describe("listSuggestions", () => {
  it("lists pending suggestions with the guest and category names", async () => {
    await suggest("Rocking chair", { categoryId: 1 });
    await suggest("Sling");
    const rows = await listSuggestions({ db, status: "pending" });
    expect(rows.map((row) => [row.title, row.guestName, row.categoryName])).toEqual([
      ["Rocking chair", "Auntie Joy", "Sleep"],
      ["Sling", "Auntie Joy", null],
    ]);
  });
});

describe("approveSuggestion", () => {
  it("creates a draft gift from the suggestion and writes audit rows", async () => {
    const row = await suggest("Rocking chair", {
      link: "https://example.com/chair",
      categoryId: 1,
    });
    const result = await approveSuggestion(context, { id: row.id });
    if (result.kind !== "approved") throw new Error(`Expected approved, got ${result.kind}`);

    const [item] = await db.select().from(schema.items).where(eq(schema.items.id, result.itemId));
    expect(item).toMatchObject({
      type: "gift",
      status: "draft",
      title: "Rocking chair",
      link: "https://example.com/chair",
      note: "A note",
      categoryId: 1,
      qty: 1,
    });
    const [after] = await db.select().from(schema.suggestions);
    expect(after).toMatchObject({ status: "approved", decidedAt: context.nowMs });

    const audit = await db.select().from(schema.auditLog);
    expect(audit.map((entry) => [entry.action, entry.entity])).toEqual([
      ["item.create", "item"],
      ["suggestion.approve", "suggestion"],
    ]);
    expect(audit[0]?.entityId).toBe(result.itemId);
    expect(audit[1]?.entityId).toBe(row.id);
  });

  it("uses the first category by sort when the suggestion has none", async () => {
    const row = await suggest("Sling");
    const result = await approveSuggestion(context, { id: row.id });
    if (result.kind !== "approved") throw new Error("Expected approved");
    const [item] = await db.select().from(schema.items).where(eq(schema.items.id, result.itemId));
    expect(item?.categoryId).toBe(2);
  });

  it("answers decided on a second approval and makes one item", async () => {
    const row = await suggest("Sling");
    await approveSuggestion(context, { id: row.id });
    expect(await approveSuggestion(context, { id: row.id })).toEqual({ kind: "decided" });
    expect(await db.select().from(schema.items)).toHaveLength(1);
  });

  it("makes one item when two approvals run together", async () => {
    const row = await suggest("Sling");
    const results = await Promise.all([
      approveSuggestion(context, { id: row.id }),
      approveSuggestion(context, { id: row.id }),
    ]);
    expect(results.filter((result) => result.kind === "approved")).toHaveLength(1);
    expect(await db.select().from(schema.items)).toHaveLength(1);
  });

  it("answers not-found for an unknown id", async () => {
    expect(await approveSuggestion(context, { id: 999 })).toEqual({ kind: "not-found" });
  });

  it("answers no-category and leaves the suggestion pending", async () => {
    const row = await suggest("Sling");
    await db.delete(schema.categories);
    expect(await approveSuggestion(context, { id: row.id })).toEqual({ kind: "no-category" });
    expect((await listSuggestions({ db, status: "pending" })).length).toBe(1);
  });
});

describe("rejectSuggestion", () => {
  it("keeps the row as rejected and writes an audit row", async () => {
    const row = await suggest("Sling");
    expect(await rejectSuggestion(context, { id: row.id })).toEqual({ kind: "rejected" });
    const [after] = await db.select().from(schema.suggestions);
    expect(after).toMatchObject({ status: "rejected", decidedAt: context.nowMs });
    expect(await listSuggestions({ db, status: "pending" })).toEqual([]);
    const [entry] = await db.select().from(schema.auditLog);
    expect(entry).toMatchObject({
      action: "suggestion.reject",
      entity: "suggestion",
      entityId: row.id,
    });
  });

  it("answers decided on a second rejection", async () => {
    const row = await suggest("Sling");
    await rejectSuggestion(context, { id: row.id });
    expect(await rejectSuggestion(context, { id: row.id })).toEqual({ kind: "decided" });
    expect(await db.select().from(schema.auditLog)).toHaveLength(1);
  });

  it("answers not-found for an unknown id", async () => {
    expect(await rejectSuggestion(context, { id: 999 })).toEqual({ kind: "not-found" });
  });
});

describe("activity", () => {
  it("names the suggestion in the activity list", async () => {
    const row = await suggest("Sling");
    await rejectSuggestion(context, { id: row.id });
    const page = await listActivity({ db }, {});
    expect(page.entries[0]).toMatchObject({
      action: "suggestion.reject",
      entity: "suggestion",
      subject: "Sling",
    });
  });
});
