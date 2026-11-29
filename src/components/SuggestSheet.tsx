import { useEffect, useRef, useState, type FormEvent } from "react";
import { CircleAlert, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { GuestListCategory } from "@/lib/guest-list";
import { checkSuggestion, fetchSiteKey, sendSuggestion } from "@/lib/suggest-api";
import type { Match } from "@/lib/suggestion-match";
import { loadTurnstile, type TurnstileApi } from "@/lib/turnstile-client";

const CHECK_DELAY_MS = 400;
const MIN_TITLE = 3;

const field = "h-12 w-full rounded-2xl border-2 border-ocean bg-white px-4 text-[18px] text-ink";
const labelClass = "text-[16px] font-semibold text-ink";
const primary =
  "h-12 w-full rounded-xl bg-ocean text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed disabled:bg-stone-deep disabled:text-ocean-muted disabled:opacity-100";
const outline =
  "h-12 w-full rounded-xl border-2 border-ocean bg-transparent text-[18px] font-bold text-ocean hover:bg-sand-deep";

type SheetProps = {
  categories: readonly GuestListCategory[];
  knownName: string | null;
  onSent: () => void;
  onSignedOut: () => void;
  onClose: () => void;
};

function isHttpsLink(text: string): boolean {
  try {
    return new URL(text).protocol === "https:";
  } catch {
    return false;
  }
}

function DuplicateWarning({ matches }: { matches: readonly Match[] }) {
  const listed = matches.filter((match) => match.kind === "item").map((match) => match.title);
  const suggested = matches
    .filter((match) => match.kind === "suggestion")
    .map((match) => match.title);
  return (
    <div role="status" className="text-[16px] font-semibold text-ink">
      {listed.length > 0 ? <p>Already on the list: {listed.join(", ")}</p> : null}
      {suggested.length > 0 ? <p>Someone already suggested: {suggested.join(", ")}</p> : null}
    </div>
  );
}

function useTurnstile() {
  const container = useRef<HTMLDivElement>(null);
  const api = useRef<TurnstileApi | null>(null);
  const widget = useRef<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [siteKey, turnstile] = await Promise.all([
        fetchSiteKey(),
        loadTurnstile().catch(() => null),
      ]);
      const target = container.current;
      if (cancelled || !target) return;
      if (!siteKey || !turnstile) {
        setUnavailable(true);
        return;
      }
      api.current = turnstile;
      widget.current = turnstile.render(target, {
        sitekey: siteKey,
        appearance: "interaction-only",
        callback: setToken,
        "expired-callback": () => setToken(null),
        "error-callback": () => setToken(null),
      });
    })();
    return () => {
      cancelled = true;
      if (widget.current) api.current?.remove(widget.current);
    };
  }, []);

  const reset = () => {
    setToken(null);
    if (widget.current) api.current?.reset(widget.current);
  };

  return { container, token, unavailable, reset };
}

