import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { forbidden, getAdminEmail } from "@/server/admin/http";
import { readPhoto } from "@/server/admin/photos";

export const Route = createFileRoute("/api/admin/img/$key")({
  server: {
    handlers: {
      GET: ({ context, params }) =>
        getAdminEmail(context) ? readPhoto(env.IMAGES, params.key) : forbidden(),
    },
  },
});
