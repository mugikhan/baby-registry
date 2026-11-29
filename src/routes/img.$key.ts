import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { readPhoto } from "@/server/admin/photos";

export const Route = createFileRoute("/img/$key")({
  server: {
    handlers: {
      GET: ({ params }) => readPhoto(env.IMAGES, params.key),
    },
  },
});
