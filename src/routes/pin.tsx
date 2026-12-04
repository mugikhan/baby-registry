import { useEffect, useRef } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { CircleAlert } from "lucide-react";
import { z } from "zod";
import { getCookie, getRequestProtocol, setCookie } from "@tanstack/react-start/server";
import { PinField } from "@/components/PinField";
import { StorkDelivery } from "@/components/StorkDelivery";
import { PinErrorSchema, type PinError } from "@/lib/pin-error";
import { getServerConfig } from "@/server/config";
import { handlePinSubmit } from "@/server/pin-submit";

const STORK_COOKIE = "stork_delivered";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

const loadPinPage = createServerFn({ method: "GET" }).handler(() => {
  const deliver = getCookie(STORK_COOKIE) === undefined;
  if (deliver) {
    setCookie(STORK_COOKIE, "1", {
      path: "/",
      maxAge: ONE_YEAR_SECONDS,
      httpOnly: true,
      sameSite: "lax",
      secure: getRequestProtocol() === "https",
    });
  }
  return { siteKey: getServerConfig().turnstileSiteKey, deliver };
});

const messages = {
  wrong: "That PIN didn't work. Check the invite message and try again.",
  locked: "Too many tries. Please wait 15 minutes and try again.",
  paused: "The registry is resting for a little while. Please try again in an hour.",
  turnstile: "We couldn't check you're human. Please try again.",
} satisfies Record<PinError, string>;

const SearchSchema = z.object({
  error: PinErrorSchema.optional().catch(undefined),
  next: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/pin")({
  validateSearch: SearchSchema,
  loader: () => loadPinPage(),
  head: () => ({
    meta: [{ title: "Family PIN · Baby Khan" }],
    scripts: [
      {
        src: "https://challenges.cloudflare.com/turnstile/v0/api.js",
        async: true,
        defer: true,
      },
    ],
  }),
  server: { handlers: { POST: ({ request }) => handlePinSubmit(request) } },
  component: PinPage,
});

function PinPage() {
  const { siteKey, deliver } = Route.useLoaderData();
  const { error, next } = Route.useSearch();
  const closed = error === "locked" || error === "paused";
  const router = useRouter();
  const continueRef = useRef<HTMLButtonElement>(null);

  // Warm the list page's code while the guest types, without running its loader.
  useEffect(() => {
    void router.loadRouteChunk(router.routesById["/"]);
  }, [router]);

  return (
    <>
      <main className="mx-auto max-w-[26rem] px-5 pt-4 pb-12">
        <StorkDelivery deliver={deliver} />
        <h1 className="mt-2 text-[34px] leading-[1.05] font-extrabold tracking-[-0.01em] text-ink">
          Enter the family PIN
        </h1>
        <p className="mt-3 text-[18px] text-ink">
          You'll find the 4-digit PIN in the invite message we sent you.
        </p>

        {error && (
          <div
            id="pin-error"
            role="alert"
            className="mt-6 flex gap-3 rounded-[10px] bg-sand p-4 text-[18px] text-ink"
          >
            <CircleAlert aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-ocean" />
            <p>{messages[error]}</p>
          </div>
        )}

        {!closed && (
          <form method="post" action="/pin" className="mt-6 grid gap-4">
            {next && <input type="hidden" name="next" value={next} />}
            <div className="grid gap-2">
              <label htmlFor="pin" className="text-[16px] font-semibold text-ink">
                Family PIN
              </label>
              <PinField
                id="pin"
                name="pin"
                required
                autoFocus={!!error}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "pin-error" : undefined}
                onComplete={() => continueRef.current?.focus()}
              />
            </div>
            <div
              className="cf-turnstile"
              data-sitekey={siteKey}
              data-appearance="interaction-only"
              suppressHydrationWarning
              dangerouslySetInnerHTML={{ __html: "" }}
            />
            <noscript>
              <p className="text-[16px] text-ocean-muted">
                The security check needs JavaScript. Please turn it on, then reload this page.
              </p>
            </noscript>
            <button
              ref={continueRef}
              type="submit"
              className="min-h-12 w-full rounded-xl bg-ocean px-5 text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed"
            >
              Continue
            </button>
          </form>
        )}
      </main>
    </>
  );
}
