import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { toFieldErrors } from "@/lib/admin-items";
import { AnonymiseRequestSchema, DELETE_AFTER_LABEL } from "@/lib/guest-deletion";
import { anonymiseGuests } from "@/server/admin/anonymise";
import { forbidden, getAdminEmail, invalid, json, readJson } from "@/server/admin/http";

export const Route = createFileRoute("/api/admin/guests/anonymise")({
  server: {
    handlers: {
      POST: async ({ context, request }) => {
        const actorEmail = getAdminEmail(context);
        if (!actorEmail) return forbidden();
        const body = AnonymiseRequestSchema.safeParse(await readJson(request));
        if (!body.success) return invalid(toFieldErrors(body.error));
        const result = await anonymiseGuests({ db: getDb(), actorEmail, nowMs: Date.now() });
        if (result.kind === "too-early") {
          return json(
            { errors: { form: `Guest details can be deleted from ${DELETE_AFTER_LABEL}` } },
            409,
          );
        }
        return json({ counts: result.counts });
      },
    },
  },
});
