# Spec 15: POPIA deletion

Slice 15 of the [PRD](../../Baby%20Registry%20—%20PRD.md) delivery plan. Covers the personal data row of the PRD's security table. Status: ready for agent.

## Problem Statement

The registry holds guests' names, emails and messages. South Africa's POPIA asks us to keep personal data only as long as we need it. The PRD promises to delete it about 90 days after the event, around 30 Apr 2027. The organisers still want to know which gifts were given, without knowing who gave them.

## Solution

The CMS Settings page gets a "Delete guest details" section. After the delete date, an organiser types DELETE to confirm, and the Worker anonymises every guest in place. It clears names, emails, messages and every device token and link. Reservations and cash choices stay as anonymous rows, so the item history stays. Before the delete date the button is disabled and shows the date.

## User Stories

1. As an organiser, I want one button that removes every guest's personal details, so that we keep our POPIA promise.
2. As an organiser, I want the button to need a typed confirmation, so that nobody presses it by accident.
3. As an organiser, I want it disabled before 30 Apr 2027, so that we don't delete details we still need for thank-you notes.
4. As an organiser, I want the item history kept, so that we still know what was given.
5. As an organiser, I want the deletion in the activity log, so that we can show when it happened.
6. As a guest, I want my name, email and messages gone after the deletion, so that my data isn't kept for ever.

## Implementation Decisions

- Guests are anonymised in place, because claims, cash choices and suggestions point at them. Deleting rows would break the history.
- One D1 batch, in this order:
  - `guests`: name becomes "Guest <id>", email becomes NULL, and `device_token_hash` becomes a random value, because it is NOT NULL and unique;
  - `guest_devices` and `magic_links`: delete every row, so every guest cookie and link stops working;
  - `claims.note` and `cash_gifts.note`: set to NULL;
  - `suggestions`: the guest link stays, and the note is cleared;
  - `email_outbox`: delete every row;
  - `audit_log`: one row with entity 'guest', action 'guests.anonymise' and the counts. No names.
- `audit_log.diff_json` rows written by slice 9 releases hold guest names. The batch rewrites those diffs to drop the name field.
- `DELETE_AFTER` is a named constant, 2027-04-30T00:00:00+02:00. The server refuses earlier requests with 409. Tests pass a clock, so no bypass flag exists.
- `POST /api/admin/guests/anonymise` with `{ confirm: "DELETE" }`, behind Access. It returns the counts.
- The guest list (slice 9) then shows "Guest 12" for each anonymised guest.
- The runbook gains a line saying to take a backup with the slice 11 script before pressing the button, and to delete that backup within 30 days.

## Testing Decisions

- **Vitest on real D1:** with a clock after the date, no name, email, note or token remains in any table, and the claim and cash choice counts are unchanged. Before the date it returns 409. A wrong confirmation is refused. Audit diffs hold no names afterwards. An old guest cookie and manage link stop working.
- **Playwright e2e:** the button is disabled with the date shown (the real clock is before the date); 403 without a token.
- **Prior art:** `test/admin-items.test.ts`, `test/magic-links.test.ts`.

## Out of Scope

- Deleting one guest on request. Organisers can do that by hand from the guest list later if anyone asks.
- Automatic deletion on a schedule.

## Further Notes

- Follow CLAUDE.md: load `/typescript-best-practices` before writing TypeScript.
- No migration is needed.
