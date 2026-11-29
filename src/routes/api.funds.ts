import { createFileRoute } from "@tanstack/react-router";
import { waitUntil } from "cloudflare:workers";
import { getDb } from "@/db";
import { readJson } from "@/server/admin/http";
import {
  FundBodySchema,
  GUEST_COOKIE,
  chooseFund,
  chooseFundForNewGuest,
  findGuest,
  getCashNote,
  guestCookie,
  type FundResult,
} from "@/server/claims";
import { getServerConfig } from "@/server/config";
import { sendConfirmation } from "@/server/confirmation";
import { readCookie } from "@/server/session";

const NO_STORE = { "Cache-Control": "no-store" };

const STATUS: Record<FundResult, number> = { created: 201, already: 200, "not-found": 404 };

function blankToUndefined(value: unknown): unknown {
  return typeof value === "string" && value.trim() === "" ? undefined : value;
}

function dropBlanks(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw;
  return Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, blankToUndefined(value)]),
  );
}

export const Route = createFileRoute("/api/funds")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = FundBodySchema.safeParse(dropBlanks(await readJson(request)));
        if (!body.success) {
          const fields = new Set(body.error.issues.map((issue) => issue.path[0]));
          const errors = fields.has("email")
            ? { email: "Enter a valid email" }
            : fields.has("message")
              ? { message: "Keep your message under 280 characters" }
              : { form: "Invalid request" };
          return Response.json({ errors }, { status: 400, headers: NO_STORE });
        }
        const db = getDb();
        const nowMs = Date.now();
        const { itemId, name, email, message, confirm } = body.data;
        const existing = await findGuest({
          db,
          token: readCookie(request.headers.get("cookie"), GUEST_COOKIE),
        });
        if (!existing && !name) {
          return Response.json(
            { errors: { name: "Enter your name" } },
            { status: 400, headers: NO_STORE },
          );
        }
        const { result, token } = existing
          ? {
              result: await chooseFund({ db, itemId, guestId: existing.id, email, message, nowMs }),
              token: undefined,
            }
          : await chooseFundForNewGuest({ db, name: name ?? "", itemId, email, message, nowMs });
        if (result === "created" && confirm && email) {
          const guestId = existing?.id ?? (await findGuest({ db, token }))?.id;
          const config = getServerConfig();
          if (guestId !== undefined) {
            waitUntil(
              sendConfirmation({
                db,
                config: config.email,
                origin: config.guestOrigin,
                guestId,
                itemId,
                email,
                nowMs,
              }),
            );
          }
        }
        const headers = new Headers(NO_STORE);
        if (token) {
          headers.set(
            "Set-Cookie",
            guestCookie({ token, secure: new URL(request.url).protocol === "https:" }),
          );
        }
        const status = STATUS[result];
        if (result === "not-found") {
          return Response.json({ result }, { status, headers });
        }
        return Response.json({ result, cashNote: await getCashNote({ db }) }, { status, headers });
      },
    },
  },
});
