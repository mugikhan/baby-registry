import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { GUEST_COOKIE, ItemIdParamSchema, cancelClaim, findGuest } from "@/server/claims";
import { readCookie } from "@/server/session";

const NO_STORE = { "Cache-Control": "no-store" };

function notFound() {
  return Response.json({ errors: { form: "Not found" } }, { status: 404, headers: NO_STORE });
}

export const Route = createFileRoute("/api/claims/$itemId")({
  server: {
    handlers: {
      DELETE: async ({ params, request }) => {
        const itemId = ItemIdParamSchema.safeParse(params.itemId);
        if (!itemId.success) return notFound();
        const db = getDb();
        const guest = await findGuest({
          db,
          token: readCookie(request.headers.get("cookie"), GUEST_COOKIE),
        });
        if (!guest) return notFound();
        const removed = await cancelClaim({ db, itemId: itemId.data, guestId: guest.id });
        if (!removed) return notFound();
        return new Response(null, { status: 204, headers: NO_STORE });
      },
    },
  },
});
