# Spec 07: Cash funds

Slice 7 of the [PRD](../../Baby%20Registry%20—%20PRD.md) delivery plan. Covers FR-10, FR-11 and FR-12. Status: ready for agent.

## Problem Statement

Some guests would rather give money than a gift. The list already shows cash funds, but the "Give cash" button does nothing. The organisers want to know who plans to give cash, so they can thank them. They never want amounts recorded or shown, and other guests must never see who is giving.

## Solution

A guest taps "Give cash" on a fund. A bottom sheet asks for their name, an optional email and an optional message. After they confirm, the sheet shows the organisers' "how to give cash" text. The fund card shows only a count, such as "3 people are giving". The guest sees the fund on "Your gifts" and can withdraw from there. The guest identity from slice 6 carries over, so a guest who already reserved a gift isn't asked for their name again.

## User Stories

1. As a guest, I want to tap "Give cash" on a fund, so that the organisers know I'm giving money.
2. As a guest, I want to give only my name, and an email and message if I choose, so that it takes under a minute.
3. As a guest who already reserved a gift, I want my name filled in, so that I don't type it again.
4. As a guest, I want to see how to give the cash straight after I choose, so that I know what to do next.
5. As a guest, I want no amount asked for anywhere, so that I don't feel judged.
6. As a guest, I want the fund card to show only how many people are giving, so that nobody sees who gave.
7. As a guest, I want my own funds marked as mine on the list, so that I remember what I chose.
8. As a guest, I want a second "Give cash" on the same fund to change nothing, so that I'm not counted twice.
9. As a guest, I want my funds listed on "Your gifts" with a way to withdraw, so that I can change my mind.
10. As an organiser, I want each cash choice tied to the guest identity, with the optional email and message stored, so that we can thank people.
11. As an organiser, I want no giver name, email or message in any guest page or guest API response, so that the count is all guests learn.

## Implementation Decisions

**Data**

- `cash_gifts` already exists with UNIQUE(item_id, guest_id) and no amount column. No column for amounts is ever added.
- An optional email goes in `guests.email`. A later email replaces an earlier one. An empty field leaves the stored email alone.
- The optional message goes in `cash_gifts.note`, up to 280 characters.
- One migration seeds `settings.cash_note` with neutral text, only where it is still empty: "Thank you! Please bring cash in a card to the shower, or ask us for our bank details." The repo is public, so no bank details go in it. Organisers edit the text in slice 12.

**Server**

- The claims module gains fund choices, beside gift claims:
  - choose a fund: insert into `cash_gifts` only when the item is a published fund;
  - withdraw: delete only the cookie owner's choice.
- `POST /api/funds` takes `{ itemId, name?, email?, message? }`, parsed by a strict Zod schema. Email is a valid address up to 254 characters, or absent.
  - The name rules match `POST /api/claims`: required only for a new guest. A refused choice by a new guest deletes the new guest row and sets no cookie.
  - It returns 201 for a new choice, 200 when the guest already chose this fund, and 404 for anything that isn't a published fund.
  - The success body carries the cash note.
- `DELETE /api/funds/:itemId` withdraws only the cookie owner's choice, and returns 404 for anyone else.
- `/api/list` keeps returning only the giver count for funds. A test proves no guest name appears in it.

**UI**

- The reserve sheet gains a fund mode: name (prefilled and editable when known), email (optional, `type=email`), message (optional) and a one-line POPIA note. Confirm shows the cash note and a Done button.
- A guest with a name still sees the sheet for a fund, because email and message are optional extras worth offering.
- The fund card's "yours" state matches gifts: the red "You're giving" pill and the airmail chevron. Its button reads "You're giving cash" and is disabled.
- "Your gifts" lists funds below gifts, each with "I'm not giving cash anymore" and the same confirm step as a gift cancel. It also shows the cash note.
- The header pill counts gifts and funds together.

## Testing Decisions

- Good tests check what a guest sees and what the API returns.
- **Vitest on real D1:** choose stores the note and email; a repeat choice changes nothing; a gift, draft or archived item refuses; withdraw removes only the owner's choice; the guest list has no names for funds.
- **Playwright e2e at 360 px:** "Give cash" with name, email and message shows the cash note; the card shows "1 person is giving"; the list HTML and `/api/list` contain no giver name; a second choice is refused; "Your gifts" lists the fund and withdraw drops the count; no input anywhere has an amount.
- **Prior art:** `test/claims.test.ts` and `e2e/reserve.spec.ts` from slice 6.

## Out of Scope

- The organiser view of givers, emails and messages (slice 9).
- Editing the cash note in the CMS (slice 12).
- Confirmation emails (slice 14).

## Further Notes

- Follow CLAUDE.md: load `/typescript-best-practices` before writing TypeScript, and parse every body with Zod.
- The cash note migration is additive and safe for the old Worker.
