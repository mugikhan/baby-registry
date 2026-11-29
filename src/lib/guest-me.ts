import { z } from "zod";

export const GuestMeSchema = z.object({
  name: z.string().nullable(),
  claimedItemIds: z.array(z.number().int()),
  fundItemIds: z.array(z.number().int()),
  pendingSuggestions: z.array(
    z.object({ id: z.number().int(), title: z.string(), createdAt: z.number().int() }),
  ),
  cashNote: z.string().optional(),
  emailEnabled: z.boolean(),
});

export type GuestMe = z.infer<typeof GuestMeSchema>;

/** Returns the guest's reserved gifts that the list still shows. */
export function yourGifts<T extends { kind: string; id: number }>(
  items: readonly T[],
  me: GuestMe,
): Array<T & { kind: "gift" }> {
  const claimed = new Set(me.claimedItemIds);
  return items.filter(
    (item): item is T & { kind: "gift" } => item.kind === "gift" && claimed.has(item.id),
  );
}

/** Returns the guest's chosen funds that the list still shows. */
export function yourFunds<T extends { kind: string; id: number }>(
  items: readonly T[],
  me: GuestMe,
): Array<T & { kind: "fund" }> {
  const chosen = new Set(me.fundItemIds);
  return items.filter(
    (item): item is T & { kind: "fund" } => item.kind === "fund" && chosen.has(item.id),
  );
}

/** Counts the published gifts and funds the guest holds. */
export function yourCount(items: readonly { kind: string; id: number }[], me: GuestMe): number {
  return yourGifts(items, me).length + yourFunds(items, me).length;
}
