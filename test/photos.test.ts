import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { MAX_PHOTO_BYTES, PhotoKeySchema } from "@/lib/photo";
import { deleteItem, duplicateItem, getItem } from "@/server/admin/items";
import { readPhoto, removeItemPhoto, setItemPhoto } from "@/server/admin/photos";
import { getGuestList } from "@/server/guest-list";

const db = drizzle(env.DB, { schema });
const actorEmail = "organiser@example.com";
const context = { db, actorEmail, nowMs: Date.UTC(2026, 10, 26), bucket: env.IMAGES };

function jpeg(size = 64) {
  const bytes = new Uint8Array(size);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return bytes.buffer;
}

function webp(size = 64) {
  const bytes = new Uint8Array(size);
  bytes.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  return bytes.buffer;
}

async function auditRows() {
  return db.select().from(schema.auditLog);
}

async function objectKeys() {
  return (await env.IMAGES.list()).objects.map((object) => object.key);
}

beforeEach(async () => {
  await db.delete(schema.auditLog);
  await db.delete(schema.cashGifts);
  await db.delete(schema.claims);
  await db.delete(schema.items);
  await db.delete(schema.categories);
  await db.insert(schema.categories).values({ id: 1, name: "Sleep", emoji: "🛏️", sort: 1 });
  await db
    .insert(schema.items)
    .values({ id: 1, type: "gift", status: "published", categoryId: 1, title: "Cot" });
  const { objects } = await env.IMAGES.list();
  await Promise.all(objects.map((object) => env.IMAGES.delete(object.key)));
});

describe("setItemPhoto", () => {
  it.each([
    ["a text file", "text/plain", jpeg()],
    ["a missing type", null, jpeg()],
    ["a PNG", "image/png", jpeg()],
    ["a JPEG body with a WebP type", "image/webp", jpeg()],
    ["a WebP body with a JPEG type", "image/jpeg", webp()],
    ["a body that is not an image", "image/jpeg", new TextEncoder().encode("hello world").buffer],
    ["an empty body", "image/jpeg", new ArrayBuffer(0)],
    ["a body over 2 MB", "image/jpeg", jpeg(MAX_PHOTO_BYTES + 1)],
  ])("refuses %s and changes nothing", async (_name, contentType, bytes) => {
    const result = await setItemPhoto(context, { id: 1, contentType, bytes });
    expect(result).toMatchObject({ kind: "invalid", errors: { photo: expect.any(String) } });
    expect((await getItem({ db, id: 1 }))?.imageKey).toBeNull();
    expect(await objectKeys()).toEqual([]);
    expect(await auditRows()).toHaveLength(0);
  });

  it("accepts a body of exactly 2 MB", async () => {
    const result = await setItemPhoto(context, {
      id: 1,
      contentType: "image/jpeg",
      bytes: jpeg(MAX_PHOTO_BYTES),
    });
    expect(result.kind).toBe("updated");
  });

  it("reports an unknown item and stores nothing", async () => {
    const result = await setItemPhoto(context, {
      id: 999,
      contentType: "image/jpeg",
      bytes: jpeg(),
    });
    expect(result).toEqual({ kind: "not-found" });
    expect(await objectKeys()).toEqual([]);
  });

  it("stores a WebP under a random key, sets image_key and writes one audit row", async () => {
    const result = await setItemPhoto(context, {
      id: 1,
      contentType: "image/webp",
      bytes: webp(),
    });
    if (result.kind !== "updated") throw new Error("Not updated");
    const key = result.item.imageKey ?? "";
    expect(PhotoKeySchema.safeParse(key).success).toBe(true);
    expect(key.endsWith(".webp")).toBe(true);
    expect((await getItem({ db, id: 1 }))?.imageKey).toBe(key);
    expect((await env.IMAGES.head(key))?.httpMetadata?.contentType).toBe("image/webp");

    const rows = await auditRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ action: "item.photo", entityId: 1, actorEmail });
    expect(JSON.parse(rows[0]?.diffJson ?? "")).toEqual({ imageKey: [null, key] });
  });

  it("replaces a photo with a new key and deletes the old object", async () => {
    const first = await setItemPhoto(context, { id: 1, contentType: "image/jpeg", bytes: jpeg() });
    const second = await setItemPhoto(context, { id: 1, contentType: "image/webp", bytes: webp() });
    if (first.kind !== "updated" || second.kind !== "updated") throw new Error("Not updated");
    expect(second.item.imageKey).not.toBe(first.item.imageKey);
    expect(await objectKeys()).toEqual([second.item.imageKey]);
    expect(await auditRows()).toHaveLength(2);
  });
});

