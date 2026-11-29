# 02 — Get your manage link by email

**What to build:** A guest on a new device asks for their manage link by email and opens it. The response never reveals whether the email is known. Spec: `docs/specs/14-guest-emails.md`.

**Blocked by:** 01 — Email sender with outbox and Resend transports.

**Status:** to do

- [ ] `POST /api/me/email-link` needs Turnstile, always returns 202, and sends a 7-day 'email' link only for a known email.
- [ ] Limits: 3 per email hash per hour and 10 per IP per hour.
- [ ] "Your gifts" offers the request when the guest has no gifts and email is enabled.
- [ ] Vitest: known gets one message, unknown none, limits trip.
- [ ] e2e: a fresh browser requests a link, reads it from the outbox, and opens it to see the gifts.
