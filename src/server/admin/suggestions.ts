import { and, asc, desc, eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { AdminSuggestion, SuggestionStatus } from "@/lib/admin-suggestions";
import { createItem, type AdminContext } from "./items";

const { auditLog, categories, guests, suggestions } = schema;

type ReadContext = Pick<AdminContext, "db">;

export type ApproveResult =
  | { kind: "approved"; itemId: number }
  | { kind: "decided" }
  | { kind: "no-category" }
  | { kind: "not-found" };

export type RejectResult = { kind: "rejected" } | { kind: "decided" } | { kind: "not-found" };

/** Lists suggestions with the guest's name, oldest first. */
export async function listSuggestions({
  db,
  status,
}: ReadContext & { status: SuggestionStatus }): Promise<AdminSuggestion[]> {
  return db
    .select({
      id: suggestions.id,
      guestName: guests.name,
      title: suggestions.title,
      link: suggestions.link,
      categoryId: suggestions.categoryId,
      categoryName: categories.name,
      note: suggestions.note,
      status: suggestions.status,
      createdAt: suggestions.createdAt,
    })
    .from(suggestions)
    .innerJoin(guests, eq(guests.id, suggestions.guestId))
    .leftJoin(categories, eq(categories.id, suggestions.categoryId))
    .where(eq(suggestions.status, status))
    .orderBy(status === "pending" ? asc(suggestions.createdAt) : desc(suggestions.decidedAt));
}

async function claimPending(
  { db, nowMs }: Pick<AdminContext, "db" | "nowMs">,
  { id, status }: { id: number; status: "approved" | "rejected" },
): Promise<boolean> {
  const claimed = await db
    .update(suggestions)
    .set({ status, decidedAt: nowMs })
    .where(and(eq(suggestions.id, id), eq(suggestions.status, "pending")))
    .returning({ id: suggestions.id });
  return claimed.length > 0;
}

async function releaseClaim({ db }: Pick<AdminContext, "db">, id: number) {
  await db
    .update(suggestions)
    .set({ status: "pending", decidedAt: null })
    .where(eq(suggestions.id, id));
}

function decisionAudit({
  actorEmail,
  nowMs,
  id,
  action,
  diff,
}: Pick<AdminContext, "actorEmail" | "nowMs"> & {
  id: number;
  action: "suggestion.approve" | "suggestion.reject";
  diff: Record<string, [unknown, unknown]>;
}) {
  return {
    actorEmail,
    action,
    entity: "suggestion",
    entityId: id,
    diffJson: JSON.stringify(diff),
    at: nowMs,
  } satisfies typeof auditLog.$inferInsert;
}

/** Turns a pending suggestion into a draft gift and writes audit rows for both. */
export async function approveSuggestion(
  context: AdminContext,
  { id }: { id: number },
): Promise<ApproveResult> {
  const { db, actorEmail, nowMs } = context;
  const [current] = await db.select().from(suggestions).where(eq(suggestions.id, id));
  if (!current) return { kind: "not-found" };
  if (current.status !== "pending") return { kind: "decided" };

  const categoryId =
    current.categoryId ??
    (
      await db
        .select({ id: categories.id })
        .from(categories)
        .orderBy(asc(categories.sort), asc(categories.id))
        .limit(1)
    )[0]?.id;
  if (categoryId === undefined) return { kind: "no-category" };

  // Claiming first stops two organisers from creating two items.
  if (!(await claimPending(context, { id, status: "approved" }))) return { kind: "decided" };
  try {
    const created = await createItem(context, {
      type: "gift",
      title: current.title,
      categoryId,
      note: current.note,
      qty: 1,
      ...(current.link ? { link: current.link } : {}),
    });
    if (created.kind === "invalid") throw new Error("The suggestion could not become an item");
    await db.insert(auditLog).values(
      decisionAudit({
        actorEmail,
        nowMs,
        id,
        action: "suggestion.approve",
        diff: { status: ["pending", "approved"], itemId: [null, created.item.id] },
      }),
    );
    return { kind: "approved", itemId: created.item.id };
  } catch (error) {
    await releaseClaim(context, id);
    throw error;
  }
}

export async function rejectSuggestion(
  context: AdminContext,
  { id }: { id: number },
): Promise<RejectResult> {
  const { db, actorEmail, nowMs } = context;
  const [current] = await db
    .select({ status: suggestions.status })
    .from(suggestions)
    .where(eq(suggestions.id, id));
  if (!current) return { kind: "not-found" };
  if (current.status !== "pending") return { kind: "decided" };
  if (!(await claimPending(context, { id, status: "rejected" }))) return { kind: "decided" };
  await db.insert(auditLog).values(
    decisionAudit({
      actorEmail,
      nowMs,
      id,
      action: "suggestion.reject",
      diff: { status: ["pending", "rejected"] },
    }),
  );
  return { kind: "rejected" };
}
