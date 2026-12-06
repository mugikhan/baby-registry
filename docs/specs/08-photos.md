# Spec 08: Photos

Slice 8 of the [PRD](../../Baby%20Registry%20—%20PRD.md) delivery plan. Covers FR-18d and the picture order in FR-4. Status: ready for agent.

## Problem Statement

Every card shows an emoji. That's fine for "Nappies", but a guest can't tell which pram or which baby monitor the organisers mean. The organisers want to add a photo from their phone's camera roll. Guest pages must never load images from other sites, and a missing photo must never show a broken image.

## Solution

In the CMS item editor, an organiser taps "Add a photo" and picks one from the camera roll. The browser crops it to 4:3, shrinks it to at most 1200 px wide, and uploads it. The live card preview shows it at once. Guests see the photo on the card. Removing the photo brings the emoji back. If a photo ever fails to load, the card quietly shows the emoji.

## User Stories

1. As an organiser, I want to add a photo from my camera roll, so that guests see exactly what we mean.
2. As an organiser, I want the photo cropped and shrunk on my phone before upload, so that it uploads fast on mobile data.
3. As an organiser, I want the live preview to show the photo, so that I see the card guests will see.
4. As an organiser, I want to replace or remove a photo, so that I can fix a bad one.
5. As an organiser, I want deleting an item to delete its photo, so that nothing is left behind in storage.
6. As an organiser, I want anything that isn't an image refused, so that a wrong file can't break the list.
7. As a guest, I want photos on the cards, so that I can recognise the gift.
8. As a guest on a slow phone, I want photos small and cached, so that the list stays quick.
9. As a guest, I want a card whose photo fails to load to show the emoji, so that I never see a broken image.

## Implementation Decisions

**Storage and serving**

- Photos live in the `IMAGES` R2 bucket that `alchemy.run.ts` already declares. Keys are random: 16 bytes in hex plus `.jpg` or `.webp`. `items.image_key` holds the key.
- `GET /img/:key` serves guests. It sits behind the PIN gate like every guest path. It validates the key shape with Zod, streams the object with its stored content type, and sends `Cache-Control: private, max-age=31536000, immutable`. Keys never change content, because a replaced photo gets a new key. An unknown key returns 404.
- Organisers on the admin host have no PIN session, so the CMS reads photos through `GET /api/admin/img/:key`, behind the Access check.
- The CSP adds `blob:` to `img-src`, so the editor can preview the resized image before upload.

**Upload**

- `POST /api/admin/items/:id/photo` takes the raw image body. It accepts only `image/jpeg` and `image/webp` up to 2 MB, and checks the file's magic bytes match the declared type. It writes the new object, sets `image_key`, deletes the old object, and records an `audit_log` row.
- `DELETE /api/admin/items/:id/photo` clears `image_key`, deletes the object, and records an audit row.
- Deleting an item deletes its R2 object after the D1 batch succeeds. A failed R2 delete is logged and doesn't fail the request: an orphaned object costs nothing that matters at this size.
- A duplicated item shares no photo. The copy starts without one, so deleting either never breaks the other.
- The browser crops to 4:3 from the centre and resizes to at most 1200 px wide with a canvas, then encodes WebP at quality 0.8, falling back to JPEG where WebP encoding isn't available (older iOS Safari).
- A new item gets its photo after its first save, because the upload needs the item id. The editor says so.

**Guest card**

- `/api/list` gains `imageKey` per item. `ItemCard` shows `/img/<key>` in the 72 px picture box with `object-fit: cover`, `loading="lazy"`, `decoding="async"`, and the item title as alt text.
- On an image error, the card falls back to the emoji order: item emoji, then category emoji, then 🎁. This happens in the component state, so a broken image never shows.

## Testing Decisions

- Good tests check what an organiser or guest sees, and what the API returns.
- **Vitest on real D1 and R2:** upload refuses a non-image, a mismatched magic number and a body over 2 MB; upload sets the key and removes the old object; delete photo and delete item remove the object; every change writes one audit row.
- **Unit:** the crop-and-resize helper returns at most 1200 px wide at 4:3, given a large test image (run in the browser in e2e if a canvas isn't available in Vitest).
- **Playwright e2e:** an organiser uploads a large test photo and the preview shows it; the guest card shows the photo; a forced 404 on `/img` (route interception) shows the emoji; removing the photo brings the emoji back; a text file is refused; the uploaded object is at most 1200 px wide.
- **Prior art:** `e2e/admin-items.spec.ts` with signed Access tokens, `test/admin-items.test.ts`.

## Photo links and carousel

An item can also store 3 to 5 photo links. The organiser pastes them in the editor, one `https://` link per line. They live in `items.image_urls` as a JSON array of text. Zod parses it with `ImageUrlsSchema` (at most 5, unique, `https` only).

- **Proxy.** Guests never load images from other sites, and the CSP `img-src` stays `'self' data: blob:`. The browser asks `GET /img/r?src=<link>`. The organiser preview asks `GET /api/admin/img/r?src=<link>`. Both routes sit behind their gates and call `readRemotePhoto`.
- **Allow-list.** `readRemotePhoto` answers 404 unless the exact link is stored in some item's `image_urls`. This keeps the route from acting as an open proxy.
- **Upstream checks.** It fetches with a timeout and Cloudflare caching. It answers 404 when the upstream fails, is not an image (SVG included), or reports more than 5 MB. It streams the body with `Cache-Control: private, max-age=86400` and `X-Content-Type-Options: nosniff`.
- **Order.** The uploaded photo comes first. The stored links follow in stored order. `getPictureSources` builds the list.
- **Carousel.** A card with more than one photo shows a swipeable strip with dots and Previous and Next buttons. A photo that fails to load drops out. If none remain, the card shows the emoji. The small thumbnail layout shows the first photo only.
- **Seed.** Migration `0018_seed_item_photos.sql` sets links on the 20 seeded items. It skips any item that already has links.

## Out of Scope

- Crop controls beyond the centre crop.

## Further Notes

- Follow CLAUDE.md: load `/typescript-best-practices` before writing TypeScript, and parse every param and header with Zod.
- No migration: `items.image_key` exists already.
- Previews empty their R2 bucket on destroy already (`empty: isPreview`).
