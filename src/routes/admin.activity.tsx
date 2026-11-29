import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { chipClass } from "@/components/chip";
import {
  describeActivity,
  formatSaDateTime,
  type ActivityEntity,
  type ActivityEntry,
} from "@/lib/admin-activity";
import { fetchAdminActivity } from "@/lib/admin-api";

export const Route = createFileRoute("/admin/activity")({
  ssr: false,
  loader: () => fetchAdminActivity({}),
  head: () => ({ meta: [{ title: "Activity · Baby Khan" }] }),
  component: AdminActivity,
});

const FILTERS: { entity: ActivityEntity | undefined; label: string }[] = [
  { entity: undefined, label: "Everything" },
  { entity: "item", label: "Items" },
  { entity: "category", label: "Categories" },
  { entity: "claim", label: "Claims" },
  { entity: "cash_gift", label: "Cash gifts" },
  { entity: "guest", label: "Guests" },
  { entity: "settings", label: "Settings" },
  { entity: "suggestion", label: "Suggestions" },
];

function AdminActivity() {
  const first = Route.useLoaderData();
  const [entity, setEntity] = useState<ActivityEntity | undefined>(undefined);
  const [entries, setEntries] = useState<ActivityEntry[]>(first.entries);
  const [nextBefore, setNextBefore] = useState(first.nextBefore);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function load(next: { entity: ActivityEntity | undefined; before?: number }) {
    setBusy(true);
    setFailed(false);
    try {
      const page = await fetchAdminActivity({
        ...(next.entity ? { entity: next.entity } : {}),
        ...(next.before ? { before: next.before } : {}),
      });
      setEntity(next.entity);
      setEntries(next.before ? [...entries, ...page.entries] : page.entries);
      setNextBefore(page.nextBefore);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="mt-3 text-[34px] leading-[1.05] font-extrabold tracking-[-0.01em] text-ink">
        Activity
      </h1>
      <div role="group" aria-label="Filter by kind" className="mt-6 flex flex-wrap gap-3">
        {FILTERS.map((filter) => (
          <button
            key={filter.label}
            type="button"
            disabled={busy}
            aria-pressed={entity === filter.entity}
            data-state={entity === filter.entity ? "on" : "off"}
            onClick={() => void load({ entity: filter.entity })}
            className={chipClass}
          >
            {filter.label}
          </button>
        ))}
      </div>
      {entries.length === 0 ? (
        <p className="mt-6 text-[18px] text-ocean-muted">No activity yet.</p>
      ) : (
        <ul className="mt-6 grid gap-3">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="rounded-[10px] bg-sand px-4 py-3 shadow-[0_1px_2px_rgb(15_76_110/0.25)]"
            >
              <p className="text-[18px] break-words text-ink">
                <span className="font-bold break-all">{entry.actorEmail}</span>{" "}
                {describeActivity(entry)}
              </p>
              <p className="text-[16px] text-ocean-muted">
                <time dateTime={new Date(entry.at).toISOString()}>
                  {formatSaDateTime(entry.at)}
                </time>
              </p>
            </li>
          ))}
        </ul>
      )}
      {failed ? (
        <p role="alert" className="mt-4 font-semibold text-airmail-deep">
          The activity did not load. Try again.
        </p>
      ) : null}
      {nextBefore !== null ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void load({ entity, before: nextBefore })}
          className="mt-6 min-h-12 rounded-xl border-2 border-ocean px-5 text-[18px] font-bold text-ocean disabled:opacity-60"
        >
          Show older
        </button>
      ) : null}
    </>
  );
}
