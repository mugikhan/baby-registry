# Spec 12: Settings

Slice 12 of the [PRD](../../Baby%20Registry%20—%20PRD.md) delivery plan. Covers FR-19, FR-21 and the FR-18e activity log viewer. Status: ready for agent.

## Problem Statement

The page heading, the welcome message and the cash note can only change with a migration and a redeploy. The family PIN comes from a deploy secret, so changing it needs the developer. If the PIN leaks beyond the family, the organisers can't lock everyone out. Every CMS change is logged, but nobody can read the log.

## Solution

A "Settings" page in the CMS edits the heading, the welcome message and the cash note. It changes the family PIN, which signs every guest out within 60 seconds. Guests keep their reservations, because their guest identity is separate. An "Activity" page lists who changed what, and when.

## User Stories

1. As an organiser, I want to edit the page heading, so that it reads the way we like.
2. As an organiser, I want to write a welcome message, so that guests feel welcome when the list opens.
3. As an organiser, I want to edit the "how to give cash" note, so that guests know how to give.
4. As an organiser, I want to change the family PIN, so that I can lock out people who shouldn't have it.
5. As an organiser, I want every guest signed out within a minute of a PIN change, so that the old PIN stops working fast.
6. As a guest signed out by a PIN change, I want my gifts still mine after I enter the new PIN, so that nothing is lost.
7. As an organiser, I want the WhatsApp invite to carry the new PIN, so that new invites work.
8. As an organiser, I want to see who changed what and when, so that we can trace mistakes.
9. As an organiser, I want to filter the activity by items, categories, guests or settings, so that I find a change quickly.

## Implementation Decisions

**Data**

- One additive migration adds `settings.pin_cipher` (text, nullable).
- A PIN change stores two values:
  - `pin_hmac`: the HMAC of the PIN with the session secret, which the PIN check compares against;
  - `pin_cipher`: the PIN encrypted with AES-GCM, using a key derived from the session secret, so the invite can show it.
- A 4-digit PIN has only 10,000 values, so the HMAC alone protects little. The rate limits do the real work, as the PRD's security table says. Encryption keeps the PIN out of plain text in D1 and in backups.
- While `pin_hmac` is null, the PIN check and the invite keep using the `FAMILY_PIN` binding. That keeps today's production working until the first change.
- A PIN change bumps `pin_version` in the same write. `has-session.ts` already caches the version for 60 seconds.
- `audit_log.entity` gains 'settings'. A PIN change logs `{ pin: "changed" }`, never the PIN.

**Server**

- One admin settings module:
  - read settings: title, welcome and cash note, never the PIN;
  - update text: title 1–60, welcome up to 500, cash note up to 500;
  - change PIN: exactly 4 digits, entered twice;
  - list activity: newest first, 50 per page, with an optional entity filter and a `before` cursor.
- Endpoints under `/api/admin/` behind Access, Zod-parsed:
  - `GET` and `PATCH /api/admin/settings`;
  - `POST /api/admin/settings/pin`;
  - `GET /api/admin/activity?entity=&before=`.
- `attemptPin` takes the expected PIN check from settings when set, else from the binding.
- `GET /api/admin/invite` (slice 11) decrypts `pin_cipher` when set.
- `/api/list` gains `welcome`. The guest page shows it under the heading when it isn't empty.

**UI**

- "Settings" page: a text form with Save, and a separate "Change family PIN" form. The PIN form uses `inputmode=numeric`, takes the PIN twice, and warns that every guest must enter the new PIN within a minute.
- "Activity" page: a list of entries with the organiser's email, a plain sentence such as "changed Pram: qty 1 → 2", and the time in South African time. Entity filter chips and "Show older".

## Testing Decisions

- Good tests check what an organiser or guest sees, and what the API returns.
- **Vitest on real D1:** text limits; a PIN change makes the old PIN fail and the new one pass, bumps the version, and logs no PIN; the invite shows the new PIN; activity pages and filters work.
- **Playwright e2e:** an edited heading and welcome show to guests; after a PIN change, a guest session older than the change is sent to `/pin`, the new PIN works, and the guest's gift is still theirs; the activity page lists the change; no token gives 403.
- The 60-second cache would slow the e2e. Tests reset the cached version through the existing test seam, or wait it out, whichever the code allows. No production bypass is added.
- **Prior art:** `test/pin-attempt.test.ts`, `test/settings.test.ts`, `e2e/pin.spec.ts`.

## Out of Scope

- Changing the event date or the parents' names line.
- Multiple PINs.

## Further Notes

- Follow CLAUDE.md: load `/typescript-best-practices` before writing TypeScript, and parse every body with Zod.
- `pin_cipher` is additive. The old Worker ignores it.
