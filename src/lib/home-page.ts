import { z } from "zod";
import { PhotoKeySchema } from "./photo";

export const DEFAULT_SUBTITLE = "Baby Khan’s baby shower";
export const DEFAULT_EYEBROW = "Par avion · with love";
export const DEFAULT_EVENT_DATE = "2027-01-30";
export const DEFAULT_STAMP_EMOJI = "🍼";
export const MAX_TEXT_BLOCKS = 5;

const id = z.string().min(1).max(40);

const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date such as 2027-03-14")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  }, "Enter a real date");

export const StampSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("emoji"),
    emoji: z.string().trim().min(1, "Pick an emoji").max(16, "Use one emoji"),
  }),
  z.strictObject({ kind: z.literal("photo"), key: PhotoKeySchema }),
]);
export type Stamp = z.infer<typeof StampSchema>;

const HeadingSectionSchema = z.strictObject({
  id,
  kind: z.literal("heading"),
  visible: z.boolean(),
  eyebrow: z.string().trim().max(40, "Use 40 characters or fewer").default(DEFAULT_EYEBROW),
  subtitle: z.string().trim().max(120, "Use 120 characters or fewer"),
  date: IsoDateSchema.nullable().default(null),
  stamp: StampSchema.default({ kind: "emoji", emoji: DEFAULT_STAMP_EMOJI }),
  motion: z.boolean().default(true),
});

const WelcomeSectionSchema = z.strictObject({
  id,
  kind: z.literal("welcome"),
  visible: z.boolean(),
});

const DueSectionSchema = z.strictObject({
  id,
  kind: z.literal("due"),
  visible: z.boolean(),
  label: z.string().trim().max(40, "Use 40 characters or fewer").default("Due on"),
  date: IsoDateSchema.nullable(),
  note: z.string().trim().max(280, "Use 280 characters or fewer").default(""),
});

const ListSectionSchema = z.strictObject({
  id,
  kind: z.literal("list"),
  visible: z.literal(true),
});

const TextSectionSchema = z.strictObject({
  id,
  kind: z.literal("text"),
  visible: z.boolean(),
  heading: z.string().trim().max(80, "Use 80 characters or fewer"),
  body: z.string().trim().max(1000, "Use 1000 characters or fewer"),
});

const SuggestSectionSchema = z.strictObject({
  id,
  kind: z.literal("suggest"),
  visible: z.boolean(),
});

export const HomeSectionSchema = z.discriminatedUnion("kind", [
  HeadingSectionSchema,
  WelcomeSectionSchema,
  DueSectionSchema,
  ListSectionSchema,
  TextSectionSchema,
  SuggestSectionSchema,
]);

export type HomeSection = z.infer<typeof HomeSectionSchema>;
export type HomeSectionKind = HomeSection["kind"];
export type DueSection = Extract<HomeSection, { kind: "due" }>;
export type TextSection = Extract<HomeSection, { kind: "text" }>;
export type HeadingSection = Extract<HomeSection, { kind: "heading" }>;

const SINGLE_KINDS = ["heading", "welcome", "due", "list", "suggest"] as const;

export const HomePageSchema = z
  .strictObject({ sections: z.array(HomeSectionSchema).max(SINGLE_KINDS.length + MAX_TEXT_BLOCKS) })
  .superRefine((page, context) => {
    const ids = new Set<string>();
    for (const [index, section] of page.sections.entries()) {
      if (ids.has(section.id)) {
        context.addIssue({
          code: "custom",
          path: ["sections", index, "id"],
          message: "Every section needs its own id",
        });
      }
      ids.add(section.id);
    }
    for (const kind of SINGLE_KINDS) {
      if (page.sections.filter((section) => section.kind === kind).length !== 1) {
        context.addIssue({
          code: "custom",
          path: ["sections"],
          message: `Use exactly one ${kind} section`,
        });
      }
    }
    if (page.sections.filter((section) => section.kind === "text").length > MAX_TEXT_BLOCKS) {
      context.addIssue({
        code: "custom",
        path: ["sections"],
        message: `Use ${MAX_TEXT_BLOCKS} text blocks or fewer`,
      });
    }
  });

