import { z } from "zod";

export const SuggestionStatusSchema = z.enum(["pending", "approved", "rejected"]);
export type SuggestionStatus = z.infer<typeof SuggestionStatusSchema>;

export const SuggestionQuerySchema = SuggestionStatusSchema.catch("pending");

export const AdminSuggestionSchema = z.object({
  id: z.number().int(),
  guestName: z.string(),
  title: z.string(),
  link: z.string().nullable(),
  categoryId: z.number().int().nullable(),
  categoryName: z.string().nullable(),
  note: z.string(),
  status: SuggestionStatusSchema,
  createdAt: z.number().int(),
});
export type AdminSuggestion = z.infer<typeof AdminSuggestionSchema>;

export const AdminSuggestionListSchema = z.object({ suggestions: z.array(AdminSuggestionSchema) });

export const ApproveResponseSchema = z.object({ itemId: z.number().int().positive() });
