import { useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { approveSuggestion, fetchPendingSuggestions, rejectSuggestion } from "@/lib/admin-api";
import { formatSaDate } from "@/lib/admin-guests";
import { fetchAdminMe } from "@/lib/admin-me";
import type { AdminSuggestion } from "@/lib/admin-suggestions";

export const Route = createFileRoute("/admin/suggestions")({
  ssr: false,
  loader: async () => {
    const me = await fetchAdminMe();
    return me.suggestionsEnabled ? fetchPendingSuggestions() : null;
  },
  head: () => ({ meta: [{ title: "Suggestions · Baby Khan" }] }),
  component: AdminSuggestions,
});

const outlineButton =
  "min-h-12 shrink-0 rounded-xl border-2 border-ocean px-4 text-[18px] font-bold text-ocean disabled:opacity-60";
const solidButton =
  "min-h-12 shrink-0 rounded-xl bg-ocean px-5 text-[18px] font-bold text-white hover:bg-ocean-hover disabled:opacity-60";

function SuggestionCard({
  suggestion,
  busy,
  onApprove,
  onReject,
}: {
  suggestion: AdminSuggestion;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
}) {
  return (
    <li className="grid gap-3 rounded-[10px] bg-sand p-4 shadow-[0_1px_2px_rgb(15_76_110/0.25)]">
      <div className="min-w-0">
        <h2 className="text-[20px] leading-tight font-bold break-words text-ink">
          {suggestion.title}
        </h2>
        <p className="mt-1 text-[16px] text-ocean-muted">
          From {suggestion.guestName} on {formatSaDate(suggestion.createdAt)}
        </p>
        <p className="mt-1 text-[16px] text-ink">
          Category: {suggestion.categoryName ?? "None chosen"}
        </p>
        {suggestion.link ? (
          <p className="mt-1 text-[16px] break-all">
            <a
              href={suggestion.link}
              target="_blank"
              rel="noopener noreferrer"
              className="text-ocean underline"
            >
              {suggestion.link}
            </a>
          </p>
        ) : null}
        {suggestion.note ? (
          <p className="mt-1 text-[16px] break-words text-ink">{suggestion.note}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          aria-label={`Approve ${suggestion.title}`}
          onClick={onApprove}
          className={solidButton}
        >
          Approve
        </button>
        <button
          type="button"
          disabled={busy}
          aria-label={`Reject ${suggestion.title}`}
          onClick={onReject}
          className={outlineButton}
        >
          Reject
        </button>
      </div>
    </li>
  );
}

function AdminSuggestions() {
  const suggestions = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (suggestions === null) {
    return (
      <>
        <h1 className="mt-3 text-[34px] leading-[1.05] font-extrabold tracking-[-0.01em] text-ink">
          Not found
        </h1>
        <p className="mt-6 text-[18px] text-ocean-muted">Suggestions are switched off.</p>
      </>
    );
  }

  async function approve(id: number) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await approveSuggestion(id);
      if (result.ok) {
        await router.invalidate();
        await navigate({ to: "/admin/items/$id", params: { id: String(result.value) } });
        return;
      }
      setMessage(result.message);
      await router.invalidate();
    } catch {
      setMessage("That did not work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function reject(id: number) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await rejectSuggestion(id);
      if (!result.ok) setMessage(result.message);
      await router.invalidate();
    } catch {
      setMessage("That did not work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="mt-3 text-[34px] leading-[1.05] font-extrabold tracking-[-0.01em] text-ink">
        Suggestions
      </h1>
      {message ? (
        <p role="alert" className="mt-4 text-[18px] font-semibold text-airmail-deep">
          {message}
        </p>
      ) : null}
      {suggestions.length === 0 ? (
        <p className="mt-6 text-[18px] text-ocean-muted">No suggestions are waiting.</p>
      ) : (
        <ul className="mt-6 grid gap-3.5 min-[720px]:grid-cols-2">
          {suggestions.map((suggestion) => (
            <SuggestionCard
              key={suggestion.id}
              suggestion={suggestion}
              busy={busy}
              onApprove={() => void approve(suggestion.id)}
              onReject={() => void reject(suggestion.id)}
            />
          ))}
        </ul>
      )}
    </>
  );
}
