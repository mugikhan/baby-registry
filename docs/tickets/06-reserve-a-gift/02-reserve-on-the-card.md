# 02 — Reserve from the card

**What to build:** A guest taps "I'll bring this", gives their name once in a bottom sheet, and sees the card change straight away. Later reservations are one tap. Their own gifts look like theirs, and the header pill counts them. Spec: `docs/specs/06-reserve-a-gift.md`.

**Blocked by:** 01 — Reserve API and guest identity.

**Status:** to do

- [ ] The first tap opens a bottom sheet that asks only for a name, with a one-line POPIA note. It confirms with "It's reserved for you".
- [ ] When `/api/me` already has a name, the tap reserves at once and shows a short confirmation.
- [ ] A 409 shows "Someone just took this", and the list refreshes.
- [ ] After a reserve, the client refetches `/api/list` and `/api/me`, so the card and the pill update together. A gift this guest just took runs the postmark stamp-in.
- [ ] `ItemCard` gains the "yours" state from DESIGN.md: a red pill with a filled heart and "You're bringing this", and the airmail chevron on the top edge. The button shows no second reserve.
- [ ] The header pill shows the count from `/api/me`.
- [ ] The sheet has 18 px text, 48 px tap targets, a labelled input and a focus trap. It works at 360 px.
- [ ] The PR states the guest JS size before and after. The guest bundle stays under 170 KB gz.
- [ ] e2e: reserve with a name and the card shows "Taken by <name>"; a second reserve is one tap; the pill shows the count; a taken gift shows "Someone just took this".
