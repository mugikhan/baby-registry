import { z } from "zod";
import type { FieldErrors } from "./admin-items";
import { HomePageSchema } from "./home-page";

const title = z.string().trim().min(1, "Enter a heading").max(60, "Use 60 characters or fewer");
const welcome = z.string().trim().max(500, "Use 500 characters or fewer");
const cashNote = z.string().trim().max(500, "Use 500 characters or fewer");

export const SettingsUpdateSchema = z.strictObject({
  title: title.optional(),
  welcome: welcome.optional(),
  cashNote: cashNote.optional(),
  homePage: HomePageSchema.optional(),
});
export type SettingsUpdate = z.infer<typeof SettingsUpdateSchema>;

export const AdminSettingsSchema = z.object({
  title: z.string(),
  welcome: z.string(),
  cashNote: z.string(),
  homePage: HomePageSchema,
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

/** Keys section problems as `sections.<index>.<field>`, and every other problem by its first path part. */
export function settingsFieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const [first, second, index, field] = issue.path;
    if (first === "homePage" && second === "sections" && typeof index === "number") {
      errors[`sections.${index}.${String(field ?? "section")}`] ??= issue.message;
    } else if (issue.code === "unrecognized_keys") {
      for (const key of issue.keys) errors[key] ??= "This field is not allowed";
    } else {
      errors[issue.path.length > 0 ? String(first) : "form"] ??= issue.message;
    }
  }
  return errors;
}
