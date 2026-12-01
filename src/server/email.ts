import { AwsClient } from "aws4fetch";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { z } from "zod";
import * as schema from "@/db/schema";
import type { EmailConfig } from "./email-config";

type Db = DrizzleD1Database<typeof schema>;

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export const EmailStatusSchema = z.object({ enabled: z.boolean() });

export function emailEnabled(config: EmailConfig): boolean {
  return config.mode !== "off";
}

/** Sends through the configured transport. Returns false when email is off. */
export async function sendEmail({
  db,
  config,
  message,
  nowMs,
  fetcher = (input, init) => fetch(input, init),
}: {
  db: Db;
  config: EmailConfig;
  message: EmailMessage;
  nowMs: number;
  fetcher?: typeof fetch;
}): Promise<boolean> {
  switch (config.mode) {
    case "off":
      return false;
    case "outbox":
      await db.insert(schema.emailOutbox).values({
        toAddress: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
        createdAt: nowMs,
      });
      return true;
    case "ses": {
      const client = new AwsClient({
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
        region: config.region,
        service: "ses",
      });
      const utf8 = (data: string) => ({ Data: data, Charset: "UTF-8" });
      const request = await client.sign(
        `https://email.${config.region}.amazonaws.com/v2/email/outbound-emails`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            FromEmailAddress: config.from,
            Destination: { ToAddresses: [message.to] },
            ReplyToAddresses: [config.replyTo],
            Content: {
              Simple: {
                Subject: utf8(message.subject),
                Body: { Text: utf8(message.text), Html: utf8(message.html) },
              },
            },
          }),
        },
      );
      const response = await fetcher(request);
      if (!response.ok) {
        throw new Error(`SES answered ${response.status}: ${await response.text()}`);
      }
      return true;
    }
    default: {
      const _exhaustive: never = config;
      return _exhaustive;
    }
  }
}
