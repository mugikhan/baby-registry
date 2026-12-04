import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getDb } from "@/db";
import { MAX_PHOTO_BYTES } from "@/lib/photo";
import { forbidden, getAdminEmail, invalid, json } from "@/server/admin/http";
import { removeStampPhoto, setStampPhoto } from "@/server/admin/settings";

const TOO_BIG = { photo: "Use a photo of 2 MB or less" };

export const Route = createFileRoute("/api/admin/settings/stamp")({
  server: {
    handlers: {
      POST: async ({ context, request }) => {
        const actorEmail = getAdminEmail(context);
        if (!actorEmail) return forbidden();
        const declared = Number(request.headers.get("Content-Length"));
        if (declared > MAX_PHOTO_BYTES) return invalid(TOO_BIG);
        const result = await setStampPhoto(
          { db: getDb(), actorEmail, nowMs: Date.now(), bucket: env.IMAGES },
          {
            contentType: request.headers.get("Content-Type"),
            bytes: await request.arrayBuffer(),
          },
        );
        return result.kind === "invalid"
          ? invalid(result.errors)
          : json({ settings: result.settings });
      },
      DELETE: async ({ context }) => {
        const actorEmail = getAdminEmail(context);
        if (!actorEmail) return forbidden();
        const result = await removeStampPhoto({
          db: getDb(),
          actorEmail,
          nowMs: Date.now(),
          bucket: env.IMAGES,
        });
        return result.kind === "invalid"
          ? invalid(result.errors)
          : json({ settings: result.settings });
      },
    },
  },
});
