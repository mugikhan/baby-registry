import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import * as schema from "@/db/schema";
import seedSql from "../drizzle/0015_seed_registry_items.sql?raw";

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
