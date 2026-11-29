import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { AdminSettings, SettingsUpdate } from "@/lib/admin-settings";
import type { AdminContext } from "./items";

const { auditLog, settings } = schema;

type ReadContext = Pick<AdminContext, "db">;

const TEXT_FIELDS = ["title", "welcome", "cashNote"] as const;

/** Reads the page text. It never selects the PIN columns. */
export async function getSettings({ db }: ReadContext): Promise<AdminSettings> {
  const [row] = await db
    .select({ title: settings.title, welcome: settings.welcome, cashNote: settings.cashNote })
    .from(settings)
    .where(eq(settings.id, 1));
  if (!row) throw new Error("The settings row is missing");
  return row;
}

/** Writes only the changed fields, with one audit row. */
export async function updateSettings(
  { db, actorEmail, nowMs }: AdminContext,
  input: SettingsUpdate,
): Promise<AdminSettings> {
  const current = await getSettings({ db });
  const changes: Partial<AdminSettings> = {};
  const diff: Record<string, [string, string]> = {};
  for (const field of TEXT_FIELDS) {
    const next = input[field];
    if (next === undefined || next === current[field]) continue;
    changes[field] = next;
    diff[field] = [current[field], next];
  }
  if (Object.keys(diff).length === 0) return current;

  await db.batch([
    db.update(settings).set(changes).where(eq(settings.id, 1)),
    db.insert(auditLog).values({
      actorEmail,
      action: "settings.update",
      entity: "settings",
      entityId: 1,
      diffJson: JSON.stringify(diff),
      at: nowMs,
    }),
  ]);
  return { ...current, ...changes };
}
