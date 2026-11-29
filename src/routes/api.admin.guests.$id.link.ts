import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { forbidden, getAdminEmail, json, notFound, parseId } from "@/server/admin/http";
import { getServerConfig } from "@/server/config";
import { issueGuestLink } from "@/server/admin/guests";

export const Route = createFileRoute("/api/admin/guests/$id/link")({
  server: {
    handlers: {
      POST: async ({ context, params }) => {
        const actorEmail = getAdminEmail(context);
        if (!actorEmail) return forbidden();
        const id = parseId(params.id);
        if (id === undefined) return notFound();
        const result = await issueGuestLink(
          { db: getDb(), actorEmail, nowMs: Date.now() },
          { id, origin: getServerConfig().guestOrigin },
        );
        return result.kind === "not-found" ? notFound() : json({ url: result.url });
      },
    },
  },
});
