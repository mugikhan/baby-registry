# 01 — Give cash API

**What to build:** A guest with a PIN session can choose a published fund through the API, with an optional email and message, and withdraw it. The fund count is all that guests ever see. Spec: `docs/specs/07-cash-funds.md`.

**Blocked by:** None — can start immediately.

**Status:** to do

- [ ] A migration seeds `settings.cash_note` with the spec's neutral text, only where it is empty.
- [ ] The claims module chooses a fund only when the item is a published fund, and withdraws only the owner's choice.
- [ ] `POST /api/funds` takes `{ itemId, name?, email?, message? }` with a strict Zod schema. It returns 201, 200 for a repeat, and 404 for anything that isn't a published fund. The success body carries the cash note.
- [ ] A new guest gets the same rollback as `POST /api/claims`: a refused choice deletes the new guest and sets no cookie.
- [ ] An email updates `guests.email`. A message goes in `cash_gifts.note`, up to 280 characters.
- [ ] `DELETE /api/funds/:itemId` withdraws only the cookie owner's choice, and returns 404 for anyone else.
- [ ] Vitest on real D1: choose stores note and email; a repeat changes nothing; gifts, drafts and archived items refuse; withdraw is owner-only; the guest list carries no giver names for funds.
