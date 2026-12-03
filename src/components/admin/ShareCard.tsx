import { useRef, useState } from "react";

export function whatsappInviteUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function ShareCard({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
      field.current?.focus();
      field.current?.select();
    }
  }

  return (
    <section
      aria-labelledby="share-heading"
      className="mt-4 grid gap-3 rounded-[10px] bg-sand p-4 shadow-[0_1px_2px_rgb(15_76_110/0.25)]"
    >
      <h2 id="share-heading" className="text-[20px] leading-tight font-bold text-ink">
        Share on WhatsApp
      </h2>
      <label htmlFor="invite-text" className="text-[16px] font-semibold text-ink">
        Invite message
      </label>
      <textarea
        id="invite-text"
        ref={field}
        readOnly
        rows={5}
        value={text}
        onFocus={(event) => event.currentTarget.select()}
        className="w-full rounded-xl border-2 border-ocean bg-sand-pale px-3 py-2 text-[16px] text-ink"
      />
      <a
        href={whatsappInviteUrl(text)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-ocean px-5 text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed"
      >
        Share on WhatsApp
      </a>
      <button
        type="button"
        onClick={copy}
        className="min-h-12 w-full rounded-xl border-2 border-ocean px-4 text-[18px] font-bold text-ocean"
      >
        Copy message
      </button>
      {copied ? (
        <p role="status" className="text-[16px] font-semibold text-ink">
          Message copied
        </p>
      ) : null}
    </section>
  );
}
