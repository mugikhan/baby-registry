import { eq, sql } from "drizzle-orm";
import * as schema from "@/db/schema";
import { parseHomePage } from "@/lib/home-page";
import type { AdminSettings, SettingsUpdate } from "@/lib/admin-settings";
import type { SessionSecret } from "../brands";
import { encryptPin } from "../crypto";
import { hashPin } from "../pin-store";
import type { AdminContext } from "./items";

const { auditLog, settings } = schema;

type ReadContext = Pick<AdminContext, "db">;

const TEXT_FIELDS = ["title", "welcome", "cashNote"] as const;

/** Reads the page text. It never selects the PIN columns. */
export async function getSettings({ db }: ReadContext): Promise<AdminSettings> {
  const [row] = await db
    .select({
      title: settings.title,
      welcome: settings.welcome,
      cashNote: settings.cashNote,
      homePage: settings.homePage,
    })
    .from(settings)
    .where(eq(settings.id, 1));
  if (!row) throw new Error("The settings row is missing");
  return { ...row, homePage: parseHomePage(row.homePage) };
}

/** Writes only the changed fields, with one audit row. */
export async function updateSettings(
  { db, actorEmail, nowMs }: AdminContext,
  input: SettingsUpdate,
): Promise<AdminSettings> {
  const current = await getSettings({ db });
  const changes: Partial<Pick<AdminSettings, (typeof TEXT_FIELDS)[number]>> & {
    homePage?: string;
  } = {};
  const diff: Record<string, [string, string]> = {};
  for (const field of TEXT_FIELDS) {
    const next = input[field];
    if (next === undefined || next === current[field]) continue;
    changes[field] = next;
    diff[field] = [current[field], next];
  }
  if (input.homePage !== undefined) {
    const before = JSON.stringify(current.homePage);
    const after = JSON.stringify(input.homePage);
    if (before !== after) {
      changes.homePage = after;
      diff["homePage"] = [before, after];
    }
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
  return getSettings({ db });
}

/** Stores the new PIN as an HMAC and a cipher, and bumps the version to sign guests out. */
export async function changePin(
  { db, actorEmail, nowMs }: AdminContext,
  { pin, secret }: { pin: string; secret: SessionSecret },
): Promise<void> {
  const [pinHmac, pinCipher] = await Promise.all([
    hashPin({ secret, pin }),
    encryptPin({ secret, pin }),
  ]);
  await db.batch([
    db
      .update(settings)
      .set({ pinHmac, pinCipher, pinVersion: sql`${settings.pinVersion} + 1` })
      .where(eq(settings.id, 1)),
    db.insert(auditLog).values({
      actorEmail,
      action: "settings.pin",
      entity: "settings",
      entityId: 1,
      diffJson: JSON.stringify({ pin: "changed" }),
      at: nowMs,
    }),
  ]);
}
