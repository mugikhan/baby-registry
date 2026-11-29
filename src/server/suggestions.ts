import { and, count, eq, ne } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { z } from "zod";
import * as schema from "@/db/schema";
import { GuestNameSchema } from "@/lib/guest-name";
import {
  findMatches,
  normaliseLink,
  normaliseTitle,
  type Candidate,
  type Match,
} from "@/lib/suggestion-match";
import { TurnstileTokenSchema } from "./brands";
import { withNewGuest } from "./claims";
import { countFailure, windowEnd } from "./pin-attempt";

const { categories, items, suggestions } = schema;

type Db = DrizzleD1Database<typeof schema>;

export const GUEST_PENDING_LIMIT = 5;
export const IP_DAILY_LIMIT = 20;
export const IP_WINDOW_MS = 24 * 60 * 60 * 1000;
export const CHECK_LIMIT = 120;
export const CHECK_WINDOW_MS = 15 * 60 * 1000;

export const SuggestionBodySchema = z.strictObject({
  title: z.string().trim().min(3).max(80),
  link: z
    .url({ protocol: /^https$/ })
    .max(500)
    .optional(),
  categoryId: z.number().int().positive().optional(),
  note: z.string().trim().max(280).optional(),
  name: GuestNameSchema.optional(),
  turnstileToken: TurnstileTokenSchema,
});
export type SuggestionBody = z.infer<typeof SuggestionBodySchema>;

export const CheckQuerySchema = z.object({
  title: z.string().trim().max(80).catch(""),
  link: z.string().trim().max(500).catch(""),
});

export type SuggestResult = "created" | "duplicate" | "guest-limit" | "ip-limit" | "bad-category";

export interface SuggestOutcome {
  result: SuggestResult;
  matches: Match[];
}

async function loadCandidates(db: Db): Promise<Candidate[]> {
  const [itemRows, suggestionRows] = await Promise.all([
    db
      .select({ title: items.title, link: items.link, status: items.status })
      .from(items)
      .where(ne(items.status, "archived")),
    db
      .select({
        title: suggestions.title,
        titleNorm: suggestions.titleNorm,
        linkNorm: suggestions.linkNorm,
      })
      .from(suggestions)
      .where(eq(suggestions.status, "pending")),
  ]);
  return [
    ...itemRows.map((row): Candidate => ({
      title: row.title,
      titleNorm: normaliseTitle(row.title),
      linkNorm: row.link ? normaliseLink(row.link) : null,
      kind: "item",
      // A draft title stays hidden from guests but still blocks a duplicate.
      visible: row.status === "published",
    })),
    ...suggestionRows.map((row): Candidate => ({ ...row, kind: "suggestion", visible: true })),
  ];
}

export async function checkDuplicate({
  db,
  title,
  link,
}: {
  db: Db;
  title: string;
  link?: string | undefined;
}) {
  return findMatches({ title, link, candidates: await loadCandidates(db) });
}

/** Counts a check request for the client. Returns true when the client is over the limit. */
export async function checkRateLimited({
  db,
  clientKey,
  now,
}: {
  db: Db;
  clientKey: string;
  now: number;
}): Promise<boolean> {
  const key = `client:suggest-check:${clientKey}`;
  const until = await windowEnd({ db, key, limit: CHECK_LIMIT, windowMs: CHECK_WINDOW_MS, now });
  if (until !== null) return true;
  await countFailure({ db, key, windowMs: CHECK_WINDOW_MS, now });
  return false;
}

export async function createSuggestion({
  db,
  guestId,
  input,
  clientKey,
  nowMs,
}: {
  db: Db;
  guestId: number;
  input: Omit<SuggestionBody, "turnstileToken" | "name">;
  clientKey: string;
  nowMs: number;
}): Promise<SuggestOutcome> {
  const [pending] = await db
    .select({ total: count() })
    .from(suggestions)
    .where(and(eq(suggestions.guestId, guestId), eq(suggestions.status, "pending")));
  if ((pending?.total ?? 0) >= GUEST_PENDING_LIMIT) return { result: "guest-limit", matches: [] };

  const ipKey = `suggest:day:${clientKey}`;
  const blockedUntil = await windowEnd({
    db,
    key: ipKey,
    limit: IP_DAILY_LIMIT,
    windowMs: IP_WINDOW_MS,
    now: nowMs,
  });
  if (blockedUntil !== null) return { result: "ip-limit", matches: [] };

  if (input.categoryId !== undefined) {
    const [category] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, input.categoryId));
    if (!category) return { result: "bad-category", matches: [] };
  }

  const found = await checkDuplicate({ db, title: input.title, link: input.link });
  if (found.duplicate) return { result: "duplicate", matches: found.matches };

  await db.batch([
    db.insert(suggestions).values({
      guestId,
      title: input.title,
      titleNorm: normaliseTitle(input.title),
      link: input.link ?? null,
      linkNorm: input.link ? normaliseLink(input.link) : null,
      categoryId: input.categoryId ?? null,
      note: input.note ?? "",
      createdAt: nowMs,
    }),
    // Only a created suggestion counts toward the daily limit.
    countFailure({ db, key: ipKey, windowMs: IP_WINDOW_MS, now: nowMs }),
  ]);
  return { result: "created", matches: [] };
}

export async function createSuggestionForNewGuest({
  db,
  name,
  input,
  clientKey,
  nowMs,
}: {
  db: Db;
  name: string;
  input: Omit<SuggestionBody, "turnstileToken" | "name">;
  clientKey: string;
  nowMs: number;
}): Promise<SuggestOutcome & { token: string | undefined }> {
  let matches: Match[] = [];
  const { result, token } = await withNewGuest({
    db,
    name,
    nowMs,
    act: async (guestId) => {
      const outcome = await createSuggestion({ db, guestId, input, clientKey, nowMs });
      matches = outcome.matches;
      return outcome.result;
    },
  });
  return { result, matches, token };
}
