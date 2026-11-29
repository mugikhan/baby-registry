# 03 — "Send me a confirmation"

**What to build:** Guests can give an email and tick "Send me a confirmation" when they reserve or give cash. Spec: `docs/specs/14-guest-emails.md`.

**Blocked by:** 01 — Email sender with outbox and Resend transports.

**Status:** to do

- [ ] Both sheets have an optional email and a tick box, off by default, shown only with an email and only when email is enabled.
- [ ] `POST /api/claims` and `POST /api/funds` accept `email` and `confirm`. A new claim or choice with both sends one confirmation with a manage link. A repeat sends nothing. A send failure never fails the reservation.
- [ ] An email on a gift reservation updates `guests.email`.
- [ ] Vitest and e2e: a ticked reservation puts one message in the outbox; an unticked one puts none.
