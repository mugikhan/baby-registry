import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { SettingsUpdateSchema } from "@/lib/admin-settings";
import {
  DEFAULT_HOME_PAGE,
  DEFAULT_HOME_PAGE_JSON,
  type HomePage,
  type Stamp,
} from "@/lib/home-page";
import {
  getSettings,
  removeStampPhoto,
  setStampPhoto,
  updateSettings as saveSettings,
} from "@/server/admin/settings";

const db = drizzle(env.DB, { schema });
const context = { db, actorEmail: "organiser@example.com", nowMs: Date.UTC(2026, 10, 26) };
const bucketContext = { ...context, bucket: env.IMAGES };

async function updateSettings(...args: Parameters<typeof saveSettings>) {
  const result = await saveSettings(...args);
  if (result.kind !== "updated") throw new Error("Not updated");
  return result.settings;
}

function jpeg() {
  const bytes = new Uint8Array(64);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return bytes.buffer;
}

function withStamp(stamp: Stamp): HomePage {
  return {
    sections: DEFAULT_HOME_PAGE.sections.map((section) =>
      section.kind === "heading" ? { ...section, stamp } : section,
    ),
  };
}

async function objectKeys() {
  return (await env.IMAGES.list()).objects.map((object) => object.key);
}

beforeEach(async () => {
  await db.delete(schema.auditLog);
  const { objects } = await env.IMAGES.list();
  await Promise.all(objects.map((object) => env.IMAGES.delete(object.key)));
  await db
    .update(schema.settings)
    .set({
      title: "Ayesha & Mughees",
      welcome: "",
      cashNote: "",
      homePage: DEFAULT_HOME_PAGE_JSON,
    })
    .where(eq(schema.settings.id, 1));
});

describe("settings limits", () => {
  it("trims the text", () => {
    expect(SettingsUpdateSchema.parse({ title: "  Hi  ", welcome: " x\ny " })).toEqual({
      title: "Hi",
      welcome: "x\ny",
    });
  });

  it("refuses an empty or long heading", () => {
    expect(SettingsUpdateSchema.safeParse({ title: "   " }).success).toBe(false);
    expect(SettingsUpdateSchema.safeParse({ title: "a".repeat(61) }).success).toBe(false);
    expect(SettingsUpdateSchema.safeParse({ title: "a".repeat(60) }).success).toBe(true);
  });

  it("limits the welcome and cash note to 500 characters", () => {
    for (const field of ["welcome", "cashNote"]) {
      expect(SettingsUpdateSchema.safeParse({ [field]: "a".repeat(500) }).success).toBe(true);
      expect(SettingsUpdateSchema.safeParse({ [field]: "a".repeat(501) }).success).toBe(false);
    }
  });

  it("refuses unknown fields such as the PIN", () => {
    expect(SettingsUpdateSchema.safeParse({ pinVersion: 9 }).success).toBe(false);
  });
});

describe("updateSettings", () => {
  it("writes changed fields and one audit row", async () => {
    const result = await updateSettings(context, { title: "Naledi", welcome: "Hello" });
    expect(result).toEqual({
      title: "Naledi",
      welcome: "Hello",
      cashNote: "",
      homePage: DEFAULT_HOME_PAGE,
    });
    expect(await getSettings({ db })).toEqual(result);
    const rows = await db.select().from(schema.auditLog);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actorEmail: "organiser@example.com",
      action: "settings.update",
      entity: "settings",
      entityId: 1,
    });
    expect(JSON.parse(rows[0]?.diffJson ?? "")).toEqual({
      title: ["Ayesha & Mughees", "Naledi"],
      welcome: ["", "Hello"],
    });
  });

  it("writes nothing when no value changes", async () => {
    await updateSettings(context, { title: "Ayesha & Mughees", cashNote: "" });
    expect(await db.select().from(schema.auditLog)).toHaveLength(0);
  });

  it("saves a new layout with one audit diff and ignores an unchanged one", async () => {
    const sections = DEFAULT_HOME_PAGE.sections.map((section) =>
      section.kind === "due" ? { ...section, visible: true, date: "2027-03-14" } : section,
    );
    const result = await updateSettings(context, { homePage: { sections } });
    expect(result.homePage.sections).toEqual(sections);
    const rows = await db.select().from(schema.auditLog);
    expect(rows).toHaveLength(1);
    expect(Object.keys(JSON.parse(rows[0]?.diffJson ?? ""))).toEqual(["homePage"]);
    await updateSettings(context, { homePage: { sections } });
    expect(await db.select().from(schema.auditLog)).toHaveLength(1);
  });

  it("falls back to the default layout when the stored row is bad", async () => {
    await db.update(schema.settings).set({ homePage: "{oops" }).where(eq(schema.settings.id, 1));
    expect((await getSettings({ db })).homePage).toEqual(DEFAULT_HOME_PAGE);
  });

  it("leaves the PIN columns alone", async () => {
    const before = await db.query.settings.findFirst({ where: eq(schema.settings.id, 1) });
    await updateSettings(context, { title: "Naledi" });
    const after = await db.query.settings.findFirst({ where: eq(schema.settings.id, 1) });
    expect(after?.pinVersion).toBe(before?.pinVersion);
    expect(after?.pinHmac).toBe(before?.pinHmac);
  });
});

