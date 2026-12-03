import type { ReactNode } from "react";
import { Archive, EyeOff } from "lucide-react";
import type { AdminItem } from "@/lib/admin-items";

const shell = {
  published: "bg-sand shadow-[0_1px_2px_rgb(15_76_110/0.25)]",
  draft: "border-2 border-dashed border-sand-deep bg-sand-pale",
  archived: "bg-stone",
} satisfies Record<AdminItem["status"], string>;

export function progressText(item: AdminItem): { text: string; ratio: number | null } {
  if (item.type === "fund") {
    const n = item.giverCount;
    return {
      text: n === 0 ? "No givers yet" : `${n} ${n === 1 ? "giver" : "givers"}`,
      ratio: null,
    };
  }
  if (item.qty === 1) {
    return { text: item.claimCount > 0 ? "Reserved" : "Not reserved yet", ratio: null };
  }
  const reserved = Math.min(item.claimCount, item.qty);
  return {
    text: reserved >= item.qty ? `All ${item.qty} reserved` : `${reserved} of ${item.qty} reserved`,
    ratio: reserved / item.qty,
  };
}

function StatusPill({ status }: { status: AdminItem["status"] }) {
  const base =
    "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[16px] leading-tight font-bold";
  if (status === "published") {
    return (
      <span className={`${base} bg-ocean text-white`}>
        <span aria-hidden="true" className="size-2.5 rounded-full bg-white" />
        Published
      </span>
    );
  }
  if (status === "draft") {
    return (
      <span className={`${base} border-2 border-dashed border-ocean-muted bg-sand-pale text-ink`}>
        <EyeOff aria-hidden="true" className="size-4" />
        Draft
      </span>
    );
  }
  return (
    <span className={`${base} bg-stone-deep text-ink`}>
      <Archive aria-hidden="true" className="size-4" />
      Archived
    </span>
  );
}

function Thumbnail({ item }: { item: AdminItem }) {
  return (
    <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-sand-pale text-[28px]">
      {item.imageKey ? (
        <img
          src={`/api/admin/img/${item.imageKey}`}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{item.emoji ?? item.categoryEmoji}</span>
      )}
    </div>
  );
}

export function ItemCard({ item, children }: { item: AdminItem; children: ReactNode }) {
  const { text, ratio } = progressText(item);
  const archived = item.status === "archived";
  return (
    <div className="min-w-0 flex-1">
      <div className="grid grid-cols-[3.5rem_1fr] items-start gap-x-3 gap-y-2 sm:grid-cols-[3.5rem_1fr_auto]">
        <div className="row-span-2 sm:row-span-1">
          <Thumbnail item={item} />
        </div>
        <div className="min-w-0">
          <h2
            className={`text-[20px] leading-tight font-bold break-words ${archived ? "text-ocean-muted" : "text-ink"}`}
          >
            {item.title}
          </h2>
          <p className="mt-1 text-[16px] text-ocean-muted">
            {item.type === "gift" ? "Gift" : "Cash fund"}
            {item.type === "gift" && item.qty > 1 ? ` · Up to ${item.qty} guests` : ""} ·{" "}
            {item.categoryEmoji} {item.categoryName}
          </p>
        </div>
        <div className="col-start-2 justify-self-start sm:col-start-3 sm:row-start-1">
          <StatusPill status={item.status} />
        </div>
      </div>
      <p className="mt-3 text-[16px] font-semibold text-ink">{text}</p>
      {ratio !== null ? (
        <div
          aria-hidden="true"
          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone ring-1 ring-ocean-muted/40"
        >
          <div className="h-full rounded-full bg-ocean" style={{ width: `${ratio * 100}%` }} />
        </div>
      ) : null}
      {item.note.trim() ? (
        <p className="mt-2 truncate text-[16px] text-ocean-muted">{item.note}</p>
      ) : null}
      {children}
    </div>
  );
}

export function itemShell(status: AdminItem["status"]) {
  return shell[status];
}
