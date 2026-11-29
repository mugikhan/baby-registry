# 02 — Add a photo in the CMS and show it on the card

**What to build:** An organiser picks a photo on their phone. It is cropped, shrunk and uploaded, and the preview and the guest card show it. A failed image falls back to the emoji. Spec: `docs/specs/08-photos.md`.

**Blocked by:** 01 — Store and serve photos.

**Status:** done

- [x] The editor has "Add a photo", "Replace photo" and "Remove photo". A new item explains that photos come after the first save.
- [x] The browser crops to 4:3 from the centre and resizes to at most 1200 px wide, as WebP or a JPEG fallback.
- [x] The CSP allows `blob:` images, and the preview shows the photo before and after upload.
- [x] `ItemCard` shows the photo with lazy loading and alt text. An image error falls back to item emoji, then category emoji, then 🎁.
- [x] e2e: upload a large photo; the preview and guest card show it; it is at most 1200 px wide; a forced `/img` 404 shows the emoji; remove brings the emoji back; a text file is refused.
- [x] The PR states the guest JS size before and after. Guest JS gzip: 165881 B before, 166036 B after.
