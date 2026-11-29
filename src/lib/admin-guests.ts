import { z } from "zod";
import { ItemStatusSchema } from "./admin-items";

export const AdminChoiceSchema = z.object({
  id: z.number().int(),
  itemId: z.number().int(),
  itemTitle: z.string(),
  itemStatus: ItemStatusSchema,
  note: z.string().nullable(),
  createdAt: z.number().int(),
});
export type AdminChoice = z.infer<typeof AdminChoiceSchema>;

export const AdminGuestSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  email: z.string().nullable(),
  claims: z.array(AdminChoiceSchema),
  cashGifts: z.array(AdminChoiceSchema),
});
export type AdminGuest = z.infer<typeof AdminGuestSchema>;

export const AdminGuestListSchema = z.object({ guests: z.array(AdminGuestSchema) });

export const GuestQuerySchema = z.string().trim().max(80);

export const AdminLinkResponseSchema = z.object({ url: z.url() });

const SA_TIME_ZONE = "Africa/Johannesburg";

/** Formats a time as YYYY-MM-DD in South African time. */
export function formatSaDate(epochMs: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(epochMs));
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
