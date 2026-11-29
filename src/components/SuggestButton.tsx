import { lazy, Suspense, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { GuestListCategory } from "@/lib/guest-list";

// The sheet and the Turnstile script load only after the guest taps the button.
const SuggestSheet = lazy(() =>
  import("./SuggestSheet").then((module) => ({ default: module.SuggestSheet })),
);

export function SuggestButton({
  categories,
  knownName,
  onSent,
  onSignedOut,
}: {
  categories: readonly GuestListCategory[];
  knownName: string | null;
  onSent: () => void;
  onSignedOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const sent = useRef(false);

  const close = () => {
    setOpen(false);
    if (sent.current) onSent();
    sent.current = false;
  };

  return (
    <>
      <Button
        type="button"
        onClick={() => setOpen(true)}
        className="h-12 w-full rounded-xl border-2 border-ocean bg-transparent text-[18px] font-bold text-ocean hover:bg-sand-deep min-[720px]:w-auto min-[720px]:px-6"
      >
        Suggest a gift
      </Button>
      {open ? (
        <Suspense fallback={null}>
          <SuggestSheet
            categories={categories}
            knownName={knownName}
            onSent={() => {
              sent.current = true;
            }}
            onSignedOut={onSignedOut}
            onClose={close}
          />
        </Suspense>
      ) : null}
    </>
  );
}
