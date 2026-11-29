import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getDb } from "@/db";
import { forbidden, getAdminEmail, invalid, json, notFound, parseId } from "@/server/admin/http";
import { removeItemPhoto, setItemPhoto } from "@/server/admin/photos";
import { MAX_PHOTO_BYTES } from "@/lib/photo";

const TOO_BIG = { photo: "Use a photo of 2 MB or less" };

export const Route = createFileRoute("/api/admin/items/$id/photo")({
  server: {
    handlers: {
      POST: async ({ context, params, request }) => {
        const actorEmail = getAdminEmail(context);
        if (!actorEmail) return forbidden();
        const id = parseId(params.id);
        if (id === undefined) return notFound();
        const declared = Number(request.headers.get("Content-Length"));
        if (declared > MAX_PHOTO_BYTES) return invalid(TOO_BIG);
        const result = await setItemPhoto(
          { db: getDb(), actorEmail, nowMs: Date.now(), bucket: env.IMAGES },
          {
            id,
            contentType: request.headers.get("Content-Type"),
            bytes: await request.arrayBuffer(),
          },
        );
        if (result.kind === "not-found") return notFound();
        if (result.kind === "invalid") return invalid(result.errors);
        return json({ item: result.item });
      },
      DELETE: async ({ context, params }) => {
        const actorEmail = getAdminEmail(context);
        if (!actorEmail) return forbidden();
        const id = parseId(params.id);
        if (id === undefined) return notFound();
        const result = await removeItemPhoto(
          { db: getDb(), actorEmail, nowMs: Date.now(), bucket: env.IMAGES },
          { id },
        );
        return result.kind === "updated" ? json({ item: result.item }) : notFound();
      },
    },
  },
});
