import { z } from "zod";

const EmailConfigSchema = z
  .discriminatedUnion("EMAIL_MODE", [
    z.object({ EMAIL_MODE: z.literal("off") }),
    z.object({ EMAIL_MODE: z.literal("outbox") }),
    z.object({
      EMAIL_MODE: z.literal("ses"),
      AWS_SES_ACCESS_KEY_ID: z.string().min(1),
      AWS_SES_SECRET_ACCESS_KEY: z.string().min(1),
      AWS_SES_REGION: z.string().min(1),
      EMAIL_FROM: z.string().min(1),
      EMAIL_REPLY_TO: z.string().min(1),
    }),
  ])
  .transform((vars) =>
    vars.EMAIL_MODE === "ses"
      ? ({
          mode: "ses",
          accessKeyId: vars.AWS_SES_ACCESS_KEY_ID,
          secretAccessKey: vars.AWS_SES_SECRET_ACCESS_KEY,
          region: vars.AWS_SES_REGION,
          from: vars.EMAIL_FROM,
          replyTo: vars.EMAIL_REPLY_TO,
        } as const)
      : ({ mode: vars.EMAIL_MODE } as const),
  );

export type EmailConfig = z.infer<typeof EmailConfigSchema>;

/** Reads the email bindings. A missing EMAIL_MODE means off. */
export function parseEmailConfig(vars: {
  EMAIL_MODE?: unknown;
  AWS_SES_ACCESS_KEY_ID?: unknown;
  AWS_SES_SECRET_ACCESS_KEY?: unknown;
  AWS_SES_REGION?: unknown;
  EMAIL_FROM?: unknown;
  EMAIL_REPLY_TO?: unknown;
}): EmailConfig {
  return EmailConfigSchema.parse({ ...vars, EMAIL_MODE: vars.EMAIL_MODE ?? "off" });
}
