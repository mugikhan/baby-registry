import { useCallback, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { EmailLinkButton } from "@/components/EmailLinkButton";
import { ItemPicture } from "@/components/ItemCard";
import { CancelDialog, type CancelState } from "@/components/CancelDialog";
import { ManageLinkButton } from "@/components/ManageLinkButton";
import { NameEditor } from "@/components/NameEditor";
import { RegistryHeader } from "@/components/RegistryHeader";
import { ReserveNotice } from "@/components/ReserveNotice";
import { SuggestButton } from "@/components/SuggestButton";
import { Button } from "@/components/ui/button";
import { fetchGuestList } from "@/lib/fetch-guest-list";
import { fetchGuestMe } from "@/lib/fetch-guest-me";
import type { GuestListFund, GuestListGift } from "@/lib/guest-list";
import { headingSubtitle } from "@/lib/home-page";
import { yourCount, yourFunds, yourGifts } from "@/lib/guest-me";
import type { Notice } from "@/lib/use-reserve-flow";
import { cancelClaim, withdrawFund } from "@/lib/your-gifts-api";

export const Route = createFileRoute("/your-gifts")({
  ssr: false,
  loader: async ({ location }) => {
    const returnTo = location.pathname + location.searchStr;
    const [list, me] = await Promise.all([fetchGuestList(returnTo), fetchGuestMe(returnTo)]);
    return { list, me };
  },
  component: YourGifts,
});

const backLink =
  "inline-flex min-h-12 items-center rounded-xl bg-ocean px-5 text-[18px] font-bold text-white hover:bg-ocean-hover active:bg-ocean-pressed";

function YourGifts() {
  const { list, me } = Route.useLoaderData();
  const router = useRouter();
  const [dialog, setDialog] = useState<CancelState>({ kind: "closed" });
  const [notice, setNotice] = useState<Notice | null>(null);

  const gifts = yourGifts(list.items, me);
  const funds = yourFunds(list.items, me);

  const signOut = useCallback(
    () => void router.navigate({ to: "/pin", search: { next: "/your-gifts" } }),
    [router],
  );
  const refresh = useCallback(() => void router.invalidate(), [router]);
  const closeDialog = useCallback(() => setDialog({ kind: "closed" }), []);
  const clearNotice = useCallback(() => setNotice(null), []);

  const confirmCancel = async (item: GuestListGift | GuestListFund) => {
    setDialog({ kind: "asking", item, saving: true, error: null });
    const outcome = await (item.kind === "fund" ? withdrawFund(item.id) : cancelClaim(item.id));
    if (outcome === "cancelled") {
      setDialog({ kind: "closed" });
      setNotice({
        tone: "ok",
        text: item.kind === "fund" ? "You're off the cash list" : "It's free for others again",
        id: Date.now(),
      });
      await router.invalidate();
    } else if (outcome === "signed-out") {
      setDialog({ kind: "closed" });
      signOut();
    } else {
      setDialog({
        kind: "asking",
        item,
        saving: false,
        error: "That did not work. Please try again.",
      });
    }
  };

  return (
    <>
      <div className="mx-auto max-w-[1120px] px-5 pb-12">
        <RegistryHeader
          title={list.title}
          subtitle={headingSubtitle(list.homePage.sections)}
          yoursCount={yourCount(list.items, me)}
        />
        <main className="mt-2 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-[24px] font-bold text-ink">Your gifts</h2>
            <Link
              to="/"
              search={{}}
              className="inline-flex min-h-12 items-center text-[16px] font-semibold text-ocean underline"
            >
              Back to the full list
            </Link>
          </div>
          {gifts.length + funds.length > 0 ? (
            <ul className="grid grid-cols-1 gap-3.5 min-[720px]:auto-rows-fr min-[720px]:grid-cols-2 min-[1100px]:grid-cols-3">
              {[...gifts, ...funds].map((item) => (
                <li key={item.id}>
                  <article className="flex h-full flex-col gap-3.5 rounded-[10px] bg-sand p-4 shadow-[0_1px_2px_rgb(15_76_110/0.25)]">
                    <div className="flex gap-3.5">
                      <ItemPicture
                        item={item}
                        category={list.categories.find((c) => c.id === item.categoryId)}
                      />
                      <div className="min-w-0">
                        <h3 className="line-clamp-2 text-[20px] leading-tight font-bold break-words text-ink">
                          {item.title}
                        </h3>
                        <p className="mt-1 line-clamp-3 text-[16px] break-words text-ocean-muted">
                          {item.note}
                        </p>
                        {item.kind === "fund" && me.cashNote ? (
                          <p className="mt-2 text-[16px] text-ink">{me.cashNote}</p>
                        ) : null}
                      </div>
                    </div>
                    <Button
                      type="button"
                      onClick={() =>
                        setDialog({ kind: "asking", item, saving: false, error: null })
                      }
                      className="mt-auto h-12 w-full rounded-xl border-2 border-ocean bg-transparent text-[18px] font-bold text-ocean hover:bg-sand-deep"
                    >
                      {item.kind === "fund"
                        ? "I'm not giving cash anymore"
                        : "I can't bring this anymore"}
                    </Button>
                  </article>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-[10px] bg-sand p-6">
              <h2 className="text-[20px] font-bold text-ink">You haven't picked a gift yet</h2>
              <p className="mt-1 text-[16px] text-ocean-muted">
                Gifts you reserve and funds you give to show up here.
              </p>
              <Link to="/" search={{}} className={`mt-4 ${backLink}`}>
                See the list
              </Link>
            </div>
          )}
          {list.suggestionsEnabled ? (
            <section aria-labelledby="suggestions-heading" className="flex flex-col gap-3">
              <h2 id="suggestions-heading" className="text-[24px] font-bold text-ink">
                Your suggestions
              </h2>
              {me.pendingSuggestions.length > 0 ? (
                <ul className="grid grid-cols-1 gap-3.5 min-[720px]:grid-cols-2 min-[1100px]:grid-cols-3">
                  {me.pendingSuggestions.map((suggestion) => (
                    <li
                      key={suggestion.id}
                      className="rounded-[10px] bg-sand p-4 shadow-[0_1px_2px_rgb(15_76_110/0.25)]"
                    >
                      <h3 className="text-[20px] leading-tight font-bold break-words text-ink">
                        {suggestion.title}
                      </h3>
                      <p className="mt-1 text-[16px] text-ocean-muted">
                        Waiting for the organisers
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[16px] text-ocean-muted">You haven't suggested a gift yet.</p>
              )}
              <div>
                <SuggestButton
                  categories={list.categories}
                  knownName={me.name}
                  onSent={refresh}
                  onSignedOut={signOut}
                />
              </div>
            </section>
          ) : null}
          {me.emailEnabled && yourCount(list.items, me) === 0 ? (
            <EmailLinkButton onSignedOut={signOut} />
          ) : null}
          {me.name === null ? null : (
            <>
              <NameEditor name={me.name} onRenamed={refresh} onSignedOut={signOut} />
              <ManageLinkButton />
            </>
          )}
        </main>
      </div>
      <CancelDialog
        state={dialog}
        onConfirm={(item) => void confirmCancel(item)}
        onClose={closeDialog}
      />
      <ReserveNotice notice={notice} onDone={clearNotice} />
    </>
  );
}
