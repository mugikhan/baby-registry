# 01 — Guests API, release and CSV

**What to build:** Organisers can read every guest with their reservations and cash choices, release any of them, and download a CSV, all through the admin API. Spec: `docs/specs/09-guest-list.md`.

**Blocked by:** None — can start immediately.

**Status:** to do

- [ ] One admin guests module lists guests with claims and cash choices, including those on archived and draft items, with item title, status, note and date.
- [ ] `GET /api/admin/guests?q=` filters by name.
- [ ] `DELETE /api/admin/claims/:id` and `DELETE /api/admin/cash-gifts/:id` release one row and write one audit row in the same batch. They return 204 or 404.
- [ ] `GET /api/admin/guests.csv` returns one row per reservation or cash choice, with formula cells escaped and commas quoted.
- [ ] Guest routes never return an email. A test proves it for `/api/list` and `/api/me`.
- [ ] Vitest on real D1 covers the list, release and its audit row, and the CSV escaping.
