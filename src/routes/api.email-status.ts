import { createFileRoute } from "@tanstack/react-router";
import { emailEnabled } from "@/server/email";
import { getServerConfig } from "@/server/config";

export const Route = createFileRoute("/api/email-status")({
  server: {
    handlers: {
      GET: () =>
        Response.json(
          { enabled: emailEnabled(getServerConfig().email) },
          { headers: { "Cache-Control": "no-store" } },
        ),
    },
  },
});
