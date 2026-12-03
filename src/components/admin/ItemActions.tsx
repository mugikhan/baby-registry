import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Archive, ArchiveRestore, Copy, Ellipsis, Trash2 } from "lucide-react";
import { deleteAdminItem, duplicateAdminItem, setAdminItemStatus } from "@/lib/admin-api";
import type { AdminItem } from "@/lib/admin-items";

const outlineButton =
  "inline-flex min-h-12 shrink-0 items-center justify-center rounded-xl border-2 border-ocean px-3 text-[18px] font-bold text-ocean hover:bg-sand-deep disabled:opacity-60 sm:px-4";
const solidButton =
  "inline-flex min-h-12 shrink-0 items-center justify-center rounded-xl bg-ocean px-3 text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed disabled:opacity-60 sm:px-4";
const menuItem =
  "flex min-h-12 w-full items-center gap-3 px-4 text-left text-[18px] font-bold text-ocean hover:bg-sand-deep disabled:opacity-60";

type ItemStatusTarget = "draft" | "published" | "archived";
type Step = { kind: "idle" } | { kind: "confirm" } | { kind: "reserved"; message: string };

interface ItemActionsProps {
  item: AdminItem;
  onChanged: () => Promise<void>;
  onDeleted: () => Promise<void>;
  onEditPage?: boolean;
}

export function ItemActions({ item, onChanged, onDeleted, onEditPage = false }: ItemActionsProps) {
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const archived = item.status === "archived";

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  async function setStatus(status: ItemStatusTarget) {
    setBusy(true);
    setOpen(false);
    try {
      await setAdminItemStatus(item.id, status);
      setStep({ kind: "idle" });
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function duplicate() {
    setBusy(true);
    setOpen(false);
    try {
      const result = await duplicateAdminItem(item.id);
      if (result.ok)
        await navigate({ to: "/admin/items/$id", params: { id: String(result.item.id) } });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      const result = await deleteAdminItem(item.id);
      if (result.ok) return await onDeleted();
      setStep({ kind: "reserved", message: result.message });
    } finally {
      setBusy(false);
    }
  }

  const label = item.status === "published" ? "Unpublish" : "Publish";

  return (
    <div
      className={
        onEditPage
          ? "w-full"
          : `mt-3 border-t pt-3 ${archived ? "border-stone-deep" : "border-sand-deep"}`
      }
    >
      <div className="flex items-center gap-2">
        {onEditPage ? null : (
          <Link
            to="/admin/items/$id"
            params={{ id: String(item.id) }}
            aria-label={`Edit ${item.title}`}
            className={outlineButton}
          >
            Edit
          </Link>
        )}
        {archived ? null : (
          <button
            type="button"
            disabled={busy}
            aria-label={`${label} ${item.title}`}
            onClick={() => setStatus(item.status === "published" ? "draft" : "published")}
            className={item.status === "draft" ? solidButton : outlineButton}
          >
            {label}
          </button>
        )}
        <div ref={menu} className="relative ml-auto">
          <button
            ref={toggle}
            type="button"
            aria-label={`More actions for ${item.title}`}
            aria-expanded={open}
            aria-controls={`item-menu-${item.id}`}
            onClick={() => setOpen((value) => !value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setOpen(false);
            }}
            className={`${outlineButton} gap-2 sm:min-w-0`}
          >
            <Ellipsis aria-hidden="true" className="size-6" />
            <span className="max-sm:sr-only">More</span>
          </button>
          {open ? (
            <div
              id={`item-menu-${item.id}`}
              onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                setOpen(false);
                toggle.current?.focus();
              }}
              className="absolute right-0 z-10 mt-2 w-56 overflow-hidden rounded-xl border-2 border-ocean bg-sand-pale shadow-[0_2px_6px_rgb(15_76_110/0.3)]"
            >
              <button
                type="button"
                disabled={busy}
                aria-label={`Duplicate ${item.title}`}
                onClick={duplicate}
                className={menuItem}
              >
                <Copy aria-hidden="true" className="size-5" />
                Duplicate
              </button>
              {archived ? (
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Restore to draft ${item.title}`}
                  onClick={() => setStatus("draft")}
                  className={menuItem}
                >
                  <ArchiveRestore aria-hidden="true" className="size-5" />
                  Restore to draft
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Archive ${item.title}`}
                  onClick={() => setStatus("archived")}
                  className={menuItem}
                >
                  <Archive aria-hidden="true" className="size-5" />
                  Archive
                </button>
              )}
              <button
                type="button"
                aria-label={`Delete ${item.title}`}
                onClick={() => {
                  setOpen(false);
                  setStep({ kind: "confirm" });
                }}
                className={`${menuItem} text-airmail-deep`}
              >
                <Trash2 aria-hidden="true" className="size-5" />
                Delete
              </button>
            </div>
          ) : null}
        </div>
      </div>
      {step.kind === "confirm" ? (
        <div
          role="group"
          aria-label={`Confirm delete ${item.title}`}
          className="mt-3 flex flex-wrap items-center gap-3"
        >
          <span className="text-[18px] font-semibold text-ink">Delete this item for good?</span>
          <button
            type="button"
            disabled={busy}
            onClick={remove}
            className="min-h-12 rounded-xl bg-airmail-deep px-4 text-[18px] font-bold text-white disabled:opacity-60"
          >
            Yes, delete
          </button>
          <button type="button" onClick={() => setStep({ kind: "idle" })} className={outlineButton}>
            Keep
          </button>
        </div>
      ) : null}
      {step.kind === "reserved" ? (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-3">
          <span className="font-semibold text-airmail-deep">{step.message}</span>
          {archived ? null : (
            <button
              type="button"
              disabled={busy}
              onClick={() => setStatus("archived")}
              className={outlineButton}
            >
              Archive instead
            </button>
          )}
          <button type="button" onClick={() => setStep({ kind: "idle" })} className={outlineButton}>
            Close
          </button>
        </div>
      ) : null}
    </div>
  );
}