export type HomePage = z.infer<typeof HomePageSchema>;

/** The guest page gets a layout without the sections that are switched off, so it skips the count rules. */
export const GuestHomePageSchema = z.object({ sections: z.array(HomeSectionSchema) });
export type GuestHomePage = z.infer<typeof GuestHomePageSchema>;

export const DEFAULT_HOME_PAGE: HomePage = {
  sections: [
    {
      id: "heading",
      kind: "heading",
      visible: true,
      eyebrow: DEFAULT_EYEBROW,
      subtitle: DEFAULT_SUBTITLE,
      date: DEFAULT_EVENT_DATE,
      stamp: { kind: "emoji", emoji: DEFAULT_STAMP_EMOJI },
      motion: true,
    },
    { id: "welcome", kind: "welcome", visible: true },
    { id: "due", kind: "due", visible: false, label: "Due on", date: null, note: "" },
    { id: "list", kind: "list", visible: true },
    { id: "suggest", kind: "suggest", visible: true },
  ],
};

export const DEFAULT_HOME_PAGE_JSON = JSON.stringify(DEFAULT_HOME_PAGE);

/** Reads a stored layout. A bad row gives the default layout, so the guest page never breaks. */
export function parseHomePage(raw: string): HomePage {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return DEFAULT_HOME_PAGE;
  }
  const parsed = HomePageSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_HOME_PAGE;
}

const DAY_MS = 86_400_000;

/** Formats a YYYY-MM-DD date as "14 March 2027". */
export function formatDueDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** Counts whole weeks from today to the due date. Under a week, or past, reads "Any day now". */
export function weeksToGo(date: string, now: Date): string {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.floor((Date.parse(`${date}T00:00:00Z`) - today) / DAY_MS);
  if (days < 7) return "Any day now";
  const weeks = Math.floor(days / 7);
  return weeks === 1 ? "1 week to go" : `${weeks} weeks to go`;
}

/** Formats a YYYY-MM-DD date as "Saturday, 30 January 2027". */
export function formatEventDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** Formats a YYYY-MM-DD date as the postmark's "30 JAN 27". */
export function formatPostmarkDate(date: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "2-digit",
  }).formatToParts(new Date(`${date}T00:00:00Z`));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("day")} ${part("month").slice(0, 3).toUpperCase()} ${part("year")}`;
}

/** Counts calendar days from today to the event. Past events give null. */
export function daysToGo(date: string, now: Date): string | null {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - today) / DAY_MS);
  if (days < 0) return null;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `${days} days to go`;
}

/** Returns the heading subtitle, or the default when the heading section is missing. */
export function headingSubtitle(sections: readonly HomeSection[]): string {
  const heading = sections.find((section) => section.kind === "heading");
  return heading?.subtitle ?? DEFAULT_SUBTITLE;
}

/** Returns the subtitle with the short event date, such as "Baby Khan’s baby shower · 30 Jan 2027". */
export function headingLine(sections: readonly HomeSection[]): string {
  const heading = sections.find((section) => section.kind === "heading");
  if (!heading) return DEFAULT_SUBTITLE;
  if (heading.date === null) return heading.subtitle;
  const short = formatShortDate(heading.date);
  return heading.subtitle ? `${heading.subtitle} · ${short}` : short;
}

/** Formats a YYYY-MM-DD date as "30 Jan 2027". */
export function formatShortDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** Returns the shower date from the heading section, or null when none is set. */
export function eventDate(sections: readonly HomeSection[]): string | null {
  const heading = sections.find((section) => section.kind === "heading");
  return heading?.kind === "heading" ? heading.date : null;
}

/** Drops the suggest section when the feature flag is off. */
export function withoutSuggest(page: HomePage): GuestHomePage {
  return { sections: page.sections.filter((section) => section.kind !== "suggest") };
}
