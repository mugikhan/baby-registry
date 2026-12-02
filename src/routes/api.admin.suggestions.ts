import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { SuggestionQuerySchema } from "@/lib/admin-suggestions";
import { forbidden, getAdminEmail, json } from "@/server/admin/http";
import { listSuggestions } from "@/server/admin/suggestions";
import { suggestionsGuard } from "@/server/suggestions-flag";

export const Route = createFileRoute("/api/admin/suggestions")({
  server: {
    handlers: {
      GET: async ({ context, request }) => {
        if (!getAdminEmail(context)) return forbidden();
        const disabled = suggestionsGuard();
        if (disabled) return disabled;
        const status = SuggestionQuerySchema.parse(
          new URL(request.url).searchParams.get("status") ?? "pending",
        );
        return json({ suggestions: await listSuggestions({ db: getDb(), status }) });
      },
    },
  },
});
