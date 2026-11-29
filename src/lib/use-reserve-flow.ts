import { useCallback, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { postGiveCash } from "./give-cash";
import type { GuestListFund, GuestListGift } from "./guest-list";
import type { GuestMe } from "./guest-me";
import { renameGuest } from "./your-gifts-api";
import { postReserve, type ReserveOutcome } from "./reserve-gift";

export type SheetState =
  | { kind: "closed" }
  | { kind: "asking"; item: GuestListGift; saving: boolean; error: string | null }
  | { kind: "done"; item: GuestListGift }
  | { kind: "lost"; item: GuestListGift }
  | { kind: "giving"; item: GuestListFund; saving: boolean; error: string | null }
  | { kind: "gave"; item: GuestListFund; cashNote: string };

export type FundForm = { name: string; email: string; message: string; confirm: boolean };
export type GiftForm = { name: string; email: string; confirm: boolean };

export type Notice = { tone: "ok" | "problem"; text: string; id: number };

const PROBLEM_TEXT = "That did not work. Please try again.";
const TAKEN_TEXT = "Someone just took this";

export function useReserveFlow(me: GuestMe) {
  const router = useRouter();
  const [sheet, setSheet] = useState<SheetState>({ kind: "closed" });
  const [justTaken, setJustTaken] = useState<ReadonlySet<number>>(new Set());
  const [notice, setNotice] = useState<Notice | null>(null);

  const refresh = useCallback(() => void router.invalidate(), [router]);

  const run = useCallback(
    async (item: GuestListGift, form?: GiftForm): Promise<ReserveOutcome> => {
      const outcome = await postReserve({
        itemId: item.id,
        name: form?.name,
        email: form?.email,
        confirm: form?.confirm,
      });
      if (outcome.kind === "reserved") {
        setJustTaken((ids) => new Set(ids).add(item.id));
        refresh();
      } else if (
        outcome.kind === "taken" ||
        outcome.kind === "failed" ||
        outcome.kind === "invalid"
      ) {
        refresh();
      } else {
        void router.navigate({ to: "/pin", search: { next: "/" } });
      }
      return outcome;
    },
    [refresh, router],
  );

  const reserve = useCallback(
    async (item: GuestListGift) => {
      if (me.name === null) {
        setSheet({ kind: "asking", item, saving: false, error: null });
        return;
      }
      const outcome = await run(item);
      const id = Date.now();
      if (outcome.kind === "reserved") setNotice({ tone: "ok", text: "It's reserved for you", id });
      else if (outcome.kind === "taken") setNotice({ tone: "problem", text: TAKEN_TEXT, id });
      else if (outcome.kind === "failed") setNotice({ tone: "problem", text: PROBLEM_TEXT, id });
    },
    [me.name, run],
  );

  const submitName = useCallback(
    async (item: GuestListGift, form: GiftForm) => {
      setSheet({ kind: "asking", item, saving: true, error: null });
      const outcome = await run(item, form);
      if (outcome.kind === "reserved") setSheet({ kind: "done", item });
      else if (outcome.kind === "taken") setSheet({ kind: "lost", item });
      else if (outcome.kind === "invalid") {
        setSheet({ kind: "asking", item, saving: false, error: outcome.message });
      } else if (outcome.kind === "failed") {
        setSheet({ kind: "asking", item, saving: false, error: PROBLEM_TEXT });
      } else setSheet({ kind: "closed" });
    },
    [run],
  );

  const giveCash = useCallback(
    (item: GuestListFund) => setSheet({ kind: "giving", item, saving: false, error: null }),
    [],
  );

  const submitFund = useCallback(
    async (item: GuestListFund, form: FundForm) => {
      const fail = (error: string) => setSheet({ kind: "giving", item, saving: false, error });
      setSheet({ kind: "giving", item, saving: true, error: null });
      if (me.name !== null && form.name !== me.name) {
        const renamed = await renameGuest(form.name);
        if (renamed === "signed-out") {
          setSheet({ kind: "closed" });
          void router.navigate({ to: "/pin", search: { next: "/" } });
          return;
        }
        if (renamed === "failed") return fail(PROBLEM_TEXT);
      }
      const outcome = await postGiveCash({
        itemId: item.id,
        name: form.name,
        email: form.email,
        message: form.message,
        confirm: form.confirm,
      });
      if (outcome.kind === "given") {
        setSheet({ kind: "gave", item, cashNote: outcome.cashNote });
        refresh();
      } else if (outcome.kind === "invalid") fail(outcome.message);
      else if (outcome.kind === "gone") {
        setSheet({ kind: "closed" });
        setNotice({ tone: "problem", text: "That fund is no longer open", id: Date.now() });
        refresh();
      } else if (outcome.kind === "signed-out") {
        setSheet({ kind: "closed" });
        void router.navigate({ to: "/pin", search: { next: "/" } });
      } else fail(PROBLEM_TEXT);
    },
    [me.name, refresh, router],
  );

  const closeSheet = useCallback(() => setSheet({ kind: "closed" }), []);
  const clearNotice = useCallback(() => setNotice(null), []);

  return {
    sheet,
    justTaken,
    notice,
    reserve,
    submitName,
    giveCash,
    submitFund,
    closeSheet,
    clearNotice,
  };
}
