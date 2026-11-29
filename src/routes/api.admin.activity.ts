import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { ActivityQuerySchema } from "@/lib/admin-activity";
import { toFieldErrors } from "@/lib/admin-items";
import { forbidden, getAdminEmail, invalid, json } from "@/server/admin/http";
import { listActivity } from "@/server/admin/activity";

export const Route = createFileRoute("/api/admin/activity")({
  server: {
    handlers: {
      GET: async ({ context, request }) => {
        if (!getAdminEmail(context)) return forbidden();
        const params = new URL(request.url).searchParams;
        const query = ActivityQuerySchema.safeParse({
          entity: params.get("entity") || undefined,
          before: params.get("before") || undefined,
        });
        if (!query.success) return invalid(toFieldErrors(query.error));
        return json(await listActivity({ db: getDb() }, query.data));
      },
    },
  },
});
