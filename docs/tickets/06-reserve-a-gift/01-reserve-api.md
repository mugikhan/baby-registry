# 01 — Reserve API and guest identity

**What to build:** A guest with a PIN session can reserve a published gift through the API. The first reservation creates the guest and sets the guest cookie. Two guests racing for the last slot get exactly one success. Spec: `docs/specs/06-reserve-a-gift.md`.

**Blocked by:** None — can start immediately.

**Status:** to do

- [ ] The guest cookie `registry_guest` holds 32 random bytes, base64url. It is HttpOnly, Secure, SameSite=Lax, Path=/, with a 1-year Max-Age. D1 stores only its SHA-256 hash in `guests.device_token_hash`.
- [ ] One claims module owns reserve and "my reservations". Reserve uses the PRD's single INSERT…SELECT. Zero changed rows means taken.
- [ ] `POST /api/claims` takes `{ itemId, name? }`, parsed with Zod. The name is 1–40 characters after trimming.
- [ ] Without a guest cookie, or with a cookie that matches no guest, the name is required. The guest row and cookie are created only then.
- [ ] It returns 201 for a new claim, 200 when this guest already holds the claim, 409 when the gift is taken, and 404 for a draft, archived, fund or unknown item.
- [ ] `GET /api/me` returns `{ name, claimedItemIds, fundItemIds }` for the cookie owner, or `{ name: null, claimedItemIds: [], fundItemIds: [] }`.
- [ ] Both endpoints sit behind the PIN gate, and send `Cache-Control: no-store`. `/api/list` does not change.
- [ ] Vitest on real D1: two parallel claims on the last slot give exactly one success; qty 3 takes 3 guests and refuses a 4th; a repeat claim changes nothing; draft and archived items refuse claims.
