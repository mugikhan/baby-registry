import { sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { z } from "zod";
import * as schema from "@/db/schema";

const MAX_REMOTE_BYTES = 5 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 8000;
const CACHE_TTL_SECONDS = 2592000;

const SrcSchema = z.url({ protocol: /^https$/ });

type Fetcher = (input: string, init: RequestInit) => Promise<Response>;

function missing() {
  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}

async function isStoredLink(db: DrizzleD1Database<typeof schema>, src: string) {
  const row = await db.get<{ found: number }>(
    sql`select 1 as found from items, json_each(items.image_urls) where json_each.value = ${src} limit 1`,
  );
  return row !== undefined;
}

/** readRemotePhoto streams a stored photo link from the same origin. Unknown links give 404. */
export async function readRemotePhoto({
  db,
  src,
  fetcher = fetch,
}: {
  db: DrizzleD1Database<typeof schema>;
  src: string | null;
  fetcher?: Fetcher;
}): Promise<Response> {
  const parsed = SrcSchema.safeParse(src);
  if (!parsed.success || !(await isStoredLink(db, parsed.data))) return missing();

  let upstream: Response;
  try {
    upstream = await fetcher(parsed.data, {
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      cf: { cacheTtl: CACHE_TTL_SECONDS, cacheEverything: true },
    });
  } catch {
    return missing();
  }

  const type = upstream.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase() ?? "";
  const length = Number(upstream.headers.get("Content-Length") ?? 0);
  // SVG can carry script, so it never passes.
  const isImage = type.startsWith("image/") && type !== "image/svg+xml";
  if (!upstream.ok || !upstream.body || !isImage || length > MAX_REMOTE_BYTES) {
    await upstream.body?.cancel();
    return missing();
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
