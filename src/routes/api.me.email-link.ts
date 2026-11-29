import { createFileRoute } from "@tanstack/react-router";
import { waitUntil } from "cloudflare:workers";
import { getDb } from "@/db";
import { readJson } from "@/server/admin/http";
import { ClientKeySchema } from "@/server/brands";
import { getServerConfig } from "@/server/config";
import { EmailLinkBodySchema, requestEmailLink } from "@/server/email-link";
import { emailEnabled } from "@/server/email";
import { verifierForRequest } from "@/server/turnstile";

const NO_STORE = { "Cache-Control": "no-store" };

export const Route = createFileRoute("/api/me/email-link")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const config = getServerConfig();
        if (!emailEnabled(config.email)) {
          return Response.json(
            { errors: { form: "Email is not available" } },
            { status: 404, headers: NO_STORE },
          );
        }
        const body = EmailLinkBodySchema.safeParse(await readJson(request));
        if (!body.success) {
          return Response.json(
            { errors: { email: "Enter a valid email" } },
            { status: 400, headers: NO_STORE },
          );
        }
        const clientKey = ClientKeySchema.parse(request.headers.get("cf-connecting-ip") || "local");
        const verify = verifierForRequest(request, config.turnstileSecretKey);
        if (!(await verify({ token: body.data.turnstileToken, clientKey }))) {
          return Response.json(
            { errors: { form: "We couldn't check you're human. Please try again." } },
            { status: 403, headers: NO_STORE },
          );
        }
        const result = await requestEmailLink({
          db: getDb(),
          config: config.email,
          origin: config.guestOrigin,
          email: body.data.email,
          clientKey,
          nowMs: Date.now(),
          defer: waitUntil,
        });
        if (result === "limited") {
          return Response.json(
            { errors: { form: "Too many requests. Please try again later." } },
            { status: 429, headers: NO_STORE },
          );
        }
        return Response.json({ ok: true }, { status: 202, headers: NO_STORE });
      },
    },
  },
});
