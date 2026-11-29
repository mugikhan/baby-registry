# 02 — Give cash from the card and "Your gifts"

**What to build:** A guest taps "Give cash", fills a short sheet, reads how to give the cash, and later withdraws from "Your gifts". Spec: `docs/specs/07-cash-funds.md`.

**Blocked by:** 01 — Give cash API.

**Status:** to do

- [ ] The sheet gains a fund mode: name (prefilled when known), optional email, optional message and the POPIA note. Confirm shows the cash note.
- [ ] A fund this guest chose shows the "yours" state with "You're giving", and a disabled "You're giving cash" button.
- [ ] "Your gifts" lists funds below gifts with "I'm not giving cash anymore" and a confirm step, and shows the cash note.
- [ ] The header pill counts gifts and funds together.
- [ ] No input anywhere asks for an amount.
- [ ] e2e at 360 px: give cash shows the note; the card shows "1 person is giving"; the page and `/api/list` contain no giver name; a repeat is refused; withdraw drops the count.
