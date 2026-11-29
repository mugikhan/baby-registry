import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import {
  ACTIVITY_PAGE_SIZE,
  ActivityQuerySchema,
  describeActivity,
  formatSaDateTime,
  type ActivityEntry,
} from "@/lib/admin-activity";
import { listActivity } from "@/server/admin/activity";

const db = drizzle(env.DB, { schema });
const NOW = Date.UTC(2026, 10, 26, 8, 30);

type Entity = (typeof schema.auditLog.$inferInsert)["entity"];

function row(
  index: number,
  entity: Entity = "item",
  extra: Partial<typeof schema.auditLog.$inferInsert> = {},
) {
  return {
    actorEmail: "organiser@example.com",
    action: "item.update",
    entity,
    entityId: 1,
    diffJson: JSON.stringify({ qty: [1, 2] }),
    at: NOW + index,
    ...extra,
  };
}

async function insertRows(count: number) {
  for (let start = 0; start < count; start += 10) {
    const size = Math.min(10, count - start);
    await db.insert(schema.auditLog).values(Array.from({ length: size }, (_, i) => row(start + i)));
  }
}

beforeEach(async () => {
  await db.delete(schema.auditLog);
  await db.delete(schema.items);
  await db.delete(schema.categories);
  await db.insert(schema.categories).values({ id: 1, name: "Sleep", emoji: "🛏️", sort: 1 });
  await db
    .insert(schema.items)
    .values({ id: 1, type: "gift", status: "published", categoryId: 1, title: "Pram", qty: 2 });
});

describe("listActivity", () => {
  it("returns newest first with the item name", async () => {
    await db.insert(schema.auditLog).values([row(0), row(1)]);
    const page = await listActivity({ db }, {});
    expect(page.entries.map((entry) => entry.at)).toEqual([NOW + 1, NOW]);
    expect(page.entries[0]?.subject).toBe("Pram");
    expect(page.nextBefore).toBeNull();
  });

  it("pages 50 at a time with a cursor", async () => {
    await insertRows(120);
    const first = await listActivity({ db }, {});
    expect(first.entries).toHaveLength(ACTIVITY_PAGE_SIZE);
    expect(first.nextBefore).toBe(first.entries.at(-1)?.id);
    const second = await listActivity({ db }, { before: first.nextBefore ?? 0 });
    expect(second.entries).toHaveLength(ACTIVITY_PAGE_SIZE);
    const third = await listActivity({ db }, { before: second.nextBefore ?? 0 });
    expect(third.entries).toHaveLength(20);
    expect(third.nextBefore).toBeNull();
    const ids = [...first.entries, ...second.entries, ...third.entries].map((entry) => entry.id);
    expect(new Set(ids).size).toBe(120);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
  });

  it("gives no next page for exactly 50 rows", async () => {
    await insertRows(50);
    expect((await listActivity({ db }, {})).nextBefore).toBeNull();
  });

  it("filters by entity", async () => {
    await db
      .insert(schema.auditLog)
      .values([
        row(0),
        row(1, "settings", { action: "settings.update", diffJson: "{}" }),
        row(2, "category", { action: "category.update" }),
      ]);
    const page = await listActivity({ db }, { entity: "settings" });
    expect(page.entries.map((entry) => entry.entity)).toEqual(["settings"]);
  });

  it("keeps the name of a deleted item from the diff", async () => {
    await db.insert(schema.auditLog).values(
      row(0, "item", {
        action: "item.delete",
        entityId: 99,
        diffJson: JSON.stringify({ title: ["Cot", null] }),
      }),
    );
    const [entry] = (await listActivity({ db }, {})).entries;
    expect(entry && describeActivity(entry)).toBe("deleted Cot");
  });

  it("survives a diff that is not JSON", async () => {
    await db.insert(schema.auditLog).values(row(0, "item", { diffJson: "not json" }));
    const [entry] = (await listActivity({ db }, {})).entries;
    expect(entry?.diff).toEqual({});
  });
});

describe("ActivityQuerySchema", () => {
  it("accepts a known entity and a numeric cursor", () => {
    expect(ActivityQuerySchema.parse({ entity: "claim", before: "7" })).toEqual({
      entity: "claim",
      before: 7,
    });
  });

  it("refuses an unknown entity and a bad cursor", () => {
    expect(ActivityQuerySchema.safeParse({ entity: "user" }).success).toBe(false);
    expect(ActivityQuerySchema.safeParse({ before: "abc" }).success).toBe(false);
    expect(ActivityQuerySchema.safeParse({ before: "0" }).success).toBe(false);
  });
});

function entry(action: string, extra: Partial<ActivityEntry> = {}): ActivityEntry {
  return {
    id: 1,
    actorEmail: "organiser@example.com",
    action,
    entity: "item",
    entityId: 1,
    subject: "Pram",
    diff: {},
    at: NOW,
    ...extra,
  };
}

describe("describeActivity", () => {
  it("lists changed fields", () => {
    expect(describeActivity(entry("item.update", { diff: { qty: [1, 2] } }))).toBe(
      "changed Pram: qty 1 → 2",
    );
  });

  it("describes a release", () => {
    expect(
      describeActivity(
        entry("claim.release", {
          entity: "claim",
          diff: { guest: ["Gran", null], item: ["Pram", null] },
        }),
      ),
    ).toBe("released Pram from Gran");
  });

  it("describes the settings changes without values", () => {
    expect(describeActivity(entry("settings.update", { entity: "settings" }))).toBe(
      "changed the page text",
    );
    expect(describeActivity(entry("settings.pin", { entity: "settings" }))).toBe(
      "changed the family PIN",
    );
  });

  it("falls back for an unknown action and a missing name", () => {
    expect(describeActivity(entry("thing.explode"))).toBe("made a change (thing.explode)");
    expect(describeActivity(entry("item.delete", { subject: null }))).toBe("deleted item 1");
  });

  it("shortens a long value", () => {
    const text = describeActivity(entry("item.update", { diff: { note: ["", "x".repeat(100)] } }));
    expect(text.length).toBeLessThan(80);
  });
});

describe("formatSaDateTime", () => {
  it("shows South African time", () => {
    expect(formatSaDateTime(Date.UTC(2026, 10, 26, 22, 5))).toBe("2026-11-27 00:05");
  });
});
