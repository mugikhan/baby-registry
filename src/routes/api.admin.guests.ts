import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { GuestQuerySchema } from "@/lib/admin-guests";
import { forbidden, getAdminEmail, json } from "@/server/admin/http";
import { listGuests } from "@/server/admin/guests";

export const Route = createFileRoute("/api/admin/guests")({
  server: {
    handlers: {
      GET: async ({ context, request }) => {
        if (!getAdminEmail(context)) return forbidden();
        const query = GuestQuerySchema.catch("").parse(
          new URL(request.url).searchParams.get("q") ?? "",
        );
        return json({ guests: await listGuests({ db: getDb(), query }) });
      },
    },
  },
});
