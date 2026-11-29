# 01 — Suggestions API with the duplicate check

**What to build:** A guest can send a suggestion through the API. The server refuses duplicates and enforces the limits. Spec: `docs/specs/13-suggestions.md`.

**Blocked by:** None — can start immediately.

**Status:** to do

- [ ] A migration adds `suggestions` with the spec's columns and indexes.
- [ ] Title and link normalising and the duplicate rules live in one module with unit tests.
- [ ] `GET /api/suggestions/check` returns up to 3 title matches, rate-limited per IP.
- [ ] `POST /api/suggestions` needs Turnstile, checks duplicates (409), 5 pending per guest (429) and 20 per IP per day (429), and uses the new-guest rollback.
- [ ] Vitest on real D1: "towel" matches "Hooded towels"; duplicate, 6th pending and 21st per IP are refused.
