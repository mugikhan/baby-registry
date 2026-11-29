import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { SettingsUpdateSchema } from "@/lib/admin-settings";
import { getSettings, updateSettings } from "@/server/admin/settings";

const db = drizzle(env.DB, { schema });
const context = { db, actorEmail: "organiser@example.com", nowMs: Date.UTC(2026, 10, 26) };

beforeEach(async () => {
  await db.delete(schema.auditLog);
  await db
    .update(schema.settings)
    .set({ title: "Ayesha & Mughees", welcome: "", cashNote: "" })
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
    expect(result).toEqual({ title: "Naledi", welcome: "Hello", cashNote: "" });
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

  it("leaves the PIN columns alone", async () => {
    const before = await db.query.settings.findFirst({ where: eq(schema.settings.id, 1) });
    await updateSettings(context, { title: "Naledi" });
    const after = await db.query.settings.findFirst({ where: eq(schema.settings.id, 1) });
    expect(after?.pinVersion).toBe(before?.pinVersion);
    expect(after?.pinHmac).toBe(before?.pinHmac);
  });
});
