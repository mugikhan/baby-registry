import { z } from "zod";

const EmailConfigSchema = z
  .discriminatedUnion("EMAIL_MODE", [
    z.object({ EMAIL_MODE: z.literal("off") }),
    z.object({ EMAIL_MODE: z.literal("outbox") }),
    z.object({
      EMAIL_MODE: z.literal("resend"),
      RESEND_API_KEY: z.string().min(1),
      EMAIL_FROM: z.string().min(1),
    }),
  ])
  .transform((vars) =>
    vars.EMAIL_MODE === "resend"
      ? ({ mode: "resend", apiKey: vars.RESEND_API_KEY, from: vars.EMAIL_FROM } as const)
      : ({ mode: vars.EMAIL_MODE } as const),
  );

export type EmailConfig = z.infer<typeof EmailConfigSchema>;

/** Reads the email bindings. A missing EMAIL_MODE means off. */
export function parseEmailConfig(vars: {
  EMAIL_MODE?: unknown;
  RESEND_API_KEY?: unknown;
  EMAIL_FROM?: unknown;
}): EmailConfig {
  return EmailConfigSchema.parse({ ...vars, EMAIL_MODE: vars.EMAIL_MODE ?? "off" });
}
