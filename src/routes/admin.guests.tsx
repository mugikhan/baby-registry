import { useEffect, useRef, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { fetchAdminGuests, releaseAdminChoice, requestAdminGuestLink } from "@/lib/admin-api";
import { formatSaDate, type AdminChoice, type AdminGuest } from "@/lib/admin-guests";

export const Route = createFileRoute("/admin/guests")({
  ssr: false,
  loader: () => fetchAdminGuests(),
  head: () => ({ meta: [{ title: "Guests · Baby Khan" }] }),
  component: AdminGuests,
});

const outlineButton =
  "min-h-12 shrink-0 rounded-xl border-2 border-ocean px-4 text-[18px] font-bold text-ocean disabled:opacity-60";

type Release = { guest: AdminGuest; choice: AdminChoice; kind: "claim" | "cash-gift" };

type LinkState = { kind: "copied" } | { kind: "field"; url: string } | { kind: "failed" };

function ArchivedBadge({ choice }: { choice: AdminChoice }) {
  if (choice.itemStatus !== "archived") return null;
  return (
    <span className="ml-2 rounded-full bg-stone-deep px-2 py-0.5 text-[14px] font-semibold text-ink">
      Archived
    </span>
  );
}

function Choices({
  guest,
  kind,
  choices,
  onRelease,
}: {
  guest: AdminGuest;
  kind: Release["kind"];
  choices: AdminChoice[];
  onRelease: (release: Release) => void;
}) {
  if (choices.length === 0) return <span className="text-ocean-muted">None</span>;
  return (
    <ul className="grid gap-3">
      {choices.map((choice) => (
        <li key={choice.id} className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold break-words text-ink">
              {choice.itemTitle}
              <ArchivedBadge choice={choice} />
            </p>
            <p className="text-[16px] text-ocean-muted">{formatSaDate(choice.createdAt)}</p>
            {choice.note ? <p className="text-[16px] break-words text-ink">{choice.note}</p> : null}
          </div>
          <button
            type="button"
            aria-label={`Release ${choice.itemTitle} for ${guest.name}`}
            onClick={() => onRelease({ guest, choice, kind })}
            className="min-h-12 shrink-0 rounded-xl border-2 border-airmail-deep px-4 text-[16px] font-bold text-airmail-deep"
          >
            Release
          </button>
        </li>
      ))}
    </ul>
  );
}

function ManageLink({ guest }: { guest: AdminGuest }) {
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<LinkState | null>(null);

  async function copy() {
    setBusy(true);
    setState(null);
    try {
      const url = await requestAdminGuestLink(guest.id);
      try {
        await navigator.clipboard.writeText(url);
        setState({ kind: "copied" });
      } catch {
        setState({ kind: "field", url });
      }
    } catch {
      setState({ kind: "failed" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-2">
      <button
        type="button"
        disabled={busy}
        aria-label={`Copy manage link for ${guest.name}`}
        onClick={copy}
        className={outlineButton}
      >
        Copy manage link
      </button>
      {state?.kind === "copied" ? (
        <p role="status" className="text-[16px] font-semibold text-ink">
          Link copied, valid for 7 days
        </p>
      ) : null}
      {state?.kind === "field" ? (
        <div role="status" className="grid gap-1">
          <label htmlFor={`link-${guest.id}`} className="text-[16px] font-semibold text-ink">
            Copy this link. It is valid for 7 days.
          </label>
          <input
            id={`link-${guest.id}`}
            readOnly
            value={state.url}
            onFocus={(event) => event.currentTarget.select()}
            className="min-h-12 w-full rounded-xl border-2 border-ocean bg-sand-pale px-3 text-[16px] text-ink"
          />
        </div>
      ) : null}
      {state?.kind === "failed" ? (
        <p role="alert" className="text-[16px] font-semibold text-airmail-deep">
          The link was not made. Try again.
        </p>
      ) : null}
    </div>
  );
}

function ReleaseDialog({
  release,
  onClose,
  onDone,
}: {
  release: Release | null;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const open = release !== null;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  async function confirm() {
    if (!release) return;
    setBusy(true);
    setFailed(false);
    try {
      await releaseAdminChoice(release.kind, release.choice.id);
      await onDone();
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const gift = release?.kind === "claim";
  return (
    <dialog
      ref={ref}
      aria-labelledby="release-title"
      onClose={onClose}
      className="m-auto w-[calc(100%-2.5rem)] max-w-[28rem] rounded-[10px] border-0 bg-sand p-5 text-ink shadow-[0_1px_2px_rgb(15_76_110/0.25)] backdrop:bg-ink/50"
    >
      {release ? (
        <div className="grid gap-4">
          <h2 id="release-title" className="text-[20px] leading-tight font-bold break-words">
            Release {release.choice.itemTitle} for {release.guest.name}?
          </h2>
          <p className="text-[18px]">
            {gift
              ? "This frees the gift so another guest can reserve it."
              : "This takes the guest off the fund count."}
          </p>
          {failed ? (
            <p role="alert" className="font-semibold text-airmail-deep">
              The release did not work. Try again.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={confirm}
              className="min-h-12 rounded-xl bg-airmail-deep px-5 text-[18px] font-bold text-white disabled:opacity-60"
            >
              Yes, release
            </button>
            <button type="button" autoFocus onClick={onClose} className={outlineButton}>
              Keep
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

const cell = "block px-4 pt-3 md:table-cell md:px-3 md:py-4 md:align-top";
const label = "mb-1 block text-[16px] font-bold text-ocean-muted md:hidden";

function AdminGuests() {
  const guests = Route.useLoaderData();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [release, setRelease] = useState<Release | null>(null);

  const needle = search.trim().toLocaleLowerCase();
  const shown = guests.filter((guest) => guest.name.toLocaleLowerCase().includes(needle));

  return (
    <>
      <h1 className="mt-3 text-[34px] leading-[1.05] font-extrabold tracking-[-0.01em] text-ink">
        Guests
      </h1>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <label htmlFor="guest-search" className="block text-[18px] font-bold text-ink">
            Search by name
          </label>
          <input
            id="guest-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="mt-1 block min-h-12 w-full rounded-xl border-2 border-ocean bg-sand-pale px-3 text-[18px] text-ink outline-none focus-visible:ring-3 focus-visible:ring-ocean/40"
          />
        </div>
        <a
          href="/api/admin/guests.csv"
          className="inline-flex min-h-12 items-center rounded-xl bg-ocean px-5 text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed"
        >
          Download CSV
        </a>
      </div>
      {shown.length === 0 ? (
        <p className="mt-6 text-[18px] text-ocean-muted">
          {guests.length === 0 ? "No guests yet." : "No guest matches that name."}
        </p>
      ) : (
        <table className="mt-6 block w-full text-[18px] md:table">
          <thead className="hidden text-left text-[16px] text-ocean-muted md:table-header-group">
            <tr>
              <th className="px-3 py-2">Guest</th>
              <th className="px-3 py-2">Gifts</th>
              <th className="px-3 py-2">Funds and messages</th>
              <th className="px-3 py-2">Link</th>
            </tr>
          </thead>
          <tbody className="grid gap-3 md:table-row-group">
            {shown.map((guest) => (
              <tr
                key={guest.id}
                aria-label={guest.name}
                className="block rounded-[10px] bg-sand pb-4 shadow-[0_1px_2px_rgb(15_76_110/0.25)] md:table-row md:rounded-none md:border-b md:border-ocean/20 md:bg-transparent md:pb-0 md:shadow-none"
              >
                <th scope="row" className={`${cell} text-left`}>
                  <span className="block text-[20px] leading-tight font-bold break-words text-ink">
                    {guest.name}
                  </span>
                  <span className="block text-[16px] break-all text-ocean-muted">
                    {guest.email ?? "No email"}
                  </span>
                </th>
                <td className={cell}>
                  <span className={label}>Gifts</span>
                  <Choices
                    guest={guest}
                    kind="claim"
                    choices={guest.claims}
                    onRelease={setRelease}
                  />
                </td>
                <td className={cell}>
                  <span className={label}>Funds and messages</span>
                  <Choices
                    guest={guest}
                    kind="cash-gift"
                    choices={guest.cashGifts}
                    onRelease={setRelease}
                  />
                </td>
                <td className={cell}>
                  <ManageLink guest={guest} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <ReleaseDialog
        release={release}
        onClose={() => setRelease(null)}
        onDone={() => router.invalidate()}
      />
    </>
  );
}
