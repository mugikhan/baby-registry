import { and, desc, eq, inArray, lt } from "drizzle-orm";
import { z } from "zod";
import * as schema from "@/db/schema";
import {
  ACTIVITY_PAGE_SIZE,
  type ActivityEntry,
  type ActivityPage,
  type ActivityQuery,
} from "@/lib/admin-activity";
import type { AdminContext } from "./items";

const { auditLog, categories, guests, items, suggestions } = schema;

type ReadContext = Pick<AdminContext, "db">;

const DiffSchema = z.record(z.string(), z.unknown());

function parseDiff(json: string): ActivityEntry["diff"] {
  try {
    const parsed = DiffSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

async function namesFor(
  db: ReadContext["db"],
  rows: { entity: ActivityEntry["entity"]; entityId: number }[],
) {
  const idsOf = (entity: ActivityEntry["entity"]) => [
    ...new Set(rows.filter((row) => row.entity === entity).map((row) => row.entityId)),
  ];
  const [itemIds, categoryIds, guestIds, suggestionIds] = [
    idsOf("item"),
    idsOf("category"),
    idsOf("guest"),
    idsOf("suggestion"),
  ];
  const [itemRows, categoryRows, guestRows, suggestionRows] = await Promise.all([
    itemIds.length > 0
      ? db.select({ id: items.id, name: items.title }).from(items).where(inArray(items.id, itemIds))
      : [],
    categoryIds.length > 0
      ? db
          .select({ id: categories.id, name: categories.name })
          .from(categories)
          .where(inArray(categories.id, categoryIds))
      : [],
    guestIds.length > 0
      ? db
          .select({ id: guests.id, name: guests.name })
          .from(guests)
          .where(inArray(guests.id, guestIds))
      : [],
    suggestionIds.length > 0
      ? db
          .select({ id: suggestions.id, name: suggestions.title })
          .from(suggestions)
          .where(inArray(suggestions.id, suggestionIds))
      : [],
  ]);
  const toMap = (list: { id: number; name: string }[]) =>
    new Map(list.map((row) => [row.id, row.name]));
  const names: Partial<Record<ActivityEntry["entity"], Map<number, string>>> = {
    item: toMap(itemRows),
    category: toMap(categoryRows),
    guest: toMap(guestRows),
    suggestion: toMap(suggestionRows),
  };
  return names;
}

/** Lists audit rows newest first. `nextBefore` is the cursor for the next page, or null. */
export async function listActivity(
  { db }: ReadContext,
  { entity, before }: ActivityQuery,
): Promise<ActivityPage> {
  const rows = await db
    .select()
    .from(auditLog)
    .where(
      and(
        entity === undefined ? undefined : eq(auditLog.entity, entity),
        before === undefined ? undefined : lt(auditLog.id, before),
      ),
    )
    .orderBy(desc(auditLog.id))
    .limit(ACTIVITY_PAGE_SIZE + 1);

  const page = rows.slice(0, ACTIVITY_PAGE_SIZE);
  const names = await namesFor(db, page);
  const entries = page.map((row): ActivityEntry => {
    const diff = parseDiff(row.diffJson);
    const fromDiff = diff["title"] ?? diff["name"];
    const deleted = Array.isArray(fromDiff) && typeof fromDiff[0] === "string" ? fromDiff[0] : null;
    return {
      id: row.id,
      actorEmail: row.actorEmail,
      action: row.action,
      entity: row.entity,
      entityId: row.entityId,
      subject: names[row.entity]?.get(row.entityId) ?? deleted,
      diff,
      at: row.at,
    };
  });
  const last = page.at(-1);
  return { entries, nextBefore: rows.length > ACTIVITY_PAGE_SIZE && last ? last.id : null };
}
