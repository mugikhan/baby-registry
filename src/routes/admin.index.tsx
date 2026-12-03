import { useRef, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { GripVertical } from "lucide-react";
import { fetchAdminItems, reorderAdminItems } from "@/lib/admin-api";
import { focusMoved, MoveButtons } from "@/components/admin/MoveButtons";
import { moveId } from "@/lib/admin-order";
import { ListFilters } from "@/components/admin/ListFilters";
import { ItemActions } from "@/components/admin/ItemActions";
import { ItemCard, itemShell } from "@/components/admin/ItemCard";
import { AdminListFiltersSchema, filterAdminItems, hasAdminFilters } from "@/lib/admin-filters";
import type { AdminItem } from "@/lib/admin-items";

export const Route = createFileRoute("/admin/")({
  ssr: false,
  validateSearch: (search) => AdminListFiltersSchema.parse(search),
  loader: () => fetchAdminItems(),
  component: AdminItems,
});

function summarise(list: AdminItem[], total: number) {
  const count = (status: AdminItem["status"]) =>
    list.filter((item) => item.status === status).length;
  const drafts = count("draft");
  const archived = count("archived");
  const parts = [
    list.length === total
      ? `${total} ${total === 1 ? "item" : "items"}`
      : `Showing ${list.length} of ${total}`,
    `${count("published")} published`,
    `${drafts} ${drafts === 1 ? "draft" : "drafts"}`,
  ];
  if (archived > 0) parts.push(`${archived} archived`);
  return parts.join(" · ");
}

function AdminItems() {
  const items = Route.useLoaderData();
  const filters = Route.useSearch();
  const filtered = filterAdminItems(items, filters);
  const router = useRouter();
  const refresh = () => router.invalidate();
  const [override, setOverride] = useState<number[] | null>(null);
  const [reorderError, setReorderError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const pending = useRef(0);
  const dragFrom = useRef<number | null>(null);

  const categoryId = filters.category;
  const reordering =
    categoryId !== undefined &&
    filtered.length > 0 &&
    !filters.q?.trim() &&
    filters.type === undefined &&
    filters.status === undefined;
  const visible =
    reordering && override
      ? [...filtered].sort((a, b) => override.indexOf(a.id) - override.indexOf(b.id))
      : filtered;

  async function move(from: number, to: number, direction?: "up" | "down") {
    if (categoryId === undefined) return;
    const ids = visible.map((item) => item.id);
    const next = moveId(ids, from, to);
    const moved = ids[from];
    if (next === ids || moved === undefined) return;
    setOverride(next);
    setReorderError(null);
    setAnnouncement(`Moved to position ${to + 1} of ${ids.length}`);
    if (direction !== undefined) focusMoved(moved, direction);
    pending.current += 1;
    let failure: string | null = null;
    try {
      const result = await reorderAdminItems(categoryId, next);
      if (!result.ok) failure = result.message;
    } catch {
      failure = "The order was not saved. Try again.";
    }
    await refresh();
    pending.current -= 1;
    if (failure !== null) setReorderError(failure);
    if (pending.current === 0) setOverride(null);
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[34px] leading-[1.05] font-extrabold tracking-[-0.01em] text-ink">
          Items
        </h1>
        <div className="flex flex-wrap gap-3">
          {(["gift", "fund"] as const).map((type) => (
            <Link
              key={type}
              to="/admin/items/new"
              search={{ type }}
              className="inline-flex min-h-12 items-center rounded-xl bg-ocean px-5 text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed"
            >
              New {type}
            </Link>
          ))}
        </div>
      </div>
      {items.length > 0 ? <ListFilters items={items} filters={filters} /> : null}
      {items.length > 0 ? (
        <p className="mt-3 text-[16px] text-ocean-muted">
          {reordering
            ? "Reorder this category with Move up and Move down, or drag the handle."
            : categoryId === undefined
              ? "Choose one category to reorder its items."
              : "Clear the other filters to reorder this category."}
        </p>
      ) : null}
      {items.length > 0 && visible.length > 0 ? (
        <p className="mt-3 text-[16px] font-semibold text-ink tabular-nums">
          {summarise(filtered, items.length)}
        </p>
      ) : null}
      {reorderError ? (
        <p role="alert" className="mt-3 text-[18px] font-semibold text-airmail-deep">
          {reorderError}
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {items.length === 0 ? (
        <p className="mt-6 text-[18px] text-ocean-muted">No items yet. Add the first gift.</p>
      ) : visible.length === 0 ? (
        <div className="mt-6 grid justify-items-start gap-2">
          <p className="text-[18px] text-ocean-muted">No items match these filters.</p>
          {hasAdminFilters(filters) ? (
            <Link
              to="/admin"
              search={{}}
              className="inline-flex min-h-12 items-center text-[18px] font-bold text-ocean underline"
            >
              Clear filters
            </Link>
          ) : null}
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-3">
          {visible.map((item, index) => (
            <li
              key={item.id}
              onDragOver={reordering ? (event) => event.preventDefault() : undefined}
              onDrop={
                reordering
                  ? (event) => {
                      event.preventDefault();
                      const from = dragFrom.current;
                      dragFrom.current = null;
                      if (from !== null) void move(from, index);
                    }
                  : undefined
              }
              className={`flex flex-col gap-3 rounded-[10px] p-3 sm:p-4 md:flex-row ${itemShell(item.status)}`}
            >
              {reordering ? (
                <div className="flex items-center gap-2 border-b border-current/20 pb-3 md:flex-col md:justify-center md:border-r md:border-b-0 md:pr-3 md:pb-0">
                  <span
                    draggable
                    aria-hidden="true"
                    title="Drag to reorder"
                    onDragStart={(event) => {
                      dragFrom.current = index;
                      const row = event.currentTarget.closest("li");
                      if (row) event.dataTransfer.setDragImage(row, 0, 0);
                      event.dataTransfer.effectAllowed = "move";
                    }}
                    className="hidden min-h-12 min-w-8 cursor-grab items-center justify-center text-ocean-muted md:flex"
                  >
                    <GripVertical className="size-6" />
                  </span>
                  <MoveButtons
                    id={item.id}
                    label={item.title}
                    isFirst={index === 0}
                    isLast={index === visible.length - 1}
                    onMove={(direction) =>
                      move(index, direction === "up" ? index - 1 : index + 1, direction)
                    }
                  />
                </div>
              ) : null}
              <ItemCard item={item}>
                <ItemActions item={item} onChanged={refresh} onDeleted={refresh} />
              </ItemCard>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
