import { createFileRoute } from "@tanstack/react-router";
import { getServerConfig } from "@/server/config";
import { suggestionsGuard } from "@/server/suggestions-flag";

export const Route = createFileRoute("/api/suggestions/config")({
  server: {
    handlers: {
      GET: () =>
        suggestionsGuard() ??
        Response.json(
          { turnstileSiteKey: getServerConfig().turnstileSiteKey },
          { headers: { "Cache-Control": "no-store" } },
        ),
    },
  },
});
