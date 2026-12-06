import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { getPictureSources } from "@/lib/photo";
import { readRemotePhoto } from "@/server/remote-photo";

const db = drizzle(env.DB, { schema });
const stored = "https://images.ctfassets.net/a/b/pic.jpg?fm=jpg&q=80&w=1200";

function upstream(body: BodyInit | null, headers: Record<string, string>, status = 200) {
  return vi.fn(async () => new Response(body, { status, headers }));
}

beforeEach(async () => {
  await db.delete(schema.auditLog);
  await db.delete(schema.items);
  await db.delete(schema.categories);
  await db.insert(schema.categories).values({ id: 1, name: "Sleep", emoji: "🛏️", sort: 1 });
  await db.insert(schema.items).values({
    id: 1,
    type: "gift",
    status: "published",
    categoryId: 1,
    title: "Cot",
    imageUrls: JSON.stringify([stored]),
  });
});

describe("readRemotePhoto", () => {
  it("answers 404 for a link no item stores, without fetching", async () => {
    const fetcher = upstream("x", { "Content-Type": "image/jpeg" });
    const response = await readRemotePhoto({
      db,
      src: "https://example.com/other.jpg",
      fetcher,
    });
    expect(response.status).toBe(404);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([null, "", "not a url", "http://images.ctfassets.net/a/b/pic.jpg"])(
    "answers 404 for the src %s",
    async (src) => {
      const fetcher = upstream("x", { "Content-Type": "image/jpeg" });
      expect((await readRemotePhoto({ db, src, fetcher })).status).toBe(404);
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it("streams a stored link with the image type and cache header", async () => {
    const fetcher = upstream("pixels", { "Content-Type": "image/jpeg; charset=binary" });
    const response = await readRemotePhoto({ db, src: stored, fetcher });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/jpeg");
    expect(response.headers.get("Cache-Control")).toBe("private, max-age=86400");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await response.text()).toBe("pixels");
    expect(fetcher).toHaveBeenCalledWith(
      stored,
      expect.objectContaining({ cf: { cacheTtl: 2592000, cacheEverything: true } }),
    );
  });

  it("answers 404 when the upstream is not ok", async () => {
    const fetcher = upstream("gone", { "Content-Type": "image/jpeg" }, 500);
    expect((await readRemotePhoto({ db, src: stored, fetcher })).status).toBe(404);
  });

  it("answers 404 when the upstream is not an image", async () => {
    const fetcher = upstream("<html>", { "Content-Type": "text/html" });
    expect((await readRemotePhoto({ db, src: stored, fetcher })).status).toBe(404);
  });

  it("answers 404 for SVG", async () => {
    const fetcher = upstream("<svg/>", { "Content-Type": "image/svg+xml" });
    expect((await readRemotePhoto({ db, src: stored, fetcher })).status).toBe(404);
  });

  it("answers 404 when Content-Length is over 5 MB", async () => {
    const fetcher = upstream("pixels", {
      "Content-Type": "image/jpeg",
      "Content-Length": String(5 * 1024 * 1024 + 1),
    });
    expect((await readRemotePhoto({ db, src: stored, fetcher })).status).toBe(404);
  });

  it("answers 404 when the fetch fails", async () => {
    const fetcher = vi.fn(async () => {
      throw new Error("timeout");
    });
    expect((await readRemotePhoto({ db, src: stored, fetcher })).status).toBe(404);
  });
});

describe("getPictureSources", () => {
  it("puts the upload first, then the links in order, by path prefix", () => {
    const item = { imageKey: "k.jpg", imageUrls: ["https://e.com/a?x=1&y=2"] };
    expect(getPictureSources(item)).toEqual([
      "/img/k.jpg",
      "/img/r?src=https%3A%2F%2Fe.com%2Fa%3Fx%3D1%26y%3D2",
    ]);
    expect(getPictureSources(item, { admin: true })[0]).toBe("/api/admin/img/k.jpg");
    expect(getPictureSources(item, { admin: true })[1]).toMatch(/^\/api\/admin\/img\/r\?src=/);
  });
});
