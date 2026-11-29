import { createFileRoute } from "@tanstack/react-router";
import { forbidden, getAdminEmail, json } from "@/server/admin/http";
import { getInviteText } from "@/server/admin/invite";

export const Route = createFileRoute("/api/admin/invite")({
  server: {
    handlers: {
      GET: async ({ context }) => {
        if (!getAdminEmail(context)) return forbidden();
        return json({ text: await getInviteText() });
      },
    },
  },
});
