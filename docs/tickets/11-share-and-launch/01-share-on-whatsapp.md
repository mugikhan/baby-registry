# 01 — Share on WhatsApp from the CMS

**What to build:** Organisers open WhatsApp with an invite that holds the guest link and the family PIN. Spec: `docs/specs/11-share-and-launch.md`.

**Blocked by:** None — can start immediately.

**Status:** to do

- [ ] `GET /api/admin/invite` returns the invite text with `GUEST_ORIGIN` and the PIN, behind Access, with `no-store`.
- [ ] The CMS item list shows the message, "Share on WhatsApp" and "Copy message".
- [ ] Guest pages have no share button.
- [ ] Vitest covers the text. e2e covers the pre-filled wa.me link, the copy, and 403 without a token.
