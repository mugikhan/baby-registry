import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/db";
import { readJson } from "@/server/admin/http";
import { ClientKeySchema } from "@/server/brands";
import { GUEST_COOKIE, findGuest, guestCookie } from "@/server/claims";
import { getServerConfig } from "@/server/config";
import { readCookie } from "@/server/session";
import {
  SuggestionBodySchema,
  createSuggestion,
  createSuggestionForNewGuest,
  type SuggestResult,
} from "@/server/suggestions";
import { suggestionsGuard } from "@/server/suggestions-flag";
import { verifierForRequest } from "@/server/turnstile";

const NO_STORE = { "Cache-Control": "no-store" };

const STATUS: Record<SuggestResult, number> = {
  created: 201,
  duplicate: 409,
  "guest-limit": 429,
  "ip-limit": 429,
  "bad-category": 400,
};

const MESSAGE: Partial<Record<SuggestResult, string>> = {
  "guest-limit": "You have 5 suggestions waiting. Please wait until the organisers look at them.",
  "ip-limit": "Too many suggestions from this connection today. Please try again tomorrow.",
  "bad-category": "Choose a category from the list",
};

const FIELD_MESSAGE: Record<string, string> = {
  title: "Use 3 to 80 characters",
  link: "Enter a link that starts with https://",
  note: "Use 280 characters or fewer",
  name: "Enter your name",
};

function refuse(errors: Record<string, string>, status: number) {
  return Response.json({ errors }, { status, headers: NO_STORE });
}

export const Route = createFileRoute("/api/suggestions")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const disabled = suggestionsGuard();
        if (disabled) return disabled;
        const body = SuggestionBodySchema.safeParse(await readJson(request));
        if (!body.success) {
          const errors: Record<string, string> = {};
          for (const issue of body.error.issues) {
            const field = String(issue.path[0] ?? "form");
            errors[field] = FIELD_MESSAGE[field] ?? "Check the form and try again";
          }
          return refuse(errors, 400);
        }
        const { turnstileToken, name, ...input } = body.data;
        const clientKey = ClientKeySchema.parse(request.headers.get("cf-connecting-ip") || "local");
        const verify = verifierForRequest(request, getServerConfig().turnstileSecretKey);
        if (!(await verify({ token: turnstileToken, clientKey }))) {
          return refuse({ form: "We couldn't check you're human. Please try again." }, 403);
        }

        const db = getDb();
        const nowMs = Date.now();
        const existing = await findGuest({
          db,
          token: readCookie(request.headers.get("cookie"), GUEST_COOKIE),
        });
        if (!existing && !name) return refuse({ name: "Enter your name" }, 400);

        const outcome = existing
          ? {
              ...(await createSuggestion({ db, guestId: existing.id, input, clientKey, nowMs })),
              token: undefined,
            }
          : await createSuggestionForNewGuest({ db, name: name ?? "", input, clientKey, nowMs });

        const headers = new Headers(NO_STORE);
        if (outcome.token) {
          const secure = new URL(request.url).protocol === "https:";
          headers.set("Set-Cookie", guestCookie({ token: outcome.token, secure }));
        }
        const message = MESSAGE[outcome.result];
        return Response.json(
          {
            result: outcome.result,
            matches: outcome.matches,
            ...(message ? { errors: { form: message } } : {}),
          },
          { status: STATUS[outcome.result], headers },
        );
      },
    },
  },
});
