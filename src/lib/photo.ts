import { z } from "zod";

export const PhotoKeySchema = z.string().regex(/^[0-9a-f]{32}\.(webp|jpg)$/);

export const MAX_IMAGE_URLS = 5;
export const IMAGE_URLS_MESSAGE = "Use up to 5 links that start with https://";

const ImageUrlSchema = z.url({ protocol: /^https$/, error: IMAGE_URLS_MESSAGE }).max(2000);

export const ImageUrlsSchema = z
  .array(ImageUrlSchema, { error: IMAGE_URLS_MESSAGE })
  .max(MAX_IMAGE_URLS, IMAGE_URLS_MESSAGE)
  .refine((urls) => new Set(urls).size === urls.length, "Use each link once");

/** Reads the stored JSON text. Bad data gives no links. */
export function parseStoredImageUrls(text: string): string[] {
  try {
    const parsed = ImageUrlsSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/** Splits a textarea into links, one per line. Blank lines are ignored. */
export function splitLinkLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

type PictureItem = { imageKey: string | null; imageUrls: string[] };

/** getPictureSources lists the photo sources of a card: the upload first, then the stored links. */
export function getPictureSources(item: PictureItem, { admin = false } = {}): string[] {
  const own = item.imageKey ? [`${admin ? "/api/admin/img" : "/img"}/${item.imageKey}`] : [];
  const remote = item.imageUrls.map(
    (url) => `${admin ? "/api/admin/img/r" : "/img/r"}?src=${encodeURIComponent(url)}`,
  );
  return [...own, ...remote];
}

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export const PHOTO_TYPES = {
  "image/jpeg": "jpg",
  "image/webp": "webp",
} as const;

export const PhotoTypeSchema = z.enum(["image/jpeg", "image/webp"]);
export type PhotoType = z.infer<typeof PhotoTypeSchema>;

function startsWith(bytes: Uint8Array, offset: number, signature: readonly number[]): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

export function matchesMagic(type: PhotoType, bytes: Uint8Array): boolean {
  switch (type) {
    case "image/jpeg":
      return startsWith(bytes, 0, [0xff, 0xd8, 0xff]);
    case "image/webp":
      return (
        startsWith(bytes, 0, [0x52, 0x49, 0x46, 0x46]) &&
        startsWith(bytes, 8, [0x57, 0x45, 0x42, 0x50])
      );
    default: {
      const _exhaustive: never = type;
      return _exhaustive;
    }
  }
}

export function newPhotoKey(type: PhotoType): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex}.${PHOTO_TYPES[type]}`;
}
