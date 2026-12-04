import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { AdminItem, FieldErrors } from "@/lib/admin-items";
import {
  matchesMagic,
  MAX_PHOTO_BYTES,
  newPhotoKey,
  PhotoKeySchema,
  PhotoTypeSchema,
  type PhotoType,
} from "@/lib/photo";
import { deleteObject } from "./r2";
import { getItem, type AdminContext } from "./items";

const { auditLog, items } = schema;

type PhotoContext = AdminContext & { bucket: R2Bucket };

export type PhotoResult =
  | { kind: "updated"; item: AdminItem }
  | { kind: "invalid"; errors: FieldErrors }
  | { kind: "not-found" };

export type PhotoCheck = { ok: true; type: PhotoType } | { ok: false; errors: FieldErrors };

/** Checks the declared type, the size, and the leading bytes of an uploaded photo. */
export function validatePhotoUpload({
  contentType,
  bytes,
}: {
  contentType: string | null;
  bytes: ArrayBuffer;
}): PhotoCheck {
  const type = PhotoTypeSchema.safeParse(contentType?.split(";")[0]?.trim().toLowerCase());
  if (!type.success) return { ok: false, errors: { photo: "Use a JPEG or WebP photo" } };
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_PHOTO_BYTES) {
    return { ok: false, errors: { photo: "Use a photo of 2 MB or less" } };
  }
  if (!matchesMagic(type.data, new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 16)))) {
    return { ok: false, errors: { photo: "The file is not the type it says" } };
  }
  return { ok: true, type: type.data };
}

export async function setItemPhoto(
  { db, actorEmail, nowMs, bucket }: PhotoContext,
  { id, contentType, bytes }: { id: number; contentType: string | null; bytes: ArrayBuffer },
): Promise<PhotoResult> {
  const checked = validatePhotoUpload({ contentType, bytes });
  if (!checked.ok) return { kind: "invalid", errors: checked.errors };

  const current = await getItem({ db, id });
  if (!current) return { kind: "not-found" };

  const key = newPhotoKey(checked.type);
  await bucket.put(key, bytes, { httpMetadata: { contentType: checked.type } });
  try {
    await db.batch([
      db.update(items).set({ imageKey: key, updatedBy: actorEmail }).where(eq(items.id, id)),
      db.insert(auditLog).values({
        actorEmail,
        action: "item.photo",
        entity: "item",
        entityId: id,
        diffJson: JSON.stringify({ imageKey: [current.imageKey, key] }),
        at: nowMs,
      }),
    ]);
  } catch (error) {
    await deleteObject(bucket, key);
    throw error;
  }
  await deleteObject(bucket, current.imageKey);
  return { kind: "updated", item: { ...current, imageKey: key, updatedBy: actorEmail } };
}

export async function removeItemPhoto(
  { db, actorEmail, nowMs, bucket }: PhotoContext,
  { id }: { id: number },
): Promise<PhotoResult> {
  const current = await getItem({ db, id });
  if (!current) return { kind: "not-found" };
  if (current.imageKey === null) return { kind: "updated", item: current };

  await db.batch([
    db.update(items).set({ imageKey: null, updatedBy: actorEmail }).where(eq(items.id, id)),
    db.insert(auditLog).values({
      actorEmail,
      action: "item.photo",
      entity: "item",
      entityId: id,
      diffJson: JSON.stringify({ imageKey: [current.imageKey, null] }),
      at: nowMs,
    }),
  ]);
  await deleteObject(bucket, current.imageKey);
  return { kind: "updated", item: { ...current, imageKey: null, updatedBy: actorEmail } };
}

export async function readPhoto(bucket: R2Bucket, rawKey: string): Promise<Response> {
  const key = PhotoKeySchema.safeParse(rawKey);
  const object = key.success ? await bucket.get(key.data) : null;
  if (!object) return new Response("Not found", { status: 404 });
  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
