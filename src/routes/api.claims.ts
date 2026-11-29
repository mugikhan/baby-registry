import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { readJson } from "@/server/admin/http";
import {
  ClaimBodySchema,
  GUEST_COOKIE,
  createGuest,
  findGuest,
  guestCookie,
  reserveGift,
  type ReserveResult,
} from "@/server/claims";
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
          return Response.json(
            { errors: { form: "Invalid request" } },
            { status: 400, headers: { "Cache-Control": "no-store" } },
          );
        }
        const db = getDb();
        const nowMs = Date.now();
        const existing = await findGuest({
          db,
          token: readCookie(request.headers.get("cookie"), GUEST_COOKIE),
        });
        if (existing) {
          const result = await reserveGift({
            db,
            itemId: body.data.itemId,
            guestId: existing.id,
            nowMs,
          });
          return respond({ result });
        }
        if (!body.data.name) {
          return Response.json(
            { errors: { name: "Enter your name" } },
            { status: 400, headers: { "Cache-Control": "no-store" } },
          );
        }
        const { guest, token } = await createGuest({ db, name: body.data.name, nowMs });
        const result = await reserveGift({
          db,
          itemId: body.data.itemId,
          guestId: guest.id,
          nowMs,
        });
        const secure = new URL(request.url).protocol === "https:";
        return respond({ result, setCookie: guestCookie({ token, secure }) });
      },
    },
  },
});
