import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { SettingsUpdateSchema } from "@/lib/admin-settings";
import { toFieldErrors } from "@/lib/admin-items";
import { forbidden, getAdminEmail, invalid, json, readJson } from "@/server/admin/http";
import { getSettings, updateSettings } from "@/server/admin/settings";

export const Route = createFileRoute("/api/admin/settings")({
  server: {
    handlers: {
      GET: async ({ context }) => {
        if (!getAdminEmail(context)) return forbidden();
        return json({ settings: await getSettings({ db: getDb() }) });
      },
      PATCH: async ({ context, request }) => {
        const actorEmail = getAdminEmail(context);
        if (!actorEmail) return forbidden();
        const body = SettingsUpdateSchema.safeParse(await readJson(request));
        if (!body.success) return invalid(toFieldErrors(body.error));
        const result = await updateSettings(
          { db: getDb(), actorEmail, nowMs: Date.now() },
          body.data,
        );
        return json({ settings: result });
      },
    },
  },
});
