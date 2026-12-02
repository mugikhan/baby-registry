import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { ClientKeySchema } from "@/server/brands";
import { CheckQuerySchema, checkDuplicate, checkRateLimited } from "@/server/suggestions";
import { suggestionsGuard } from "@/server/suggestions-flag";

const NO_STORE = { "Cache-Control": "no-store" };

export const Route = createFileRoute("/api/suggestions/check")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const disabled = suggestionsGuard();
        if (disabled) return disabled;
        const db = getDb();
        const clientKey = ClientKeySchema.parse(request.headers.get("cf-connecting-ip") || "local");
        if (await checkRateLimited({ db, clientKey, now: Date.now() })) {
          return Response.json(
            { errors: { form: "Too many checks. Please wait a few minutes." } },
            { status: 429, headers: NO_STORE },
          );
        }
        const params = new URL(request.url).searchParams;
        const query = CheckQuerySchema.parse({
          title: params.get("title") ?? "",
          link: params.get("link") ?? "",
        });
        const { matches } = await checkDuplicate({
          db,
          title: query.title,
          link: query.link || undefined,
        });
        return Response.json({ matches }, { headers: NO_STORE });
      },
    },
  },
});
