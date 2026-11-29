import { useEffect, useRef } from "react";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { GuestListFund, GuestListGift } from "@/lib/guest-list";

type CancelItem = GuestListGift | GuestListFund;

export type CancelState =
  | { kind: "closed" }
  | { kind: "asking"; item: CancelItem; saving: boolean; error: string | null };

type CancelDialogProps = {
  state: CancelState;
  onConfirm: (item: CancelItem) => void;
  onClose: () => void;
};

export function CancelDialog({ state, onConfirm, onClose }: CancelDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = state.kind !== "closed";
  const fund = state.kind === "asking" && state.item.kind === "fund";

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="cancel-title"
      onClose={onClose}
      className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-[10px] border-0 bg-sand p-5 pb-8 text-ink shadow-[0_-1px_2px_rgb(15_76_110/0.25)] backdrop:bg-ink/50"
    >
      {state.kind === "asking" ? (
        <div className="flex flex-col gap-4">
          <h2 id="cancel-title" className="text-[20px] leading-tight font-bold text-ink">
            {fund
              ? `Stop giving cash to ${state.item.title}?`
              : `Stop bringing ${state.item.title}?`}
          </h2>
          <p className="text-[18px] text-ink">
            {fund
              ? "We will take you off the count. You can give cash again later."
              : "We will free it up so another guest can pick it. You can reserve it again later if it is still there."}
          </p>
          {state.error ? (
            <p role="alert" className="flex items-center gap-2 text-[16px] font-semibold text-ink">
              <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
              {state.error}
            </p>
          ) : null}
          <div className="flex flex-col gap-2.5">
            <Button
              type="button"
              disabled={state.saving}
              onClick={() => onConfirm(state.item)}
              className="h-12 w-full rounded-xl bg-ocean text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed disabled:bg-stone-deep disabled:text-ocean-muted disabled:opacity-100"
            >
              {fund
                ? state.saving
                  ? "Removing…"
                  : "Yes, remove me"
                : state.saving
                  ? "Freeing it up…"
                  : "Yes, free it up"}
            </Button>
            <Button
              type="button"
              onClick={onClose}
              autoFocus
              className="h-12 w-full rounded-xl border-2 border-ocean bg-transparent text-[18px] font-bold text-ocean hover:bg-sand-deep"
            >
              {fund ? "Keep giving" : "Keep it"}
            </Button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
