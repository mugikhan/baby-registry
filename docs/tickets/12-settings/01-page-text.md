# 01 — Edit the page text

**What to build:** Organisers edit the heading, welcome message and cash note, and guests see the change. Spec: `docs/specs/12-settings.md`.

**Blocked by:** None — can start immediately.

**Status:** to do

- [ ] `GET` and `PATCH /api/admin/settings` read and update title, welcome and cash note within the spec's limits, with one audit row per change.
- [ ] `/api/list` carries `welcome`, and the guest page shows it under the heading when set.
- [ ] A CMS "Settings" page edits the three fields at 390 px.
- [ ] Vitest covers limits and audit rows. e2e shows an edited heading and welcome to guests.
