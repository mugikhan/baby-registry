import type { DrizzleD1Database } from "drizzle-orm/d1";
import { z } from "zod";
import * as schema from "@/db/schema";
import type { EmailConfig } from "./email-config";

type Db = DrizzleD1Database<typeof schema>;

const RESEND_URL = "https://api.resend.com/emails";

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
    case "resend": {
      const response = await fetcher(RESEND_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: config.from,
          to: message.to,
          subject: message.subject,
          text: message.text,
          html: message.html,
        }),
      });
      if (!response.ok) throw new Error(`Resend answered ${response.status}`);
      return true;
    }
    default: {
      const _exhaustive: never = config;
      return _exhaustive;
    }
  }
}
