import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import {
  GUEST_COOKIE,
  RenameBodySchema,
  findGuest,
  getGuestSummary,
  renameGuest,
} from "@/server/claims";
import { readJson } from "@/server/admin/http";
import { getServerConfig } from "@/server/config";
import { emailEnabled } from "@/server/email";
import { readCookie } from "@/server/session";

const NO_STORE = { "Cache-Control": "no-store" };

const withEmailStatus = <T extends object>(summary: T) => ({
  ...summary,
  emailEnabled: emailEnabled(getServerConfig().email),
});

export const Route = createFileRoute("/api/me")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const db = getDb();
        const guest = await findGuest({
          db,
          token: readCookie(request.headers.get("cookie"), GUEST_COOKIE),
        });
        return Response.json(withEmailStatus(await getGuestSummary({ db, guest })), {
          headers: NO_STORE,
        });
      },
      PATCH: async ({ request }) => {
        const body = RenameBodySchema.safeParse(await readJson(request));
        if (!body.success) {
          return Response.json(
            { errors: { name: "Enter your name" } },
            { status: 400, headers: NO_STORE },
          );
        }
        const db = getDb();
        const guest = await findGuest({
          db,
          token: readCookie(request.headers.get("cookie"), GUEST_COOKIE),
        });
        if (!guest) {
          return Response.json(
            { errors: { form: "Not found" } },
            { status: 404, headers: NO_STORE },
          );
        }
        const renamed = await renameGuest({ db, guestId: guest.id, name: body.data.name });
        return Response.json(withEmailStatus(await getGuestSummary({ db, guest: renamed })), {
          headers: NO_STORE,
        });
      },
    },
  },
});
