import { z } from "zod";

export const DELETE_AFTER_MS = Date.parse("2027-04-30T00:00:00+02:00");
export const DELETE_AFTER_LABEL = "30 Apr 2027";

export const AnonymiseRequestSchema = z.strictObject({ confirm: z.literal("DELETE") });

export const AnonymiseCountsSchema = z.object({
  guests: z.number().int(),
  devices: z.number().int(),
  links: z.number().int(),
  emails: z.number().int(),
});
export type AnonymiseCounts = z.infer<typeof AnonymiseCountsSchema>;

export const AnonymiseResponseSchema = z.object({ counts: AnonymiseCountsSchema });
