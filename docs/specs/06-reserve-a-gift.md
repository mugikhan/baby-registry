# Spec 06: Reserve a gift

Slice 6 of the [PRD](../../Baby%20Registry%20—%20PRD.md) delivery plan. Covers FR-6, FR-7, FR-8, FR-9 and FR-16, plus a WhatsApp "send yourself a link" step that brings part of FR-17 and slice 9 forward. Status: ready for agent.

## Problem Statement

Guests can see the list but can't act on it. Nobody can say "I'll bring this", so two aunts can still buy the same steriliser. When a guest comes back, the site must know which gifts are theirs, so they can change their mind. Many guests open the site from WhatsApp. On Android, WhatsApp's in-app browser keeps its own cookies, so a guest who reserves there and later opens the site in Chrome looks like a stranger. A typed name can't fix that safely, because names repeat and anyone can type "Gran".

## Solution

A guest taps "I'll bring this", types their name once, and sees the card turn to "Taken by Gran". The site remembers them on that device with a long random token in a 1-year cookie that page scripts can't read. On later visits, their reservations show as theirs, and every new reservation is one tap. After the first reservation, the site offers "Send yourself a link to change your gifts later". That opens WhatsApp with a personal manage link, ready to send to themselves. Opening that link on any browser or phone ties it to the same guest. "Your gifts" lists what they're bringing, and "I can't bring this anymore" frees the slot.

## User Stories

1. As a guest, I want to tap "I'll bring this" on a gift, so that nobody else buys it.
2. As a guest reserving for the first time, I want to give only my name, so that reserving takes under a minute.
3. As a guest, I want my name remembered after the first reservation, so that every later reservation is one tap.
4. As a guest, I want the card to show "Taken by <my name>" straight after I reserve, so that I know it worked.
5. As a guest, I want my own reservations marked as mine on the list, so that I can tell them apart from other people's.
6. As a guest, I want a gift with 3 slots to take 3 different guests, so that several people can give towels.
7. As a guest, I want a clear message when someone took the last slot a moment before me, so that I can pick something else.
8. As a guest, I want a second tap on a gift I already reserved to change nothing, so that I can't take two slots by accident.
9. As a guest, I want a "Your gifts" page that lists what I'm bringing, so that I can check it before I shop.
10. As a guest, I want the header's "Your gifts" pill to show how many gifts I'm bringing, so that I can find them quickly.
11. As a guest, I want "I can't bring this anymore" on each of my gifts, so that I can free it for someone else.
12. As a guest, I want my reservations kept on the same phone for a year, so that I don't need to log in when I come back.
13. As a guest, I want a WhatsApp button that sends me a personal link, so that I can manage my gifts from another browser or phone.
14. As a guest who opened the site from WhatsApp, I want my manage link to work in Chrome or Safari too, so that switching browsers doesn't lose my gifts.
15. As a guest opening my manage link on a new phone, I want to skip the PIN, so that the link alone gets me back in.
16. As a guest, I want to correct a typo in my name, so that the list shows the right name.
17. As a guest, I want to only browse without giving my name, so that I share nothing until I reserve.
18. As an organiser, I want each reservation tied to a device token, not a typed name, so that one guest can't cancel another guest's gift.
19. As an organiser, I want a guest row created only when someone reserves, so that we keep no personal data about people who only browse.
20. As an organiser, I want a changed family PIN never to lose who reserved what, so that rotating the PIN is safe.
21. As an organiser, I want manage links stored as hashes, so that a database leak gives nobody a working link.
22. As an organiser, I want wrong manage-link guesses rate-limited, so that nobody can guess their way into someone's gifts.
23. As an older guest, I want large, plain buttons and words in the reserve sheet, so that I can finish without help.

## Implementation Decisions

**Guest identity**

- The guest cookie (`registry_guest`) holds 32 random bytes, base64url-encoded. It is HttpOnly, Secure, SameSite=Lax, Path=/, and lasts 1 year.
- D1 stores only its SHA-256 hash in `guests.device_token_hash`, which migration 0005 made unique. A plain hash is enough for a random 256-bit token. It needs no HMAC.
- The guest row and the cookie are created at the first reservation, never at PIN entry.
- A guest can hold several device tokens in `guest_devices`. A manage link adds one. `guests.device_token_hash` stays for the first device.
- The guest cookie is separate from the PIN session cookie. Rotating the PIN signs guests out of the list, but their guest identity and reservations stay.
- The name is a display label, not an identity. It is 1–40 characters after trimming, and it is required on the first reservation.

**Reserve and cancel**

