import { env } from "cloudflare:workers";
import { z } from "zod";
import { PinSchema, SessionSecretSchema } from "./brands";
import { parseEmailConfig } from "./email-config";

export const SuggestionsFlagSchema = z.enum(["true", "false"]).default("false");

const ConfigSchema = z
  .object({
    FAMILY_PIN: PinSchema,
    SESSION_SECRET: SessionSecretSchema,
    TURNSTILE_SECRET_KEY: z.string().min(1),
    TURNSTILE_SITE_KEY: z.string().min(1),
    SUGGESTIONS_ENABLED: SuggestionsFlagSchema,
    GUEST_ORIGIN: z.url().refine((url) => !url.endsWith("/"), "GUEST_ORIGIN has a trailing slash"),
  })
  .transform((vars) => ({
    familyPin: vars.FAMILY_PIN,
    sessionSecret: vars.SESSION_SECRET,
    turnstileSecretKey: vars.TURNSTILE_SECRET_KEY,
    turnstileSiteKey: vars.TURNSTILE_SITE_KEY,
    guestOrigin: vars.GUEST_ORIGIN,
    suggestionsEnabled: vars.SUGGESTIONS_ENABLED === "true",
  }));

export type ServerConfig = z.infer<typeof ConfigSchema> & {
  email: ReturnType<typeof parseEmailConfig>;
};

let cached: ServerConfig | undefined;

export function getServerConfig(): ServerConfig {
  cached ??= { ...ConfigSchema.parse(env), email: parseEmailConfig(env) };
  return cached;
}
