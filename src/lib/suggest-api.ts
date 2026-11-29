import { z } from "zod";
import { MatchSchema, type Match } from "./suggestion-match";

const ConfigSchema = z.object({ turnstileSiteKey: z.string().min(1) });
const MatchesSchema = z.object({ matches: z.array(MatchSchema) });
const ErrorsSchema = z.object({ errors: z.record(z.string(), z.string()) });

export interface SuggestInput {
  title: string;
  link?: string;
  categoryId?: number;
  note?: string;
  name?: string;
  turnstileToken: string;
}

export type SendOutcome =
  | { kind: "sent" }
  | { kind: "duplicate"; matches: Match[] }
  | { kind: "refused"; errors: Record<string, string> }
  | { kind: "signed-out" }
  | { kind: "failed" };

export async function fetchSiteKey(): Promise<string | null> {
  try {
    const response = await fetch("/api/suggestions/config", { credentials: "same-origin" });
    if (!response.ok) return null;
    return ConfigSchema.parse(await response.json()).turnstileSiteKey;
  } catch {
    return null;
  }
}

/** Returns the visible matches, or null when the check failed or hit its limit. */
export async function checkSuggestion({
  title,
  link,
  signal,
}: {
  title: string;
  link: string;
  signal: AbortSignal;
}): Promise<Match[] | null> {
  try {
    const params = new URLSearchParams({ title, link });
    const response = await fetch(`/api/suggestions/check?${params}`, {
      credentials: "same-origin",
      signal,
    });
    if (!response.ok) return null;
    return MatchesSchema.parse(await response.json()).matches;
  } catch {
    return null;
  }
}

export async function sendSuggestion(input: SuggestInput): Promise<SendOutcome> {
  try {
    const response = await fetch("/api/suggestions", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (response.status === 401) return { kind: "signed-out" };
    if (response.status === 201) return { kind: "sent" };
    if (response.status === 409) {
      return { kind: "duplicate", matches: MatchesSchema.parse(await response.json()).matches };
    }
    if ([400, 403, 429].includes(response.status)) {
      return { kind: "refused", errors: ErrorsSchema.parse(await response.json()).errors };
    }
    return { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}
