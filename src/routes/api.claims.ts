import { createFileRoute } from "@tanstack/react-router";
import { waitUntil } from "cloudflare:workers";
import { getDb } from "@/db";
import { readJson } from "@/server/admin/http";
import {
  ClaimBodySchema,
  GUEST_COOKIE,
  findGuest,
  guestCookie,
  reserveForNewGuest,
  reserveGift,
  type ReserveResult,
} from "@/server/claims";
import { getServerConfig } from "@/server/config";
import { sendConfirmation } from "@/server/confirmation";
import { readCookie } from "@/server/session";

const STATUS: Record<ReserveResult, number> = {
  created: 201,
  already: 200,
  taken: 409,
  "not-found": 404,
};

function respond({ result, setCookie }: { result: ReserveResult; setCookie?: string }) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (setCookie) headers.set("Set-Cookie", setCookie);
  return Response.json({ result }, { status: STATUS[result], headers });
}

export const Route = createFileRoute("/api/claims")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = ClaimBodySchema.safeParse(await readJson(request));
        if (!body.success) {
          const emailBad = body.error.issues.some((issue) => issue.path[0] === "email");
          return Response.json(
            { errors: emailBad ? { email: "Enter a valid email" } : { form: "Invalid request" } },
            { status: 400, headers: { "Cache-Control": "no-store" } },
          );
        }
        const db = getDb();
        const nowMs = Date.now();
        const { itemId, email, confirm } = body.data;
        const config = getServerConfig();
        const confirmLater = (guestId: number | undefined) => {
          if (!confirm || !email || guestId === undefined) return;
          waitUntil(
            sendConfirmation({
              db,
              config: config.email,
              origin: config.guestOrigin,
              guestId,
              itemId,
              email,
              nowMs,
            }),
          );
        };
        const existing = await findGuest({
          db,
          token: readCookie(request.headers.get("cookie"), GUEST_COOKIE),
        });
        if (existing) {
          const result = await reserveGift({ db, itemId, guestId: existing.id, email, nowMs });
          if (result === "created") confirmLater(existing.id);
          return respond({ result });
        }
        if (!body.data.name) {
          return Response.json(
            { errors: { name: "Enter your name" } },
            { status: 400, headers: { "Cache-Control": "no-store" } },
          );
        }
        const { result, token } = await reserveForNewGuest({
          db,
          name: body.data.name,
          itemId,
          email,
          nowMs,
        });
        if (result === "created") confirmLater((await findGuest({ db, token }))?.id);
        const secure = new URL(request.url).protocol === "https:";
        return respond({
          result,
          setCookie: token ? guestCookie({ token, secure }) : undefined,
        });
      },
    },
  },
});
