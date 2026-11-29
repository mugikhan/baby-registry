import { describe, expect, it } from "vitest";
import {
  findMatches,
  normaliseLink,
  normaliseTitle,
  titlesMatch,
  type Candidate,
} from "@/lib/suggestion-match";

function candidate(title: string, extra: Partial<Candidate> = {}): Candidate {
  return {
    title,
    titleNorm: normaliseTitle(title),
    linkNorm: null,
    kind: "item",
    visible: true,
    ...extra,
  };
}

describe("normaliseTitle", () => {
  it("lowercases, drops punctuation and plural s", () => {
    expect(normaliseTitle("Hooded Towels!")).toBe("hooded towel");
  });

  it("strips accents and collapses spaces", () => {
    expect(normaliseTitle("  Crème   brûlée  set ")).toBe("creme brulee set");
  });

  it("keeps digits and turns symbols into spaces", () => {
    expect(normaliseTitle("Out & about, 2-in-1")).toBe("out about 2 in 1");
  });

  it("returns an empty string for punctuation only", () => {
    expect(normaliseTitle("!!!")).toBe("");
  });
});

describe("normaliseLink", () => {
  it("drops www, trailing slash, query and fragment", () => {
    expect(normaliseLink("https://WWW.Example.com/Cot/?ref=1#top")).toBe("example.com/Cot");
  });

  it("returns the bare host for a root path", () => {
    expect(normaliseLink("https://example.com/")).toBe("example.com");
  });

  it("returns null for text that is not a URL", () => {
    expect(normaliseLink("not a link")).toBeNull();
  });
});

describe("titlesMatch", () => {
  it("matches equal titles", () => {
    expect(titlesMatch("cot", "cot")).toBe(true);
  });

  it("matches a contained title of 4 or more characters", () => {
    expect(titlesMatch("towel", "hooded towel")).toBe(true);
    expect(titlesMatch("hooded towel set", "towel")).toBe(true);
  });

  it("ignores a contained title under 4 characters", () => {
    expect(titlesMatch("cot", "travel cot")).toBe(false);
  });

  it("never matches an empty title", () => {
    expect(titlesMatch("", "")).toBe(false);
  });
});

describe("findMatches", () => {
  it("finds Hooded towels from towel", () => {
    const result = findMatches({
      title: "towel",
      candidates: [candidate("Hooded towels"), candidate("Night light")],
    });
    expect(result).toEqual({
      duplicate: true,
      matches: [{ title: "Hooded towels", kind: "item" }],
    });
  });

  it("matches on the link alone", () => {
    const result = findMatches({
      title: "Something else",
      link: "https://www.example.com/swaddle/",
      candidates: [candidate("Swaddle blankets", { linkNorm: "example.com/swaddle" })],
    });
    expect(result.duplicate).toBe(true);
  });

  it("blocks on a hidden candidate without showing it", () => {
    const result = findMatches({
      title: "Baby monitor",
      candidates: [candidate("Baby monitor", { visible: false })],
    });
    expect(result).toEqual({ duplicate: true, matches: [] });
  });

  it("returns at most 3 matches", () => {
    const candidates = ["Towel A", "Towel B", "Towel C", "Towel D"].map((t) => candidate(t));
    expect(findMatches({ title: "towel", candidates }).matches).toHaveLength(3);
  });

  it("reports no duplicate for an unrelated title", () => {
    expect(findMatches({ title: "Pram", candidates: [candidate("Night light")] })).toEqual({
      duplicate: false,
      matches: [],
    });
  });
});
