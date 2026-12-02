import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { forbidden, getAdminEmail, json, notFound, parseId } from "@/server/admin/http";
import { rejectSuggestion } from "@/server/admin/suggestions";
import { suggestionsGuard } from "@/server/suggestions-flag";

export const Route = createFileRoute("/api/admin/suggestions/$id/reject")({
  server: {
    handlers: {
      POST: async ({ context, params }) => {
        const actorEmail = getAdminEmail(context);
        if (!actorEmail) return forbidden();
        const disabled = suggestionsGuard();
        if (disabled) return disabled;
        const id = parseId(params.id);
        if (id === undefined) return notFound();
        const result = await rejectSuggestion(
          { db: getDb(), actorEmail, nowMs: Date.now() },
          { id },
        );
        switch (result.kind) {
          case "rejected":
            return json({ status: "rejected" });
          case "decided":
            return json({ errors: { form: "Someone already decided this suggestion" } }, 409);
          case "not-found":
            return notFound();
          default: {
            const _exhaustive: never = result;
            return _exhaustive;
          }
        }
      },
    },
  },
});
