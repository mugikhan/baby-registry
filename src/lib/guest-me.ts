import { z } from "zod";

export const GuestMeSchema = z.object({
  name: z.string().nullable(),
  claimedItemIds: z.array(z.number().int()),
  fundItemIds: z.array(z.number().int()),
});

export type GuestMe = z.infer<typeof GuestMeSchema>;
