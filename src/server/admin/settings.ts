import { eq, sql } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { FieldErrors } from "@/lib/admin-items";
import { DEFAULT_STAMP_EMOJI, parseHomePage, type HomePage, type Stamp } from "@/lib/home-page";
import type { AdminSettings, SettingsUpdate } from "@/lib/admin-settings";
import { newPhotoKey } from "@/lib/photo";
import type { SessionSecret } from "../brands";
import { encryptPin } from "../crypto";
import { hashPin } from "../pin-store";
import type { AdminContext } from "./items";
import { validatePhotoUpload } from "./photos";
import { deleteObject } from "./r2";

const { auditLog, settings } = schema;

type ReadContext = Pick<AdminContext, "db">;

type BucketContext = AdminContext & { bucket: R2Bucket };

export type SettingsResult =
  | { kind: "updated"; settings: AdminSettings }
  | { kind: "invalid"; errors: FieldErrors };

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

function headingStamp(page: HomePage): Stamp | null {
  for (const section of page.sections) {
    if (section.kind === "heading") return section.stamp;
  }
  return null;
}

function stampPhotoKey(page: HomePage): string | null {
  const stamp = headingStamp(page);
  return stamp?.kind === "photo" ? stamp.key : null;
}

function withStamp(page: HomePage, stamp: Stamp): HomePage {
  return {
    sections: page.sections.map((section) =>
      section.kind === "heading" ? { ...section, stamp } : section,
    ),
  };
}

/** Writes only the changed fields, with one audit row. A stamp photo must already be uploaded. */
export async function updateSettings(
  { db, actorEmail, nowMs, bucket }: AdminContext & { bucket?: R2Bucket },
  input: SettingsUpdate,
): Promise<SettingsResult> {
  const current = await getSettings({ db });
  const storedKey = stampPhotoKey(current.homePage);
  if (input.homePage !== undefined) {
    const nextKey = stampPhotoKey(input.homePage);
    if (nextKey !== null && nextKey !== storedKey) {
      const index = input.homePage.sections.findIndex((section) => section.kind === "heading");
      return {
        kind: "invalid",
        errors: { [`sections.${index}.stamp`]: "Upload the photo again" },
      };
    }
  }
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
  if (Object.keys(diff).length === 0) return { kind: "updated", settings: current };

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
  if (bucket && input.homePage !== undefined && storedKey !== null) {
    if (stampPhotoKey(input.homePage) === null) await deleteObject(bucket, storedKey);
  }
  return { kind: "updated", settings: await getSettings({ db }) };
}

export type StampResult = SettingsResult;

/** Stores an uploaded stamp photo, then drops the previous photo object. */
export async function setStampPhoto(
  { db, actorEmail, nowMs, bucket }: BucketContext,
  { contentType, bytes }: { contentType: string | null; bytes: ArrayBuffer },
): Promise<StampResult> {
  const checked = validatePhotoUpload({ contentType, bytes });
  if (!checked.ok) return { kind: "invalid", errors: checked.errors };

  const current = await getSettings({ db });
  const key = newPhotoKey(checked.type);
  await bucket.put(key, bytes, { httpMetadata: { contentType: checked.type } });
  try {
    await writeStamp({ db, actorEmail, nowMs }, current, {
      kind: "photo",
      key,
    });
  } catch (error) {
    await deleteObject(bucket, key);
    throw error;
  }
  await deleteObject(bucket, stampPhotoKey(current.homePage));
  return { kind: "updated", settings: await getSettings({ db }) };
}

/** Resets the stamp to the default emoji and deletes the photo object. */
export async function removeStampPhoto({
  db,
  actorEmail,
  nowMs,
  bucket,
}: BucketContext): Promise<StampResult> {
  const current = await getSettings({ db });
  const storedKey = stampPhotoKey(current.homePage);
  if (storedKey === null) return { kind: "updated", settings: current };
  await writeStamp({ db, actorEmail, nowMs }, current, {
    kind: "emoji",
    emoji: DEFAULT_STAMP_EMOJI,
  });
  await deleteObject(bucket, storedKey);
  return { kind: "updated", settings: await getSettings({ db }) };
}

async function writeStamp(
  { db, actorEmail, nowMs }: AdminContext,
  current: AdminSettings,
  stamp: Stamp,
): Promise<void> {
  const before = headingStamp(current.homePage);
  await db.batch([
    db
      .update(settings)
      .set({ homePage: JSON.stringify(withStamp(current.homePage, stamp)) })
      .where(eq(settings.id, 1)),
    db.insert(auditLog).values({
      actorEmail,
      action: "settings.stamp",
      entity: "settings",
      entityId: 1,
      diffJson: JSON.stringify({ stamp: [before, stamp] }),
      at: nowMs,
    }),
  ]);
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
