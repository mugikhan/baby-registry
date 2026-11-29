import { lazy, Suspense, useState } from "react";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";

// The form and the Turnstile script load only after the guest taps the button.
const EmailLinkRequest = lazy(() =>
  import("./EmailLinkRequest").then((module) => ({ default: module.EmailLinkRequest })),
);

export function EmailLinkButton({ onSignedOut }: { onSignedOut: () => void }) {
  const [open, setOpen] = useState(false);

  return (
    <section aria-labelledby="email-link-heading" className="flex flex-col gap-3">
      <h2 id="email-link-heading" className="text-[24px] font-bold text-ink">
        Reserved on another phone?
      </h2>
      {open ? (
        <Suspense fallback={null}>
          <EmailLinkRequest onSignedOut={onSignedOut} />
        </Suspense>
      ) : (
        <Button
          type="button"
          onClick={() => setOpen(true)}
          className="h-12 w-full gap-2 rounded-xl border-2 border-ocean bg-transparent text-[18px] font-bold text-ocean hover:bg-sand-deep min-[720px]:w-auto min-[720px]:px-6"
        >
          <Mail aria-hidden="true" className="size-5 shrink-0" />
          Get your link by email
        </Button>
      )}
    </section>
  );
}
