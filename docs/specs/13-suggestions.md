# Spec 13: Suggestions

Slice 13 of the [PRD](../../Baby%20Registry%20—%20PRD.md) delivery plan. Covers FR-13, FR-14 and FR-15. Status: ready for agent.

## Problem Statement

Guests sometimes know a better gift than the ones on the list. Today they can only tell the organisers on WhatsApp, and the idea gets lost. Suggestions must not duplicate items already listed, and bots or one keen guest must not flood the organisers.

## Solution

A guest taps "Suggest a gift" and enters a title, plus an optional link, category and note. As they type, the form warns when a listed item or a pending suggestion looks the same. The server checks again. Suggestions wait in a CMS queue. An organiser approves one, edits it in the normal item editor and publishes it, or rejects it.

## User Stories

1. As a guest, I want to suggest a gift with just a title, so that sharing an idea is quick.
2. As a guest, I want to add a link, category and note if I like, so that the organisers know what I mean.
3. As a guest, I want a warning while I type when the item is already listed, so that I don't suggest a duplicate.
4. As a guest, I want to see my pending suggestions, so that I know they arrived.
5. As an organiser, I want suggestions in a queue, so that nothing appears on the list without our approval.
6. As an organiser, I want to approve a suggestion into a draft item I can edit, so that it fits the list before guests see it.
7. As an organiser, I want to reject a suggestion, so that it leaves the queue.
8. As an organiser, I want each guest limited to 5 pending suggestions, so that one guest can't flood us.
9. As an organiser, I want bots kept out with Turnstile and a daily limit per IP, so that the queue stays real.

## Implementation Decisions

**Data**

- One migration adds `suggestions`:
  - `id`, `guest_id`, `title`, `title_norm`, `link`, `link_norm`, `category_id` (nullable), `note`, `status` ('pending', 'approved' or 'rejected'), `created_at` and `decided_at`;
  - an index on `title_norm`, and an index on (`guest_id`, `status`).
- The PRD says a rejected suggestion is removed. It is kept with status 'rejected' instead, so the per-guest limit and the audit trail stay honest. Slice 15 anonymises it with the guest.

**Normalising and the duplicate check**

- `title_norm`: lowercase, accents stripped, non-letters and non-digits turned to spaces, spaces collapsed, and a trailing plural "s" dropped from each word. "Hooded Towels!" becomes "hooded towel".
- `link_norm`: lowercase host without `www.`, the path without a trailing slash, and no query or fragment.
- A suggestion is a duplicate when:
  - its `title_norm` equals, contains or is contained in the `title_norm` of a non-archived item or a pending suggestion, with the shorter one at least 4 characters; or
  - its `link_norm` equals theirs.
- `GET /api/suggestions/check?title=&link=` returns up to 3 matches by title for the live warning. It is debounced on the client and rate-limited per IP.
- `POST /api/suggestions` repeats the check and returns 409 with the matches on a duplicate.

**Limits**

- Turnstile on the suggest form, as on the PIN page.
- Each guest may have at most 5 pending suggestions. The 6th gets 429 with a plain message.
- Each IP may make at most 20 suggestions per day, through `rate_limits`.
- Field limits: title 3–80, https link up to 500, note up to 280.
- A guest without a guest cookie gives a name, as when reserving. The same rollback applies when the suggestion is refused.

**Organiser**

- `GET /api/admin/suggestions?status=pending` lists the queue.
- `POST /api/admin/suggestions/:id/approve` creates a draft gift from the suggestion (title, link, note, category or the first category, qty 1), marks the suggestion approved, writes audit rows, and returns the new item id. The CMS then opens the item editor.
- `POST /api/admin/suggestions/:id/reject` marks it rejected, with an audit row.
- A "Suggestions" page in the CMS shows the queue with the guest's name, and a count badge in the nav.

**Guest UI**

- A "Suggest a gift" button below the list and on "Your gifts" opens a sheet with title, link, category select, note and Turnstile. The duplicate warning shows under the title as the guest types: "Already on the list: Hooded towels".
- "Your gifts" lists the guest's pending suggestions.

## Testing Decisions

- **Unit:** title and link normalising, and the duplicate rules.
- **Vitest on real D1:** "towel" matches "Hooded towels"; the server refuses a duplicate and a 6th pending suggestion; the 21st per IP in a day is refused; approve creates a draft item and audit rows; reject keeps the row as rejected.
- **Playwright e2e:** typing "towel" warns about "Hooded towels"; a new suggestion appears on "Your gifts" and in the CMS queue; approving opens the editor with the fields filled; publishing shows it to guests.
- **Prior art:** the Turnstile test keys and `e2e/pin.spec.ts`, `test/claims.test.ts`.

## Out of Scope

- Telling the guest by email when a suggestion is approved.
- Editing a suggestion after sending it.

## Further Notes

- Follow CLAUDE.md: load `/typescript-best-practices` before writing TypeScript, and parse every body with Zod.
- The `suggestions` migration is additive.
- Guest JS stood at 167.5 KB gz after slice 12, against a 170 KB budget. The suggest sheet and its Turnstile widget load on demand with a dynamic import when the guest taps "Suggest a gift", so the list's first load doesn't grow. The PR reports the first-load size and the on-demand chunk separately.
