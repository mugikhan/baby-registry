import { z } from "zod";

export const ACTIVITY_PAGE_SIZE = 50;

export const ActivityEntitySchema = z.enum([
  "item",
  "category",
  "claim",
  "cash_gift",
  "guest",
  "settings",
  "suggestion",
]);
export type ActivityEntity = z.infer<typeof ActivityEntitySchema>;

export const ActivityQuerySchema = z.object({
  entity: ActivityEntitySchema.optional(),
  before: z.coerce.number().int().positive().optional(),
});
export type ActivityQuery = z.infer<typeof ActivityQuerySchema>;

export const ActivityEntrySchema = z.object({
  id: z.number().int(),
  actorEmail: z.string(),
  action: z.string(),
  entity: ActivityEntitySchema,
  entityId: z.number().int(),
  subject: z.string().nullable(),
  diff: z.record(z.string(), z.unknown()),
  at: z.number().int(),
});
export type ActivityEntry = z.infer<typeof ActivityEntrySchema>;

export const ActivityPageSchema = z.object({
  entries: z.array(ActivityEntrySchema),
  nextBefore: z.number().int().nullable(),
});
export type ActivityPage = z.infer<typeof ActivityPageSchema>;

const ChangeSchema = z.tuple([z.unknown(), z.unknown()]);
const MAX_VALUE_LENGTH = 40;

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "none";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH)}…` : text;
}

function listChanges(diff: ActivityEntry["diff"]): string {
  const parts: string[] = [];
  for (const [field, change] of Object.entries(diff)) {
    const pair = ChangeSchema.safeParse(change);
    if (!pair.success) continue;
    parts.push(`${field} ${formatValue(pair.data[0])} → ${formatValue(pair.data[1])}`);
  }
  return parts.join(", ");
}

function pairValue(diff: ActivityEntry["diff"], field: string): string | undefined {
  const pair = ChangeSchema.safeParse(diff[field]);
  return pair.success && typeof pair.data[0] === "string" ? pair.data[0] : undefined;
}

function withChanges(sentence: string, diff: ActivityEntry["diff"]): string {
  const changes = listChanges(diff);
  return changes ? `${sentence}: ${changes}` : sentence;
}

/** Writes one plain sentence for an audit row. Unknown actions get a generic sentence. */
export function describeActivity(entry: ActivityEntry): string {
  const { diff } = entry;
  const subject = entry.subject ?? `${entry.entity} ${entry.entityId}`;
  switch (entry.action) {
    case "item.create":
      return `added ${subject}`;
    case "item.update":
    case "item.status":
      return withChanges(`changed ${subject}`, diff);
    case "item.duplicate":
      return `duplicated ${subject}`;
    case "item.delete":
      return `deleted ${subject}`;
    case "item.photo":
      return `changed the photo of ${subject}`;
    case "item.reorder":
      return `reordered the items in ${subject}`;
    case "category.create":
      return `added the category ${subject}`;
    case "category.update":
      return withChanges(`changed the category ${subject}`, diff);
    case "category.delete":
      return `deleted the category ${subject}`;
    case "category.reorder":
      return "reordered the categories";
    case "claim.release":
      return `released ${pairValue(diff, "item") ?? "a gift"} from ${pairValue(diff, "guest") ?? "a guest"}`;
    case "cash_gift.release":
      return `removed the cash gift from ${pairValue(diff, "guest") ?? "a guest"} to ${pairValue(diff, "item") ?? "a fund"}`;
    case "guest.link":
      return `made a manage link for ${subject}`;
    case "guests.anonymise":
      return "removed every guest's personal details";
    case "suggestion.approve":
      return `approved the suggestion ${subject}`;
    case "suggestion.reject":
      return `rejected the suggestion ${subject}`;
    case "settings.update":
      return "changed the page text";
    case "settings.pin":
      return "changed the family PIN";
    default:
      return `made a change (${entry.action})`;
  }
}

const SA_TIME_ZONE = "Africa/Johannesburg";

/** Formats a time as YYYY-MM-DD HH:mm in South African time. */
export function formatSaDateTime(epochMs: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(epochMs));
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}`;
}
