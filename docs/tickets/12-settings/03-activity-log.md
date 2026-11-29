# 03 — Activity log viewer

**What to build:** Organisers read who changed what and when, filtered by kind. Spec: `docs/specs/12-settings.md`.

**Blocked by:** None — can start immediately.

**Status:** done

- [x] `GET /api/admin/activity?entity=&before=` returns 50 entries per page, newest first.
- [x] An "Activity" page shows the organiser, a plain sentence and South African time, with filter chips and "Show older".
- [x] Vitest covers paging and filters. e2e shows a fresh change on the page, and 403 without a token.
