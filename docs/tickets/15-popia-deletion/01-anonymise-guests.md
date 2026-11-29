# 01 — Anonymise guest details

**What to build:** After 30 Apr 2027, an organiser types DELETE and every guest's personal details go, while the item history stays. Spec: `docs/specs/15-popia-deletion.md`.

**Blocked by:** None — can start immediately.

**Status:** to do

- [ ] `POST /api/admin/guests/anonymise` with `{ confirm: "DELETE" }` runs the spec's batch, behind Access, and returns the counts.
- [ ] Before `DELETE_AFTER` it returns 409. A wrong confirmation returns 400.
- [ ] Audit diffs keep no guest names. One audit row records the deletion.
- [ ] The Settings page has a "Delete guest details" section, disabled with the date shown before it.
- [ ] The runbook says to back up first and delete that backup within 30 days.
- [ ] Vitest with a clock after the date: no personal data remains; counts are unchanged; old cookies and links fail. Before the date: 409.
- [ ] e2e: the button is disabled with the date; 403 without a token.
