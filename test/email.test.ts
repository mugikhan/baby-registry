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

  const sesVars = {
    EMAIL_MODE: "ses",
    AWS_SES_ACCESS_KEY_ID: "AKIATEST",
    AWS_SES_SECRET_ACCESS_KEY: "secret",
    AWS_SES_REGION: "af-south-1",
    EMAIL_FROM: "Registry <registry@mail.test>",
    EMAIL_REPLY_TO: "reply@example.com",
  };

  it("accepts ses with every variable", () => {
    expect(parseEmailConfig(sesVars)).toEqual({
      mode: "ses",
      accessKeyId: "AKIATEST",
      secretAccessKey: "secret",
      region: "af-south-1",
      from: "Registry <registry@mail.test>",
      replyTo: "reply@example.com",
    });
  });

  it.each([
    "AWS_SES_ACCESS_KEY_ID",
    "AWS_SES_SECRET_ACCESS_KEY",
    "AWS_SES_REGION",
    "EMAIL_FROM",
    "EMAIL_REPLY_TO",
  ])("refuses ses without %s", (name) => {
    expect(() => parseEmailConfig({ ...sesVars, [name]: undefined })).toThrow();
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

  const sesConfig = {
    mode: "ses",
    accessKeyId: "AKIATEST",
    secretAccessKey: "secret",
    region: "af-south-1",
    from: "Registry <registry@mail.test>",
    replyTo: "reply@example.com",
  } as const;

  it("posts a signed SES request and leaves the outbox empty", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ MessageId: "1" }));
    expect(await sendEmail({ db, config: sesConfig, message, nowMs: NOW, fetcher })).toBe(true);

    expect(fetcher).toHaveBeenCalledTimes(1);
    const request = fetcher.mock.calls[0]?.[0];
    if (!(request instanceof Request)) throw new Error("expected a Request");
    expect(request.url).toBe("https://email.af-south-1.amazonaws.com/v2/email/outbound-emails");
    expect(request.method).toBe("POST");
    expect(request.headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 /);
    expect(request.headers.get("x-amz-date")).toBeTruthy();
    expect(await request.json()).toEqual({
      FromEmailAddress: "Registry <registry@mail.test>",
      Destination: { ToAddresses: ["ann@example.com"] },
      ReplyToAddresses: ["reply@example.com"],
      Content: {
        Simple: {
          Subject: { Data: "Hello", Charset: "UTF-8" },
          Body: {
            Text: { Data: "Plain", Charset: "UTF-8" },
            Html: { Data: "<p>Plain</p>", Charset: "UTF-8" },
          },
        },
      },
    });
    expect(await db.select().from(schema.emailOutbox)).toHaveLength(0);
  });

  it("throws with the status and body when SES answers with an error", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () => new Response('{"message":"bad"}', { status: 400 }),
    );
    await expect(
      sendEmail({ db, config: sesConfig, message, nowMs: NOW, fetcher }),
    ).rejects.toThrow('SES answered 400: {"message":"bad"}');
  });
});
