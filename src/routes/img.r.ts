import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { readRemotePhoto } from "@/server/remote-photo";

export const Route = createFileRoute("/img/r")({
  server: {
    handlers: {
      GET: ({ request }) =>
        readRemotePhoto({ db: getDb(), src: new URL(request.url).searchParams.get("src") }),
    },
  },
});
