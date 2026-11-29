import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { forbidden, getAdminEmail, notFound, parseId } from "@/server/admin/http";
import { releaseCashGift } from "@/server/admin/guests";

export const Route = createFileRoute("/api/admin/cash-gifts/$id")({
  server: {
    handlers: {
      DELETE: async ({ context, params }) => {
        const actorEmail = getAdminEmail(context);
        if (!actorEmail) return forbidden();
        const id = parseId(params.id);
        if (id === undefined) return notFound();
        const result = await releaseCashGift(
          { db: getDb(), actorEmail, nowMs: Date.now() },
          { id },
        );
        return result.kind === "not-found" ? notFound() : new Response(null, { status: 204 });
      },
    },
  },
});
