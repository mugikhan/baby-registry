# 03 — Approval queue in the CMS

**What to build:** Organisers approve a suggestion into a draft item they edit and publish, or reject it. Spec: `docs/specs/13-suggestions.md`.

**Blocked by:** 01 — Suggestions API with the duplicate check.

**Status:** to do

- [ ] `GET /api/admin/suggestions`, `POST .../approve` and `POST .../reject` behind Access, each change with audit rows.
- [ ] Approve creates a draft gift and opens the editor with the fields filled.
- [ ] A "Suggestions" page with the guest's name, and a pending count in the nav.
- [ ] Vitest covers approve and reject. e2e: approve, edit, publish, and guests see the item; 403 without a token.
