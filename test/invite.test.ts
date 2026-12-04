import { describe, expect, it } from "vitest";
import { buildInviteText, possessive } from "@/server/admin/invite";

describe("invite text", () => {
  it("holds the guest origin and the PIN", () => {
    const text = buildInviteText({
      title: "Ayesha & Mughees",
      date: "2027-01-30",
      origin: "https://baby.example.com",
      pin: "2027",
    });
    expect(text).toBe(
      "You're invited to Ayesha & Mughees' baby shower on 30 Jan 2027. See the gift list and pick something: https://baby.example.com/ The family PIN is 2027.",
    );
  });

  it("leaves the date out when the shower date is empty", () => {
    const text = buildInviteText({
      title: "Naledi",
      date: null,
      origin: "https://baby.example.com",
      pin: "1234",
    });
    expect(text).toBe(
      "You're invited to Naledi's baby shower. See the gift list and pick something: https://baby.example.com/ The family PIN is 1234.",
    );
  });

  it("uses the shower date from the CMS", () => {
    const text = buildInviteText({
      title: "Naledi",
      date: "2027-03-14",
      origin: "https://baby.example.com",
      pin: "1234",
    });
    expect(text).toContain("baby shower on 14 Mar 2027.");
  });

  it("adds 's when the title does not end in s", () => {
    expect(possessive("Naledi")).toBe("Naledi's");
  });

  it("adds only an apostrophe when the title ends in s", () => {
    expect(possessive("James")).toBe("James'");
  });
});
