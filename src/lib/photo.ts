import { z } from "zod";

export const PhotoKeySchema = z.string().regex(/^[0-9a-f]{32}\.(webp|jpg)$/);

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
