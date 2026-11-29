# 03 — "Your gifts" and cancel

**What to build:** A guest opens "Your gifts" from the header pill, sees what they're bringing, fixes their name, and taps "I can't bring this anymore" to free a slot. Spec: `docs/specs/06-reserve-a-gift.md`.

**Blocked by:** 02 — Reserve from the card.

**Status:** done

- [x] `DELETE /api/claims/:itemId` removes only the cookie owner's claim. Any other caller gets 404.
- [x] `PATCH /api/me` takes `{ name }` and renames the cookie owner. Without a guest it returns 404.
- [x] `/your-gifts` lists the guest's gifts, each with "I can't bring this anymore". With no gifts it shows a plain empty state that links back to the list.
- [x] The page has an edit-name control.
- [x] The header pill links to `/your-gifts`.
- [x] Vitest on real D1: a guest cancels only their own claim, and a cancel frees the slot for another guest.
- [x] e2e: "Your gifts" lists the gift; cancel frees it on the list; a second browser context with another guest's cookie can't cancel it; a rename shows on the card.
