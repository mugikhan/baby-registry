import { z } from "zod";

export const MIN_CONTAINED_LENGTH = 4;
export const MAX_MATCHES = 3;

export type MatchKind = "item" | "suggestion";

export const MatchSchema = z.object({
  title: z.string(),
  kind: z.enum(["item", "suggestion"]),
});
export type Match = z.infer<typeof MatchSchema>;

/** Candidate with its normalised fields. Hidden candidates still block but never show. */
export interface Candidate {
  title: string;
  titleNorm: string;
  linkNorm: string | null;
  kind: MatchKind;
  visible: boolean;
}

/** Lowercases, strips accents and punctuation, and drops each word's plural "s". */
export function normaliseTitle(title: string): string {
  return title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter((word) => word !== "")
    .map((word) => (word.length > 1 && word.endsWith("s") ? word.slice(0, -1) : word))
    .join(" ");
}

/** Reduces a link to host and path. Returns null when the text is not a URL. */
export function normaliseLink(link: string): string | null {
  try {
    const url = new URL(link);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const path = url.pathname.replace(/\/+$/, "");
    return `${host}${path}`;
  } catch {
    return null;
  }
}

export function titlesMatch(a: string, b: string): boolean {
  if (a === "" || b === "") return false;
  if (a === b) return true;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return shorter.length >= MIN_CONTAINED_LENGTH && longer.includes(shorter);
}

export interface MatchResult {
  /** True when any candidate matches, including hidden ones. */
  duplicate: boolean;
  /** Up to three matches that a guest may see. */
  matches: Match[];
}

export function findMatches({
  title,
  link,
  candidates,
}: {
  title: string;
  link?: string | null | undefined;
  candidates: readonly Candidate[];
}): MatchResult {
  const titleNorm = normaliseTitle(title);
  const linkNorm = link ? normaliseLink(link) : null;
  const hits = candidates.filter(
    (candidate) =>
      titlesMatch(titleNorm, candidate.titleNorm) ||
      (linkNorm !== null && linkNorm === candidate.linkNorm),
  );
  const matches = hits
    .filter((hit) => hit.visible)
    .slice(0, MAX_MATCHES)
    .map(({ title: shown, kind }) => ({ title: shown, kind }));
  return { duplicate: hits.length > 0, matches };
}
