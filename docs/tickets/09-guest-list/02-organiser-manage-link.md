# 02 — Copy a guest's manage link

**What to build:** An organiser copies a 7-day manage link for any guest, without breaking the guest's own WhatsApp link. Spec: `docs/specs/09-guest-list.md`.

**Blocked by:** 01 — Guests API, release and CSV.

**Status:** done

- [x] An additive migration adds `magic_links.source` (NOT NULL DEFAULT 'self').
- [x] Issuing a link replaces only the guest's links of the same source.
- [x] `POST /api/admin/guests/:id/link` returns a URL on `GUEST_ORIGIN` that expires in 7 days.
- [x] `GUEST_ORIGIN` is a binding in `alchemy.run.ts`, `.dev.vars.example` and the config schema.
- [x] Vitest: an organiser link expires in 7 days and leaves the self link working.
