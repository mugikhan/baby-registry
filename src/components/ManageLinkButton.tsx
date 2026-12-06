import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { CircleAlert, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestManageLink, whatsappShareUrl } from "@/lib/manage-link";

export function ManageLinkButton() {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "working" | "failed">("idle");

  const send = async () => {
    setState("working");
    const outcome = await requestManageLink();
    if (outcome.kind === "ready") {
      // Navigate after the fetch: no popup is opened, so mobile browsers do not block it.
      window.location.assign(whatsappShareUrl(outcome.url));
      setState("idle");
    } else if (outcome.kind === "signed-out") {
      void router.navigate({ to: "/pin", search: { next: "/your-gifts" } });
    } else {
      setState("failed");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        disabled={state === "working"}
        onClick={() => void send()}
        className="h-auto min-h-12 w-full gap-2 rounded-xl border-2 border-ocean bg-transparent px-4 py-2.5 text-[18px] leading-snug font-bold whitespace-normal text-ocean hover:bg-sand-deep"
      >
        <MessageCircle aria-hidden="true" className="size-5 shrink-0" />
        {state === "working"
          ? "Opening WhatsApp…"
          : "Send yourself a link to change your gifts later"}
      </Button>
      <p className="text-[16px] text-ocean-muted">
        WhatsApp opens with a private link. Send it to yourself. Open it on any phone to see and
        change your gifts. A new link stops the old one.
      </p>
      {state === "failed" ? (
        <p role="alert" className="flex items-center gap-2 text-[16px] font-semibold text-ink">
          <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
          That did not work. Please try again.
        </p>
      ) : null}
    </div>
  );
}
