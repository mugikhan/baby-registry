import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { forbidden, getAdminEmail } from "@/server/admin/http";
import { readRemotePhoto } from "@/server/remote-photo";

export const Route = createFileRoute("/api/admin/img/r")({
  server: {
    handlers: {
      GET: ({ context, request }) =>
        getAdminEmail(context)
          ? readRemotePhoto({ db: getDb(), src: new URL(request.url).searchParams.get("src") })
          : forbidden(),
    },
  },
});
