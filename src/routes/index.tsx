import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { DriftingSky } from "@/components/DriftingSky";
import { ItemCard } from "@/components/ItemCard";
import { ListControls } from "@/components/ListControls";
import { ListSkeleton } from "@/components/ListSkeleton";
import { HomeSections } from "@/components/home/HomeSections";
import { YourGiftsPill } from "@/components/RegistryHeader";
import { ReserveNotice } from "@/components/ReserveNotice";
import { ReserveSheet } from "@/components/ReserveSheet";
import { SuggestButton } from "@/components/SuggestButton";
import { fetchGuestList } from "@/lib/fetch-guest-list";
import { fetchGuestMe } from "@/lib/fetch-guest-me";
import { yourCount } from "@/lib/guest-me";
import { filterGuestList, GuestListFiltersSchema } from "@/lib/list-filters";
import { useListFreshness } from "@/lib/use-list-freshness";
import { useReserveFlow } from "@/lib/use-reserve-flow";

export const Route = createFileRoute("/")({
  ssr: false,
  validateSearch: GuestListFiltersSchema,
  loader: async ({ location }) => {
    const returnTo = location.pathname + location.searchStr;
    const [list, me] = await Promise.all([fetchGuestList(returnTo), fetchGuestMe(returnTo)]);
    return { list, me };
  },
  pendingComponent: ListSkeleton,
  pendingMs: 0,
  component: Home,
});

function Home() {
  const { list, me } = Route.useLoaderData();
  const filters = Route.useSearch();
  useListFreshness();
  const router = useRouter();
  const flow = useReserveFlow(me);
  const yoursIds = new Set([...me.claimedItemIds, ...me.fundItemIds]);
  const yoursCount = yourCount(list.items, me);

  const shown = filterGuestList(list, filters);

  const listSlot =
    list.items.length === 0 ? (
      <div className="rounded-[10px] bg-sand p-6">
        <h2 className="text-[20px] font-bold text-ink">Our list is coming soon</h2>
        <p className="mt-1 text-[16px] text-ocean-muted">
          We’re still adding gifts. Please check back soon.
        </p>
      </div>
    ) : (
      <>
        <ListControls list={list} filters={filters} />
        <div className="mt-5">
          <p role="status" className="sr-only">
            {shown.length} {shown.length === 1 ? "item" : "items"} shown
          </p>
          {shown.length > 0 ? (
            <ul className="grid grid-cols-1 gap-3.5 min-[720px]:auto-rows-fr min-[720px]:grid-cols-2 min-[1100px]:grid-cols-3">
              {shown.map((item) => (
                <li key={item.id}>
                  <ItemCard
                    item={item}
                    category={list.categories.find((c) => c.id === item.categoryId)}
                    yours={yoursIds.has(item.id)}
                    justTaken={flow.justTaken.has(item.id)}
                    onReserve={
                      item.kind === "gift"
                        ? () => void flow.reserve(item)
                        : () => flow.giveCash(item)
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-[10px] bg-sand p-6">
              <h2 className="text-[20px] font-bold text-ink">Nothing here right now</h2>
              <p className="mt-1 text-[16px] text-ocean-muted">
                Nothing on the list fits that choice. Show the whole list to see more.
              </p>
              <Link
                to="/"
                search={{}}
                className="mt-4 inline-flex min-h-12 items-center rounded-xl bg-ocean px-5 text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed"
              >
                Show everything
              </Link>
            </div>
          )}
        </div>
      </>
    );

  const suggestSlot = (
    <section
      aria-labelledby="suggest-heading"
      className="flex flex-col gap-3 rounded-[10px] bg-sand p-5"
    >
      <h2 id="suggest-heading" className="text-[20px] font-bold text-ink">
        Know a gift we missed?
      </h2>
      <SuggestButton
        categories={list.categories}
        knownName={me.name}
        onSent={() => void router.invalidate()}
        onSignedOut={() => void router.navigate({ to: "/pin", search: { next: "/" } })}
      />
    </section>
  );

  return (
    <>
      <DriftingSky />
      <div className="mx-auto max-w-[1120px] px-5 pb-12">
        <div className="flex justify-end pt-4 min-[720px]:pt-6">
          <YourGiftsPill yoursCount={yoursCount} />
        </div>
        <main>
          <HomeSections
            sections={list.homePage.sections}
            title={list.title}
            welcome={list.welcome}
            suggestionsEnabled={list.suggestionsEnabled}
            list={listSlot}
            suggest={suggestSlot}
          />
        </main>
      </div>
      <ReserveSheet
        sheet={flow.sheet}
        knownName={me.name}
        emailEnabled={me.emailEnabled}
        onSubmitFund={(item, form) => void flow.submitFund(item, form)}
        onSubmit={(item, form) => void flow.submitName(item, form)}
        onClose={flow.closeSheet}
      />
      <ReserveNotice notice={flow.notice} onDone={flow.clearNotice} />
    </>
  );
}
