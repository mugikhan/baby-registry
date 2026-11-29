import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { sendEmail, type EmailMessage } from "@/server/email";
import { parseEmailConfig } from "@/server/email-config";

const db = drizzle(env.DB, { schema });
const NOW = Date.UTC(2026, 10, 29);
const message: EmailMessage = {
  to: "ann@example.com",
  subject: "Hello",
  text: "Plain",
  html: "<p>Plain</p>",
};

beforeEach(async () => {
  await db.delete(schema.emailOutbox);
});

describe("parseEmailConfig", () => {
  it("defaults to off when EMAIL_MODE is absent", () => {
    expect(parseEmailConfig({})).toEqual({ mode: "off" });
  });

  it("accepts outbox without a key", () => {
    expect(parseEmailConfig({ EMAIL_MODE: "outbox" })).toEqual({ mode: "outbox" });
  });

  it("needs the key and the sender for resend", () => {
    expect(() => parseEmailConfig({ EMAIL_MODE: "resend" })).toThrow();
    expect(() => parseEmailConfig({ EMAIL_MODE: "resend", RESEND_API_KEY: "re_1" })).toThrow();
    expect(
      parseEmailConfig({ EMAIL_MODE: "resend", RESEND_API_KEY: "re_1", EMAIL_FROM: "a@b.test" }),
    ).toEqual({ mode: "resend", apiKey: "re_1", from: "a@b.test" });
  });

  it("rejects an unknown mode", () => {
    expect(() => parseEmailConfig({ EMAIL_MODE: "smtp" })).toThrow();
  });
});

describe("sendEmail", () => {
  it("stores the message in the outbox", async () => {
    const sent = await sendEmail({ db, config: { mode: "outbox" }, message, nowMs: NOW });
    expect(sent).toBe(true);
    const rows = await db.select().from(schema.emailOutbox);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      toAddress: "ann@example.com",
      subject: "Hello",
      text: "Plain",
      html: "<p>Plain</p>",
      createdAt: NOW,
    });
  });

  it("sends nothing when email is off", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const sent = await sendEmail({ db, config: { mode: "off" }, message, nowMs: NOW, fetcher });
    expect(sent).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
    expect(await db.select().from(schema.emailOutbox)).toHaveLength(0);
  });

  it("posts the Resend request and leaves the outbox empty", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ id: "1" }));
    const config = { mode: "resend", apiKey: "re_key", from: "Registry <hi@mail.test>" } as const;
    expect(await sendEmail({ db, config, message, nowMs: NOW, fetcher })).toBe(true);

    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer re_key");
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(String(init?.body))).toEqual({
      from: "Registry <hi@mail.test>",
      to: "ann@example.com",
      subject: "Hello",
      text: "Plain",
      html: "<p>Plain</p>",
    });
    expect(await db.select().from(schema.emailOutbox)).toHaveLength(0);
  });

  it("throws when Resend answers with an error", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response("no", { status: 422 }));
    const config = { mode: "resend", apiKey: "k", from: "a@b.test" } as const;
    await expect(sendEmail({ db, config, message, nowMs: NOW, fetcher })).rejects.toThrow("422");
  });
});
