import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { ClientKeySchema } from "@/server/brands";
import { getServerConfig } from "@/server/config";
import { guestCookie } from "@/server/claims";
import { linkProblemResponse } from "@/server/magic-link-page";
import { redeemMagicLink } from "@/server/magic-links";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, issueSession } from "@/server/session";
import { eq } from "drizzle-orm";
import { settings } from "@/db/schema";
import appCss from "../styles.css?url";

export const Route = createFileRoute("/m/$token")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const db = getDb();
        const nowMs = Date.now();
        const result = await redeemMagicLink({
          db,
          token: params.token,
          clientKey: ClientKeySchema.parse(request.headers.get("cf-connecting-ip") || "local"),
          nowMs,
        });
        if (result.kind !== "ok")
          return linkProblemResponse({ problem: result.kind, cssHref: appCss });

        const config = getServerConfig();
        const row = await db.query.settings.findFirst({ where: eq(settings.id, 1) });
        const session = await issueSession({
          secret: config.sessionSecret,
          pinVersion: row?.pinVersion ?? 1,
          nowMs,
        });
        const secure = new URL(request.url).protocol === "https:";
        const headers = new Headers({
          Location: new URL("/your-gifts", request.url).toString(),
          "Cache-Control": "no-store",
        });
        headers.append("Set-Cookie", guestCookie({ token: result.deviceToken, secure }));
        headers.append(
          "Set-Cookie",
          `${SESSION_COOKIE}=${session}; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`,
        );
        return new Response(null, { status: 302, headers });
      },
    },
  },
});
