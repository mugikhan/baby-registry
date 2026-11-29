import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { GUEST_COOKIE, findGuest } from "@/server/claims";
import { issueSelfLink } from "@/server/magic-links";
import { readCookie } from "@/server/session";

const NO_STORE = { "Cache-Control": "no-store" };

export const Route = createFileRoute("/api/me/link")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const db = getDb();
        const guest = await findGuest({
          db,
          token: readCookie(request.headers.get("cookie"), GUEST_COOKIE),
        });
        if (!guest) {
          return Response.json(
            { errors: { form: "Not found" } },
            { status: 404, headers: NO_STORE },
          );
        }
        const token = await issueSelfLink({ db, guestId: guest.id, nowMs: Date.now() });
        const url = new URL(`/m/${token}`, request.url).toString();
        return Response.json({ url }, { headers: NO_STORE });
      },
    },
  },
});