- A claims module owns reserve, cancel and "my reservations". The PRD's single INSERT…SELECT keeps the claim race-safe. It inserts only while the count is under `qty` and the item is a published gift. Zero changed rows means "Someone just took this".
- The UNIQUE(item_id, guest_id) index refuses a second claim by the same guest. The API treats that as success with no change.
- Endpoints, all behind the PIN gate, with Zod-parsed bodies:
  - `POST /api/claims` with `{ itemId, name? }`. The name is required only when the request has no guest cookie. It returns 201, 200 when the claim already exists, or 409 when the gift is taken.
  - `DELETE /api/claims/:itemId` cancels only the cookie owner's claim, and returns 404 for anyone else.
  - `GET /api/me` returns `{ name, claimedItemIds, fundItemIds }` for the cookie owner, or an empty shape.
  - `PATCH /api/me` with `{ name }` renames the guest.
- `/api/list` stays the same for every guest, so it can be cached later. The "yours" state comes from `/api/me`, and the client joins the two.
- After a reserve or cancel, the client refreshes both calls, so the card and the pill update at once.
- Keep every endpoint cheap: one or two D1 queries, no work that grows with the list.

**Manage link**

- `magic_links` arrives in this slice, ahead of slice 9: `token_hash` (primary key), `guest_id`, `expires_at`, `created_at`.
- After the first reservation, the sheet shows "Send yourself a link to change your gifts later". The button opens a `wa.me` share with the text and the link `/m/<token>`. The guest picks themselves in WhatsApp.
- Self-sent links expire on 28 Feb 2027, a month after the event. They can be used again and again until then. Slice 9's organiser copy and slice 14's email link keep the 7-day expiry. Each row carries its own `expires_at`.
- One link row per guest is enough. Pressing the button again makes a new token and expires the old one, so a forwarded link stops working.
- `GET /m/<token>` sits outside the PIN gate. On a valid token, it sets the guest cookie and a PIN session, then redirects to "Your gifts". A link proves its holder had the PIN. An expired or unknown token shows a friendly page that points to the PIN page. Wrong tokens count toward the existing `rate_limits` table per IP.
- Manage links are full URLs in WhatsApp messages, so they can be forwarded. That risk is small: the worst case is someone changing one guest's gifts. Rotating the link limits it.

**UI**

- The reserve sheet asks only for a name on the first reservation, with a one-line POPIA note. Later reservations skip the sheet and show a short confirmation.
- Cards in the "yours" state follow DESIGN.md: a red pill with a filled heart and "You're bringing this", and the airmail chevron along the top edge. `ItemCard` gains this state in this slice.
- The header's "Your gifts" pill links to `/your-gifts` and shows the count from `/api/me`.
- The "Your gifts" page lists the guest's gifts and funds, with "I can't bring this anymore" on each gift. It has an edit-name control and the WhatsApp link button.

## Testing Decisions

- Good tests check what a guest sees and what the API returns. They never check SQL text or component internals.
- **Seam 1, Vitest on real D1 (the claims module):**
  - two parallel claims on the last slot give exactly one success;
  - `qty` 3 takes 3 guests, and a 4th is refused;
  - a second claim by the same guest changes nothing;
  - a guest can cancel only their own claim;
  - a draft or archived item can't be claimed.
- **Seam 2, Playwright e2e:**
  - reserve with a name, and the card shows "Taken by …";
  - a second reserve is one tap;
  - "Your gifts" lists the gift, and cancel frees it;
  - the pill shows the count;
  - a new browser context opens the manage link, skips the PIN and sees the same gifts;
  - an expired link shows the friendly page;
  - a cookie from another guest can't cancel.
- **Prior art:** `test/guest-list.test.ts` and `test/schema-constraints.test.ts` on real D1, and the e2e PIN helper and filter specs.

## Out of Scope

- Cash funds, which use the same identity in slice 7.
- The email link from FR-17 (slice 14) and the organiser's "Copy manage link" (slice 9). Both reuse `magic_links` from this slice.
- An optional note with a reservation.
- Merging two guest identities that one person made on two browsers before saving a link.

## Further Notes

- Follow CLAUDE.md: load `/typescript-best-practices` before writing TypeScript, and parse every request body and cookie with Zod.
- Update the PRD with this spec:
  - FR-17 adds the WhatsApp self-link;
  - the `magic_links` row arrives in slice 6;
  - slice 9 reuses it.
- Slice 15's POPIA deletion anonymises guests in place, because claims point at them. See `docs/runbooks/production-changes.md`.
