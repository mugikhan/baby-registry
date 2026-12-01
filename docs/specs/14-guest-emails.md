# Spec 14: Guest-requested emails

Slice 14 of the [PRD](../../Baby%20Registry%20—%20PRD.md) delivery plan. Covers FR-17 (the email part) and FR-23. The SES identity, its access key and the mail.mugikhan.com DNS records are slice 16. Amazon SES replaced Resend on 1 Dec 2026, because the domain was already set up there. Status: ready for agent.

## Problem Statement

A guest who reserved on one phone and didn't save their WhatsApp link has no way back to their gifts on a new phone. Some guests also want a confirmation email to remember what they promised. The site must send only emails a guest asked for, and must not reveal whether an email address belongs to a guest.

## Solution

On "Your gifts", a guest with no gifts on this device can ask for their manage link by email. If that email belongs to a guest, the site sends a 7-day link. The page says the same thing either way. The reserve and give-cash sheets gain an optional email and a "Send me a confirmation" tick box, off by default. The confirmation includes the guest's manage link. All sending goes through one sender module. Tests and previews use a fake sender that keeps messages in an outbox table. Production sends through Amazon SES once slice 16 sets the keys, and hides the email features until then.

## User Stories

1. As a guest on a new phone, I want to get my manage link by email, so that I can reach my gifts again.
2. As a guest, I want the same message whether or not my email is known, so that nobody can test which emails are guests.
3. As a guest, I want the emailed link to work for 7 days, so that I can use it more than once.
4. As a guest reserving a gift, I want to give my email if I choose, so that the organisers can thank me.
5. As a guest, I want to tick "Send me a confirmation", so that I have a record of what I promised.
6. As a guest who doesn't tick it, I want no email at all, so that the site never spams me.
7. As an organiser, I want email requests rate-limited and behind Turnstile, so that nobody uses the site to spam people.
8. As an organiser, I want the email features hidden until Amazon SES is set up, so that guests never wait for an email that won't come.

## Implementation Decisions

**Sender**

- One email module exposes `sendEmail({ to, subject, text, html })`. It picks a transport from config:
  - `ses`: a signed POST to `https://email.<AWS_SES_REGION>.amazonaws.com/v2/email/outbound-emails`, using `AWS_SES_ACCESS_KEY_ID` and `AWS_SES_SECRET_ACCESS_KEY`, from `EMAIL_FROM` with `EMAIL_REPLY_TO`;
  - `outbox`: insert into an `email_outbox` table (`id`, `to`, `subject`, `text`, `created_at`), for local dev, tests and previews;
  - `off`: email is disabled.
- `EMAIL_MODE` selects it: `outbox` in `.dev.vars.example` and previews, and `off` in production until slice 16 sets `ses` and the keys. Bindings are parsed with Zod. `ses` needs the access key, the secret, the region, the sender address and the reply-to address.
- `GET /api/email-status` returns `{ enabled }`, so the guest UI can hide the email features when the mode is `off`.
- Templates are plain text with a simple HTML twin, and no images or tracking. The emails say "Ayesha & Mughees' baby registry".

**Manage link by email (FR-17)**

- `POST /api/me/email-link` with `{ email, turnstileToken }`:
  - always returns 202 with the same body;
  - when a guest has that email, it issues a magic link with source 'email' that expires in 7 days, and sends it.
- Limits: Turnstile; 3 requests per email address per hour and 10 per IP per hour, through `rate_limits`. The limit key holds the email's hash, never the address.
- `magic_links.source` gains 'email'.

**Confirmation (FR-23)**

- Both sheets gain an optional email field and a "Send me a confirmation" tick box, off by default. The tick box shows only when the guest enters an email.
- `POST /api/claims` and `POST /api/funds` accept `email` and `confirm`. On a new claim or choice with `confirm` true and an email, the server sends one confirmation with the item title, the cash note for funds, and a fresh manage link (source 'email', 7 days). A repeat claim sends nothing.
- A sending failure is logged and never fails the reservation.

## Testing Decisions

- **Vitest on real D1 with the outbox transport:** a known email gets one message with a working link; an unknown email gets none, with the same response; the limits trip; a confirmation is sent only when ticked and an email is given; a repeat claim sends nothing; `off` hides the features and sends nothing; the SES transport builds the right request (with a stubbed `fetch`).
- **Playwright e2e:** request a link on a fresh browser, read it from the outbox through local D1, and open it to see the guest's gifts; reserve with "Send me a confirmation" and find one message in the outbox; reserve without it and find none.
- **Prior art:** `test/magic-links.test.ts`, the Turnstile test keys, and the slice 6 manage-link e2e.

## Out of Scope

- The SES identity, access key, sender domain and DNS records (slice 16).
- Organiser emails and digests (later, not v1).

## Further Notes

- Follow CLAUDE.md: load `/typescript-best-practices` before writing TypeScript, and parse every body and binding with Zod.
- `email_outbox` is created in every environment, but production never writes to it.
- Slice 15's deletion clears emails from `email_outbox` too.
