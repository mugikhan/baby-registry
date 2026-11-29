# 01 — Store and serve photos

**What to build:** The Worker accepts an organiser's photo upload, stores it in R2 under a random key, serves it to guests at `/img/:key`, and removes it when the photo or item goes. Spec: `docs/specs/08-photos.md`.

**Blocked by:** None — can start immediately.

**Status:** done

- [x] `POST /api/admin/items/:id/photo` accepts only JPEG or WebP up to 2 MB, with matching magic bytes. It stores a random key, sets `image_key`, deletes the old object and writes one audit row.
- [x] `DELETE /api/admin/items/:id/photo` clears the key, deletes the object and writes one audit row.
- [x] Deleting an item deletes its object. Duplicating an item copies no photo.
- [x] `GET /img/:key` (PIN gate) and `GET /api/admin/img/:key` (Access) stream the object with an immutable private cache header, and 404 for unknown keys.
- [x] `/api/list` carries `imageKey`.
- [x] Vitest on real D1 and R2 covers the refusals, the replace, both deletes and the audit rows.