describe("heading stamp", () => {
  async function storedStamp() {
    const heading = (await getSettings({ db })).homePage.sections.find(
      (section) => section.kind === "heading",
    );
    return heading?.stamp;
  }

  it("fills the new heading fields on an old stored row", async () => {
    const old = JSON.stringify({
      sections: DEFAULT_HOME_PAGE.sections.map((section) =>
        section.kind === "heading"
          ? { id: "heading", kind: "heading", visible: true, subtitle: "Hello" }
          : section,
      ),
    });
    await db.update(schema.settings).set({ homePage: old }).where(eq(schema.settings.id, 1));
    const heading = (await getSettings({ db })).homePage.sections[0];
    expect(heading).toMatchObject({
      subtitle: "Hello",
      date: null,
      motion: true,
      stamp: { kind: "emoji", emoji: "🍼" },
    });
  });

  it("stores an uploaded photo, audits it and replaces the old object", async () => {
    const first = await setStampPhoto(bucketContext, {
      contentType: "image/jpeg",
      bytes: jpeg(),
    });
    if (first.kind !== "updated") throw new Error("Not updated");
    const firstStamp = await storedStamp();
    if (firstStamp?.kind !== "photo") throw new Error("Not a photo");
    expect(await objectKeys()).toEqual([firstStamp.key]);

    await setStampPhoto(bucketContext, {
      contentType: "image/jpeg",
      bytes: jpeg(),
    });
    const secondStamp = await storedStamp();
    if (secondStamp?.kind !== "photo") throw new Error("Not a photo");
    expect(secondStamp.key).not.toBe(firstStamp.key);
    expect(await objectKeys()).toEqual([secondStamp.key]);
    const rows = await db.select().from(schema.auditLog);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      action: "settings.stamp",
      entity: "settings",
    });
  });

  it("refuses a bad upload and changes nothing", async () => {
    const result = await setStampPhoto(bucketContext, {
      contentType: "text/plain",
      bytes: jpeg(),
    });
    expect(result).toMatchObject({
      kind: "invalid",
      errors: { photo: expect.any(String) },
    });
    expect(await objectKeys()).toEqual([]);
    expect(await db.select().from(schema.auditLog)).toHaveLength(0);
  });

  it("removes the photo, resets the emoji and deletes the object", async () => {
    await setStampPhoto(bucketContext, {
      contentType: "image/jpeg",
      bytes: jpeg(),
    });
    await db.delete(schema.auditLog);
    const result = await removeStampPhoto(bucketContext);
    expect(result.kind).toBe("updated");
    expect(await storedStamp()).toEqual({ kind: "emoji", emoji: "🍼" });
    expect(await objectKeys()).toEqual([]);
    expect(await db.select().from(schema.auditLog)).toHaveLength(1);
  });

  it("refuses a save that names a photo key that is not stored", async () => {
    const result = await saveSettings(bucketContext, {
      homePage: withStamp({ kind: "photo", key: `${"a".repeat(32)}.jpg` }),
    });
    expect(result).toEqual({
      kind: "invalid",
      errors: { "sections.0.stamp": "Upload the photo again" },
    });
    expect(await storedStamp()).toEqual({ kind: "emoji", emoji: "🍼" });
  });

  it("accepts a save that keeps the stored photo key", async () => {
    await setStampPhoto(bucketContext, {
      contentType: "image/jpeg",
      bytes: jpeg(),
    });
    const stamp = await storedStamp();
    if (stamp?.kind !== "photo") throw new Error("Not a photo");
    const result = await saveSettings(bucketContext, {
      homePage: withStamp(stamp),
    });
    expect(result.kind).toBe("updated");
    expect(await objectKeys()).toEqual([stamp.key]);
  });

  it("deletes the old photo object when a save switches to an emoji", async () => {
    await setStampPhoto(bucketContext, {
      contentType: "image/jpeg",
      bytes: jpeg(),
    });
    await saveSettings(bucketContext, {
      homePage: withStamp({ kind: "emoji", emoji: "🧸" }),
    });
    expect(await storedStamp()).toEqual({ kind: "emoji", emoji: "🧸" });
    expect(await objectKeys()).toEqual([]);
  });
});
