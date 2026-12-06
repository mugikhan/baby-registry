import { useEffect } from "react";
import { Check, CircleAlert } from "lucide-react";
import type { Notice } from "@/lib/use-reserve-flow";

const SHOW_MS = 5000;

export function ReserveNotice({ notice, onDone }: { notice: Notice | null; onDone: () => void }) {
  const id = notice?.id;
  useEffect(() => {
    if (id === undefined) return;
    const timer = setTimeout(onDone, SHOW_MS);
    return () => clearTimeout(timer);
  }, [id, onDone]);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-5 bottom-5 z-10 flex justify-center"
    >
      {notice ? (
        <p
          key={notice.id}
          className="toast-in flex min-h-12 items-center gap-2 rounded-xl bg-ocean px-4 py-2 text-[18px] font-bold text-white shadow-[0_1px_2px_rgb(15_76_110/0.25)]"
        >
          {notice.tone === "ok" ? (
            <Check aria-hidden="true" className="size-5 shrink-0" />
          ) : (
            <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
          )}
          {notice.text}
        </p>
      ) : null}
    </div>
  );
}
