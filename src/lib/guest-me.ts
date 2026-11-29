import { z } from "zod";

export const GuestMeSchema = z.object({
  name: z.string().nullable(),
  claimedItemIds: z.array(z.number().int()),
  fundItemIds: z.array(z.number().int()),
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
