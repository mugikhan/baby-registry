# 02 — Reserve from the card

**What to build:** A guest taps "I'll bring this", gives their name once in a bottom sheet, and sees the card change straight away. Later reservations are one tap. Their own gifts look like theirs, and the header pill counts them. Spec: `docs/specs/06-reserve-a-gift.md`.

**Blocked by:** 01 — Reserve API and guest identity.

**Status:** done

- [x] The first tap opens a bottom sheet that asks only for a name, with a one-line POPIA note. It confirms with "It's reserved for you".
- [x] When `/api/me` already has a name, the tap reserves at once and shows a short confirmation.
- [x] A 409 shows "Someone just took this", and the list refreshes.
- [x] After a reserve, the client refetches `/api/list` and `/api/me`, so the card and the pill update together. A gift this guest just took runs the postmark stamp-in.
- [x] `ItemCard` gains the "yours" state from DESIGN.md: a red pill with a filled heart and "You're bringing this", and the airmail chevron on the top edge. The button shows no second reserve.
- [x] The header pill shows the count from `/api/me`.
- [x] The sheet has 18 px text, 48 px tap targets, a labelled input and a focus trap. It works at 360 px.
- [x] The PR states the guest JS size before and after. The guest bundle stays under 170 KB gz.
- [x] e2e: reserve with a name and the card shows "Taken by <name>"; a second reserve is one tap; the pill shows the count; a taken gift shows "Someone just took this".

**Notes:**

- The "yours" button is disabled and reads "Reserved for you". It keeps one full-width button per card. Ticket 03 swaps it for "I can't bring this anymore".
- Guest JS before: 157,521 bytes gzipped. After: 160,144 bytes. The sum covers every client chunk except admin, ItemForm, ItemActions and pin.
- A refused reserve for a new guest now deletes the guest row (`reserveForNewGuest` in `src/server/claims.ts`).
- The reserve e2e file runs in its own `mutating-reserve` project, because it changes the shared local D1.
