import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { GUEST_COOKIE, findGuest, getGuestSummary } from "@/server/claims";
import { readCookie } from "@/server/session";

export const Route = createFileRoute("/api/me")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const db = getDb();
        const guest = await findGuest({
          db,
          token: readCookie(request.headers.get("cookie"), GUEST_COOKIE),
        });
        return Response.json(await getGuestSummary({ db, guest }), {
          headers: { "Cache-Control": "no-store" },
        });
      },
    },
  },
});