export function SuggestSheet({ categories, knownName, onSent, onSignedOut, onClose }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const turnstile = useTurnstile();
  const [title, setTitle] = useState("");
  const [link, setLink] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [note, setNote] = useState("");
  const [name, setName] = useState("");
  const [checked, setChecked] = useState<{ key: string; matches: Match[] }>({
    key: "",
    matches: [],
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [phase, setPhase] = useState<"editing" | "sending" | "sent">("editing");

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const checkLink = isHttpsLink(link.trim()) ? link.trim() : "";
  const checkKey = `${title.trim()}|${checkLink}`;
  const checkable = title.trim().length >= MIN_TITLE || checkLink !== "";
  const matches = checkable && checked.key === checkKey ? checked.matches : [];

  useEffect(() => {
    if (!checkable) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void checkSuggestion({
        title: title.trim(),
        link: checkLink,
        signal: controller.signal,
      }).then((found) => {
        if (found && !controller.signal.aborted) setChecked({ key: checkKey, matches: found });
      });
    }, CHECK_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [checkable, checkKey, checkLink, title]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (phase === "sending" || !turnstile.token) return;
    const found: Record<string, string> = {};
    if (title.trim().length < MIN_TITLE) found["title"] = "Use 3 to 80 characters";
    if (link.trim() && !isHttpsLink(link.trim())) {
      found["link"] = "Enter a link that starts with https://";
    }
    if (!knownName && !name.trim()) found["name"] = "Enter your name";
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setPhase("sending");
    const outcome = await sendSuggestion({
      title: title.trim(),
      ...(link.trim() ? { link: link.trim() } : {}),
      ...(categoryId ? { categoryId: Number(categoryId) } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(!knownName ? { name: name.trim() } : {}),
      turnstileToken: turnstile.token,
    });
    if (outcome.kind === "sent") {
      onSent();
      setPhase("sent");
      return;
    }
    turnstile.reset();
    setPhase("editing");
    if (outcome.kind === "signed-out") {
      onSignedOut();
    } else if (outcome.kind === "duplicate") {
      setChecked({ key: checkKey, matches: outcome.matches });
      setErrors({ form: "That is already on our list. Please check it before you send." });
    } else if (outcome.kind === "refused") {
      setErrors(outcome.errors);
    } else {
      setErrors({ form: "That did not work. Please try again." });
    }
  };

  const sending = phase === "sending";
  const formError = errors["form"];
  const fieldError = (key: string) =>
    errors[key] ? (
      <p id={`suggest-${key}-error`} className="text-[16px] font-semibold text-ink">
        {errors[key]}
      </p>
    ) : null;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="suggest-title"
      onClose={onClose}
      className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-[10px] border-0 bg-sand p-5 pb-8 text-ink shadow-[0_-1px_2px_rgb(15_76_110/0.25)] backdrop:bg-ink/50"
    >
      {phase === "sent" ? (
        <div className="flex flex-col gap-4">
          <h2
            id="suggest-title"
            className="flex items-center gap-2 text-[20px] leading-tight font-bold text-ink"
          >
            <Heart aria-hidden="true" className="size-6 shrink-0" />
            Thanks! The organisers will look at it.
          </h2>
          <Button type="button" onClick={onClose} className={primary} autoFocus>
            Done
          </Button>
        </div>
      ) : (
        <form onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-4">
          <h2 id="suggest-title" className="text-[20px] leading-tight font-bold text-ink">
            Suggest a gift
          </h2>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="suggest-title-input" className={labelClass}>
              What is the gift?
            </label>
            <input
              id="suggest-title-input"
              name="title"
              type="text"
              maxLength={80}
              required
              autoFocus
              autoComplete="off"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              aria-invalid={errors["title"] ? true : undefined}
              aria-describedby="suggest-title-error"
              className={field}
            />
            {matches.length > 0 ? <DuplicateWarning matches={matches} /> : null}
            <div id="suggest-title-error">{fieldError("title")}</div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="suggest-link" className={labelClass}>
              A link (optional)
            </label>
            <input
              id="suggest-link"
              name="link"
              type="url"
              inputMode="url"
              maxLength={500}
              placeholder="https://"
              autoComplete="off"
              value={link}
              onChange={(event) => setLink(event.target.value)}
              aria-invalid={errors["link"] ? true : undefined}
              aria-describedby="suggest-link-error"
              className={field}
            />
            <div id="suggest-link-error">{fieldError("link")}</div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="suggest-category" className={labelClass}>
              Category (optional)
            </label>
            <select
              id="suggest-category"
              name="category"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              className={field}
            >
              <option value="">Not sure</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="suggest-note" className={labelClass}>
              A note (optional)
            </label>
            <textarea
              id="suggest-note"
              name="note"
              rows={3}
              maxLength={280}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="w-full rounded-2xl border-2 border-ocean bg-white px-4 py-3 text-[18px] text-ink"
            />
          </div>
          {knownName ? null : (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="suggest-name" className={labelClass}>
                Your name
              </label>
              <input
                id="suggest-name"
                name="name"
                type="text"
                autoComplete="name"
                maxLength={40}
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                aria-invalid={errors["name"] ? true : undefined}
                aria-describedby="suggest-name-error"
                className={field}
              />
              <div id="suggest-name-error">{fieldError("name")}</div>
            </div>
          )}
          <div ref={turnstile.container} />
          {turnstile.unavailable ? (
            <p role="alert" className="text-[16px] font-semibold text-ink">
              We couldn't load the security check. Please close this and try again.
            </p>
          ) : null}
          {formError ? (
            <p role="alert" className="flex items-center gap-2 text-[16px] font-semibold text-ink">
              <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
              {formError}
            </p>
          ) : null}
          <div className="flex flex-col gap-2.5">
            <Button type="submit" disabled={sending || !turnstile.token} className={primary}>
              {sending ? "Sending…" : "Send suggestion"}
            </Button>
            <Button type="button" onClick={onClose} className={outline}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}
