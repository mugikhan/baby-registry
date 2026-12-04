import { describe, expect, it } from "vitest";
import {
  DEFAULT_HOME_PAGE,
  DEFAULT_HOME_PAGE_JSON,
  DEFAULT_SUBTITLE,
  HomePageSchema,
  daysToGo,
  formatDueDate,
  formatEventDate,
  formatPostmarkDate,
  headingLine,
  parseHomePage,
  weeksToGo,
} from "@/lib/home-page";
import { addTextBlock, moveSection } from "@/lib/home-page-editor";

describe("parseHomePage", () => {
  it("reads the default layout back", () => {
    expect(parseHomePage(DEFAULT_HOME_PAGE_JSON)).toEqual(DEFAULT_HOME_PAGE);
    expect(DEFAULT_HOME_PAGE.sections[0]).toMatchObject({ subtitle: DEFAULT_SUBTITLE });
  });

  it("falls back to the default for bad JSON or a bad shape", () => {
    expect(parseHomePage("{not json")).toEqual(DEFAULT_HOME_PAGE);
    expect(parseHomePage("")).toEqual(DEFAULT_HOME_PAGE);
    expect(parseHomePage('{"sections":[{"kind":"nope"}]}')).toEqual(DEFAULT_HOME_PAGE);
  });
});

describe("HomePageSchema", () => {
  const [heading, welcome, due, list, suggest] = DEFAULT_HOME_PAGE.sections;

  it("fills the due label and note defaults", () => {
    const parsed = HomePageSchema.parse({
      sections: [
        heading,
        welcome,
        { id: "due", kind: "due", visible: true, date: null },
        list,
        suggest,
      ],
    });
    expect(parsed.sections[2]).toMatchObject({ label: "Due on", note: "" });
  });

  it("rejects a duplicate kind", () => {
    const result = HomePageSchema.safeParse({
      sections: [heading, welcome, due, list, suggest, { ...welcome, id: "welcome-2" }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects a missing section and a duplicate id", () => {
    expect(HomePageSchema.safeParse({ sections: [heading, welcome, due, list] }).success).toBe(
      false,
    );
    expect(
      HomePageSchema.safeParse({
        sections: [heading, welcome, due, list, { ...suggest, id: "list" }],
      }).success,
    ).toBe(false);
  });

  it("allows five text blocks and refuses six", () => {
    const block = (n: number) => ({
      id: `t${n}`,
      kind: "text",
      visible: true,
      heading: "",
      body: "",
    });
    const base = [heading, welcome, due, list, suggest];
    const five = [1, 2, 3, 4, 5].map(block);
    expect(HomePageSchema.safeParse({ sections: [...base, ...five] }).success).toBe(true);
    expect(HomePageSchema.safeParse({ sections: [...base, ...five, block(6)] }).success).toBe(
      false,
    );
  });

  it("checks the date, the subtitle length and a hidden list", () => {
    const withDue = (patch: object) => ({
      sections: [heading, welcome, { ...due, ...patch }, list, suggest],
    });
    expect(HomePageSchema.safeParse(withDue({ date: "2027-03-14" })).success).toBe(true);
    expect(HomePageSchema.safeParse(withDue({ date: "2027-02-30" })).success).toBe(false);
    expect(HomePageSchema.safeParse(withDue({ date: "14/03/2027" })).success).toBe(false);
    expect(
      HomePageSchema.safeParse({
        sections: [{ ...heading, subtitle: "a".repeat(121) }, welcome, due, list, suggest],
      }).success,
    ).toBe(false);
    expect(
      HomePageSchema.safeParse({
        sections: [heading, welcome, due, { ...list, visible: false }, suggest],
      }).success,
    ).toBe(false);
  });
});

describe("due date helpers", () => {
  const now = new Date(2027, 0, 1);

  it("formats the date", () => {
    expect(formatDueDate("2027-03-14")).toBe("14 March 2027");
  });

  it("counts whole weeks", () => {
    expect(weeksToGo("2027-03-14", now)).toBe("10 weeks to go");
    expect(weeksToGo("2027-01-08", now)).toBe("1 week to go");
  });

  it("says any day now under a week and after the date", () => {
    expect(weeksToGo("2027-01-07", now)).toBe("Any day now");
    expect(weeksToGo("2026-12-01", now)).toBe("Any day now");
  });
});

describe("envelope date helpers", () => {
  const now = new Date(2027, 0, 1, 15, 30);

  it("formats the event and postmark dates", () => {
    expect(formatEventDate("2027-01-30")).toBe("Saturday, 30 January 2027");
    expect(formatPostmarkDate("2027-01-30")).toBe("30 JAN 27");
  });

  it("counts days to go", () => {
    expect(daysToGo("2027-01-01", now)).toBe("Today");
    expect(daysToGo("2027-01-02", now)).toBe("Tomorrow");
    expect(daysToGo("2027-01-30", now)).toBe("29 days to go");
  });

  it("gives null for a past date", () => {
    expect(daysToGo("2026-12-31", now)).toBeNull();
  });
});

describe("headingLine", () => {
  const withHeading = (subtitle: string, date: string | null) =>
    DEFAULT_HOME_PAGE.sections.map((section) =>
      section.kind === "heading" ? { ...section, subtitle, date } : section,
    );

  it("adds the short date when one is set", () => {
    expect(headingLine(DEFAULT_HOME_PAGE.sections)).toBe("Baby Khan’s baby shower · 30 Jan 2027");
  });

  it("gives the subtitle alone without a date", () => {
    expect(headingLine(withHeading("Hello", null))).toBe("Hello");
  });

  it("gives the date alone for an empty subtitle", () => {
    expect(headingLine(withHeading("", "2027-01-30"))).toBe("30 Jan 2027");
  });
});

describe("old stored headings", () => {
  it("parse with the new field defaults", () => {
    const page = parseHomePage(
      JSON.stringify({
        sections: DEFAULT_HOME_PAGE.sections.map((section) =>
          section.kind === "heading"
            ? { id: "heading", kind: "heading", visible: true, subtitle: "Hi" }
            : section,
        ),
      }),
    );
    expect(page.sections[0]).toMatchObject({
      eyebrow: "Par avion · with love",
      subtitle: "Hi",
      date: null,
      motion: true,
      stamp: { kind: "emoji", emoji: "🍼" },
    });
  });
});

describe("layout editing", () => {
  const ids = (sections: readonly { id: string }[]) => sections.map((section) => section.id);

  it("moves a section and skips a section that is not shown", () => {
    const all = () => true;
    expect(ids(moveSection(DEFAULT_HOME_PAGE.sections, "list", "up", all))).toEqual([
      "heading",
      "welcome",
      "list",
      "due",
      "suggest",
    ]);
    const noSuggest = (section: { kind: string }) => section.kind !== "suggest";
    expect(ids(moveSection(DEFAULT_HOME_PAGE.sections, "list", "down", noSuggest))).toEqual(
      ids(DEFAULT_HOME_PAGE.sections),
    );
  });

  it("adds text blocks up to the limit", () => {
    let sections = [...DEFAULT_HOME_PAGE.sections];
    for (let n = 0; n < 7; n += 1) sections = addTextBlock(sections, `t${n}`);
    expect(sections.filter((section) => section.kind === "text")).toHaveLength(5);
  });
});
