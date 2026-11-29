# 02 — Change the family PIN

**What to build:** Organisers change the PIN. Guests are signed out within 60 seconds and keep their gifts. New invites carry the new PIN. Spec: `docs/specs/12-settings.md`.

**Blocked by:** 01 — Edit the page text.

**Status:** to do

- [ ] An additive migration adds `settings.pin_cipher`.
- [ ] `POST /api/admin/settings/pin` stores the HMAC and the AES-GCM cipher, bumps `pin_version`, and logs the change without the PIN.
- [ ] The PIN check and the invite use the stored PIN when set, else `FAMILY_PIN`.
- [ ] The Settings page has a "Change family PIN" form: numeric, entered twice, with a warning.
- [ ] Vitest: the old PIN fails, the new one passes, the version bumps, the invite shows the new PIN.
- [ ] e2e: an old session goes to `/pin`, the new PIN works, the guest's gift is still theirs.
