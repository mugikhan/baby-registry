# Spec 09: Guest list

Slice 9 of the [PRD](../../Baby%20Registry%20—%20PRD.md) delivery plan. Covers FR-20 without the email part. Status: ready for agent.

## Problem Statement

Guests can now reserve gifts and choose cash funds, but the organisers can't see who did what. They need to know who is bringing which gift and who is giving cash, so they can thank people. Sometimes a guest asks them to free a gift, or a guest has lost their phone and needs their manage link.

## Solution

The CMS gains a "Guests" page. It lists every guest with their name, email, the gifts they're bringing, the funds they chose and their messages. Organisers can filter it, download it as a CSV, release any reservation or cash choice, and copy a guest's manage link to send on WhatsApp.

## User Stories

1. As an organiser, I want to see every guest with what they're bringing, so that I know who to thank for what.
2. As an organiser, I want to see each guest's email and messages, so that I can reply.
3. As an organiser, I want to see who chose each fund, so that I can thank cash givers.
4. As an organiser, I want reservations on archived items still listed, so that no promise disappears from my view.
5. As an organiser, I want to search guests by name, so that I find someone quickly.
6. As an organiser, I want a CSV download, so that I can keep a copy or make a thank-you list.
7. As an organiser, I want to release any reservation or cash choice, so that I can fix mistakes for guests.
8. As an organiser, I want a release recorded in the activity log, so that we know who did it.
9. As an organiser, I want to copy a guest's manage link, so that I can send it on WhatsApp to a guest who lost access.
10. As an organiser, I want copied links to expire after 7 days, so that an old message can't be used for long.
11. As a guest, I want an expired link to show a friendly page, so that I know what to do next.
12. As an organiser, I want the guest list to work on my phone at 390 px, so that I can check it at the shower.

## Implementation Decisions

**Data**

- One additive migration adds `magic_links.source`, text NOT NULL DEFAULT 'self', for 'self' or 'organiser'. Slice 14 adds 'email'.
- Issuing a link replaces only the guest's links of the same source. A copied organiser link never kills the guest's own WhatsApp link.
- Organiser links expire 7 days after they are made. Each copy makes a new token, so the organiser always gets a working link.
- `audit_log.entity` gains 'claim', 'cash_gift' and 'guest' in the TypeScript enum. The column is plain text, so no migration is needed.

**Server**

- One admin guests module, beside the admin items module:
  - list guests with their claims and cash choices, including those on archived or draft items, each with item title, item status, note and date;
  - release a claim or cash choice by id, in one batch with its audit row;
  - issue an organiser manage link and return its URL.
- Endpoints under `/api/admin/` behind the Access check, Zod-parsed, plain JSON:
  - `GET /api/admin/guests?q=`;
  - `DELETE /api/admin/claims/:id` and `DELETE /api/admin/cash-gifts/:id`, each 204 or 404;
  - `POST /api/admin/guests/:id/link` returns `{ url }`;
  - `GET /api/admin/guests.csv` returns `text/csv` with a dated filename.
- The manage link URL uses the guest host, not the admin host. A new binding `GUEST_ORIGIN` holds it: the production workers.dev URL until slice 16 moves it to registry.mugikhan.com, and the preview URL in previews. Local dev uses `http://localhost:3000`.
- CSV: one row per reservation or cash choice, plus one row for a guest with neither. Columns: guest, email, type (gift or cash), item, item status, message, date. Cells that start with `=`, `+`, `-` or `@` get a leading `'`, so a spreadsheet never runs them as formulas.
- Guest routes never return emails. A test proves `/api/list` and `/api/me` contain no email.

**UI**

- A "Guests" page in the CMS nav. Each guest is a card on phones and a table row on wide screens: name, email, gifts, funds and messages.
- Each claim and cash choice has "Release", with a confirm dialog that names the guest and the item.
- Each guest has "Copy manage link". It copies to the clipboard and shows "Link copied, valid for 7 days". If the clipboard is blocked, it shows the link in a read-only field.
- A "Download CSV" button and a name search.
- An archived item shows an "Archived" badge next to its title.

## Testing Decisions

- Good tests check what an organiser sees and what the API returns.
- **Vitest on real D1:** the list includes claims on archived items; release removes only that row and writes one audit row; an organiser link expires in 7 days and leaves the self link working; CSV escapes formula cells and quotes commas; guest routes contain no email.
- **Playwright e2e with signed tokens:** the guests page lists a seeded guest's gift and fund; release frees the gift on the guest list; a copied link logs a fresh browser in; an expired organiser link shows the friendly page; the CSV download has the right rows; the page works at 390 px; no token gives 403.
- **Prior art:** `e2e/admin-items.spec.ts`, `test/admin-items.test.ts`, `test/magic-links.test.ts`.

## Out of Scope

- Sending the link by email (slice 14).
- Editing guest names or emails in the CMS.
- POPIA deletion (slice 15).

## Further Notes

- Follow CLAUDE.md: load `/typescript-best-practices` before writing TypeScript, and parse every param and body with Zod.
- `GUEST_ORIGIN` goes in `alchemy.run.ts`, `.dev.vars.example` and the config schema. The organiser emails stay out of the repo.
