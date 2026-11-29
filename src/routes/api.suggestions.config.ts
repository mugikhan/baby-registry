import { createFileRoute } from "@tanstack/react-router";
import { getServerConfig } from "@/server/config";

export const Route = createFileRoute("/api/suggestions/config")({
  server: {
    handlers: {
      GET: () =>
        Response.json(
          { turnstileSiteKey: getServerConfig().turnstileSiteKey },
          { headers: { "Cache-Control": "no-store" } },
        ),
    },
  },
});
