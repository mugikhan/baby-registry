import { z } from "zod";

const title = z.string().trim().min(1, "Enter a heading").max(60, "Use 60 characters or fewer");
const welcome = z.string().trim().max(500, "Use 500 characters or fewer");
const cashNote = z.string().trim().max(500, "Use 500 characters or fewer");

export const SettingsUpdateSchema = z.strictObject({
  title: title.optional(),
  welcome: welcome.optional(),
  cashNote: cashNote.optional(),
});
export type SettingsUpdate = z.infer<typeof SettingsUpdateSchema>;

export const AdminSettingsSchema = z.object({
  title: z.string(),
  welcome: z.string(),
  cashNote: z.string(),
});
export type AdminSettings = z.infer<typeof AdminSettingsSchema>;

export const AdminSettingsResponseSchema = z.object({ settings: AdminSettingsSchema });

const pinDigits = z.string().regex(/^\d{4}$/, "Use exactly 4 digits");

export const PinChangeSchema = z
  .strictObject({ pin: pinDigits, confirm: z.string() })
  .refine((value) => value.pin === value.confirm, {
    path: ["confirm"],
    error: "The two PINs do not match",
  });
export type PinChange = z.infer<typeof PinChangeSchema>;
