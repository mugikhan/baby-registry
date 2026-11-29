# 01 — Email sender with outbox and Resend transports

**What to build:** One sender module that writes to an outbox table in tests and previews, sends through Resend when configured, and is off in production until slice 16. Spec: `docs/specs/14-guest-emails.md`.

**Blocked by:** None — can start immediately.

**Status:** to do

- [ ] A migration adds `email_outbox`.
- [ ] `EMAIL_MODE`, `RESEND_API_KEY` and `EMAIL_FROM` are parsed with Zod. They are wired into `alchemy.run.ts` (production `off`, previews `outbox`) and `.dev.vars.example` (`outbox`).
- [ ] `sendEmail` uses the chosen transport. `GET /api/email-status` returns `{ enabled }`.
- [ ] Vitest: the outbox stores a message; `off` sends nothing; the Resend transport builds the right request with a stubbed `fetch`.
