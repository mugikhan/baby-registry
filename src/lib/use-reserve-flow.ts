import { useCallback, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import type { GuestListGift } from "./guest-list";
import type { GuestMe } from "./guest-me";
import { postReserve, type ReserveOutcome } from "./reserve-gift";

export type SheetState =
  | { kind: "closed" }
  | { kind: "asking"; item: GuestListGift; saving: boolean; error: string | null }
  | { kind: "done"; item: GuestListGift }
  | { kind: "lost"; item: GuestListGift };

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
    async (item: GuestListGift, name?: string): Promise<ReserveOutcome> => {
      const outcome = await postReserve({ itemId: item.id, name });
      if (outcome.kind === "reserved") {
        setJustTaken((ids) => new Set(ids).add(item.id));
        refresh();
      } else if (outcome.kind === "taken" || outcome.kind === "failed") {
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
    async (item: GuestListGift, name: string) => {
      setSheet({ kind: "asking", item, saving: true, error: null });
      const outcome = await run(item, name);
      if (outcome.kind === "reserved") setSheet({ kind: "done", item });
      else if (outcome.kind === "taken") setSheet({ kind: "lost", item });
      else if (outcome.kind === "failed") {
        setSheet({ kind: "asking", item, saving: false, error: PROBLEM_TEXT });
      } else setSheet({ kind: "closed" });
    },
    [run],
  );

  const closeSheet = useCallback(() => setSheet({ kind: "closed" }), []);
  const clearNotice = useCallback(() => setNotice(null), []);

  return { sheet, justTaken, notice, reserve, submitName, closeSheet, clearNotice };
}
