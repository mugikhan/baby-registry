import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { toFieldErrors } from "@/lib/admin-items";
import { PinChangeSchema } from "@/lib/admin-settings";
import { forbidden, getAdminEmail, invalid, json, readJson } from "@/server/admin/http";
import { changePin } from "@/server/admin/settings";
import { getServerConfig } from "@/server/config";

export const Route = createFileRoute("/api/admin/settings/pin")({
  server: {
    handlers: {
      POST: async ({ context, request }) => {
        const actorEmail = getAdminEmail(context);
        if (!actorEmail) return forbidden();
        const body = PinChangeSchema.safeParse(await readJson(request));
        if (!body.success) return invalid(toFieldErrors(body.error));
        await changePin(
          { db: getDb(), actorEmail, nowMs: Date.now() },
          { pin: body.data.pin, secret: getServerConfig().sessionSecret },
        );
        return json({ changed: true });
      },
    },
  },
});