describe("removeItemPhoto", () => {
  it("clears the key, deletes the object and writes one audit row", async () => {
    const set = await setItemPhoto(context, { id: 1, contentType: "image/jpeg", bytes: jpeg() });
    if (set.kind !== "updated") throw new Error("Not updated");
    await db.delete(schema.auditLog);

    const result = await removeItemPhoto(context, { id: 1 });
    expect(result).toMatchObject({ kind: "updated", item: { imageKey: null } });
    expect((await getItem({ db, id: 1 }))?.imageKey).toBeNull();
    expect(await objectKeys()).toEqual([]);
    const rows = await auditRows();
    expect(rows).toHaveLength(1);
    expect(JSON.parse(rows[0]?.diffJson ?? "")).toEqual({ imageKey: [set.item.imageKey, null] });
  });

  it("writes no audit row when the item has no photo", async () => {
    expect(await removeItemPhoto(context, { id: 1 })).toMatchObject({ kind: "updated" });
    expect(await auditRows()).toHaveLength(0);
  });

  it("reports an unknown item", async () => {
    expect(await removeItemPhoto(context, { id: 999 })).toEqual({ kind: "not-found" });
  });
});

describe("item delete and duplicate", () => {
  it("deletes the object with the item", async () => {
    await setItemPhoto(context, { id: 1, contentType: "image/jpeg", bytes: jpeg() });
    expect(await objectKeys()).toHaveLength(1);
    expect(await deleteItem(context, { id: 1 })).toEqual({ kind: "deleted" });
    expect(await objectKeys()).toEqual([]);
  });

  it("still deletes the item when the object delete fails", async () => {
    await setItemPhoto(context, { id: 1, contentType: "image/jpeg", bytes: jpeg() });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = {
      ...context,
      bucket: { delete: () => Promise.reject(new Error("R2 is down")) } as unknown as R2Bucket,
    };
    expect(await deleteItem(failing, { id: 1 })).toEqual({ kind: "deleted" });
    expect(await getItem({ db, id: 1 })).toBeUndefined();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("copies no photo when it duplicates an item", async () => {
    await setItemPhoto(context, { id: 1, contentType: "image/jpeg", bytes: jpeg() });
    const copy = await duplicateItem(context, { id: 1 });
    if (copy.kind !== "created") throw new Error("Not created");
    expect(copy.item.imageKey).toBeNull();
    expect(await objectKeys()).toHaveLength(1);
  });
});

describe("readPhoto", () => {
  it("streams the object with its type and an immutable private cache header", async () => {
    const set = await setItemPhoto(context, { id: 1, contentType: "image/webp", bytes: webp(32) });
    if (set.kind !== "updated") throw new Error("Not updated");
    const response = await readPhoto(env.IMAGES, set.item.imageKey ?? "");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("Cache-Control")).toBe("private, max-age=31536000, immutable");
    expect((await response.arrayBuffer()).byteLength).toBe(32);
  });

  it.each([
    ["an unknown key", `${"0".repeat(32)}.jpg`],
    ["a malformed key", "../etc/passwd"],
    ["an upper-case key", `${"A".repeat(32)}.jpg`],
  ])("returns 404 for %s", async (_name, key) => {
    expect((await readPhoto(env.IMAGES, key)).status).toBe(404);
  });
});

describe("guest list", () => {
  it("carries imageKey for published items", async () => {
    const set = await setItemPhoto(context, { id: 1, contentType: "image/jpeg", bytes: jpeg() });
    if (set.kind !== "updated") throw new Error("Not updated");
    const { items } = await getGuestList({ db });
    expect(items[0]?.imageKey).toBe(set.item.imageKey);
  });
});
