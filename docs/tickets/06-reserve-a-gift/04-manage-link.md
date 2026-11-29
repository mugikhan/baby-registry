# 04 — WhatsApp manage link

**What to build:** After the first reservation, a guest can send themselves a personal link on WhatsApp. Opening it in any browser skips the PIN and shows the same gifts. Spec: `docs/specs/06-reserve-a-gift.md`.

**Blocked by:** 03 — "Your gifts" and cancel.

**Status:** done

- [x] An additive migration adds `magic_links`: `token_hash` primary key, `guest_id`, `expires_at`, `created_at`.
- [x] One endpoint issues a new token for the cookie owner, stores its SHA-256 hash, and expires the guest's older self-links. Self-links expire on 28 Feb 2027.
- [x] The confirmation after the first reservation, and "Your gifts", show "Send yourself a link to change your gifts later". It opens a `wa.me` share with the text and `/m/<token>`.
- [x] `GET /m/<token>` sits outside the PIN gate. A valid token sets the guest cookie and a PIN session, then redirects to `/your-gifts`.
- [x] An expired or unknown token shows a friendly page that points to the PIN page. Wrong tokens count toward `rate_limits` per IP.
- [x] e2e: a fresh browser context opens the link, skips the PIN, and sees the same gifts; an expired link shows the friendly page; pressing the button again stops the old link working.

**Notes:**

- Opening a link gives the browser a new guest token, because the database keeps only hashes. The guest's other devices then lose their guest cookie. The link still works there.
- A client over the limit gets the 429 page even with a valid link. Valid links never count toward the limit.
- The header pill on `/` now counts only gifts the list still shows, like "Your gifts".
