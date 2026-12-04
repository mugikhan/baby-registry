import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getDb } from "@/db";
import { SettingsUpdateSchema, settingsFieldErrors } from "@/lib/admin-settings";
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
        if (!body.success) return invalid(settingsFieldErrors(body.error));
        const result = await updateSettings(
          { db: getDb(), actorEmail, nowMs: Date.now(), bucket: env.IMAGES },
          body.data,
        );
        return result.kind === "invalid"
          ? invalid(result.errors)
          : json({ settings: result.settings });
      },
    },
  },
});
