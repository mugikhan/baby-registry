import { describe, expect, it } from "vitest";
import { SuggestionsFlagSchema } from "@/server/config";
import { refuseWhenSuggestionsOff } from "@/server/suggestions-flag";

describe("SuggestionsFlagSchema", () => {
  it("defaults to false", () => {
    expect(SuggestionsFlagSchema.parse(undefined)).toBe("false");
  });

  it("accepts only true or false", () => {
    expect(SuggestionsFlagSchema.parse("true")).toBe("true");
    expect(SuggestionsFlagSchema.safeParse("yes").success).toBe(false);
  });
});

describe("refuseWhenSuggestionsOff", () => {
  it("answers 404 while the flag is off", async () => {
    const response = refuseWhenSuggestionsOff(false);
    expect(response?.status).toBe(404);
    expect(await response?.json()).toEqual({ errors: { form: "Not found" } });
  });

  it("lets the request through while the flag is on", () => {
    expect(refuseWhenSuggestionsOff(true)).toBeUndefined();
  });
});
