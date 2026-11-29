import { useState, type FormEvent } from "react";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { postEmailLink } from "@/lib/email-link-api";
import { useTurnstile } from "@/lib/use-turnstile";

const field = "h-12 w-full rounded-2xl border-2 border-ocean bg-white px-4 text-[18px] text-ink";

const PROBLEM: Record<string, string> = {
  limited: "Too many requests. Please try again later.",
  invalid: "Enter a valid email",
  "check-failed": "We couldn't check you're human. Please try again.",
  failed: "That did not work. Please try again.",
};

export function EmailLinkRequest({ onSignedOut }: { onSignedOut: () => void }) {
  const turnstile = useTurnstile();
  const [email, setEmail] = useState("");
  const [phase, setPhase] = useState<"editing" | "sending" | "sent">("editing");
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (phase === "sending" || !turnstile.token || !email.trim()) return;
    setPhase("sending");
    setProblem(null);
    const outcome = await postEmailLink({ email: email.trim(), turnstileToken: turnstile.token });
    if (outcome.kind === "accepted") {
      setPhase("sent");
      return;
    }
    turnstile.reset();
    setPhase("editing");
    if (outcome.kind === "signed-out") onSignedOut();
    else setProblem(PROBLEM[outcome.kind] ?? PROBLEM["failed"] ?? "");
  };

  if (phase === "sent") {
    return (
      <p role="status" className="text-[18px] font-semibold text-ink">
        If that email is on our list, we've sent a link.
      </p>
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email-link-email" className="text-[16px] font-semibold text-ink">
          Your email
        </label>
        <input
          id="email-link-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={field}
        />
      </div>
      <div ref={turnstile.container} />
      {turnstile.unavailable ? (
        <p role="alert" className="text-[16px] font-semibold text-ink">
          We couldn't load the security check. Please reload and try again.
        </p>
      ) : null}
      {problem ? (
        <p role="alert" className="flex items-center gap-2 text-[16px] font-semibold text-ink">
          <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
          {problem}
        </p>
      ) : null}
      <Button
        type="submit"
        disabled={phase === "sending" || !turnstile.token || !email.trim()}
        className="h-12 w-full rounded-xl bg-ocean text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed disabled:bg-stone-deep disabled:text-ocean-muted disabled:opacity-100"
      >
        {phase === "sending" ? "Sending…" : "Email me a link"}
      </Button>
    </form>
  );
}
