import { z } from "zod";

export const DEFAULT_SUBTITLE = "Baby Khan’s baby shower · 30 Jan 2027";
export const MAX_TEXT_BLOCKS = 5;

const id = z.string().min(1).max(40);

const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date such as 2027-03-14")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  }, "Enter a real date");

const HeadingSectionSchema = z.strictObject({
  id,
  kind: z.literal("heading"),
  visible: z.boolean(),
  subtitle: z.string().trim().max(120, "Use 120 characters or fewer"),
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
    { id: "heading", kind: "heading", visible: true, subtitle: DEFAULT_SUBTITLE },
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

/** Returns the heading subtitle, or the default when the heading section is missing. */
export function headingSubtitle(sections: readonly HomeSection[]): string {
  const heading = sections.find((section) => section.kind === "heading");
  return heading?.subtitle ?? DEFAULT_SUBTITLE;
}

/** Drops the suggest section when the feature flag is off. */
export function withoutSuggest(page: HomePage): GuestHomePage {
  return { sections: page.sections.filter((section) => section.kind !== "suggest") };
}
