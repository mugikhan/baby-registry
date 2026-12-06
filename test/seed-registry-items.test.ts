import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import * as schema from "@/db/schema";
import seedSql from "../drizzle/0015_seed_registry_items.sql?raw";
import photoSql from "../drizzle/0018_seed_item_photos.sql?raw";
import { ImageUrlsSchema } from "@/lib/photo";

const db = drizzle(env.DB, { schema });

it("seeds six categories and twenty draft items", async () => {
  const categories = await db.select().from(schema.categories);
  const items = await db.select().from(schema.items);
  expect(categories.map((category) => category.name)).toEqual([
    "Clothes",
    "Sleep",
    "Feeding",
    "Bath & care",
    "Nappy changing",
    "Out & about",
  ]);
  expect(items).toHaveLength(20);
  expect(items.every((item) => item.status === "draft")).toBe(true);
  expect(items.filter((item) => item.type === "fund").map((item) => item.qty)).toEqual([
    1, 1, 1, 1,
  ]);
});

it("adds nothing when run again", async () => {
  for (const statement of seedSql.split(/;\s*\n/).filter((part) => part.includes("INSERT"))) {
    await env.DB.prepare(statement).run();
  }
  expect(await db.select().from(schema.categories)).toHaveLength(6);
  expect(await db.select().from(schema.items)).toHaveLength(20);
  const [pram] = await db.select().from(schema.items).where(eq(schema.items.title, "Pram"));
  expect(pram?.type).toBe("fund");
});

it("gives every seeded item three to five https photo links", async () => {
  const rows = await db.select().from(schema.items);
  expect(rows).toHaveLength(20);
  for (const row of rows) {
    const urls = ImageUrlsSchema.parse(JSON.parse(row.imageUrls));
    expect(urls.length, row.title).toBeGreaterThanOrEqual(3);
    expect(urls.length, row.title).toBeLessThanOrEqual(5);
  }
});

it("keeps photo links when the data migration runs again", async () => {
  const before = await db.select().from(schema.items).orderBy(schema.items.id);
  await db.update(schema.items).set({ imageUrls: "[]" }).where(eq(schema.items.title, "Pram"));
  await db
    .update(schema.items)
    .set({ imageUrls: '["https://example.com/mine.jpg"]' })
    .where(eq(schema.items.title, "Clothes 0–3 months"));
  for (const statement of photoSql.split(/;\s*\n/).filter((part) => part.includes("UPDATE"))) {
    await env.DB.prepare(statement).run();
  }
  const after = await db.select().from(schema.items).orderBy(schema.items.id);
  const changed = after.filter((row, index) => row.imageUrls !== before[index]?.imageUrls);
  expect(changed.map((row) => row.title)).toEqual(["Clothes 0–3 months"]);
  expect(changed[0]?.imageUrls).toBe('["https://example.com/mine.jpg"]');
});
