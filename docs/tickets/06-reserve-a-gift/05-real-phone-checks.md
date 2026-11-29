# 05 — Real-phone checks

**What to build:** Proof on production that reserving works for the people it's for. Spec: `docs/specs/06-reserve-a-gift.md`.

**Blocked by:** 04 — WhatsApp manage link.

**Status:** to do

- [ ] Each new endpoint stays well under 10 ms CPU on a warm isolate, measured as in spec 04. The spec records the numbers.
- [ ] The developer reserves a gift on a real phone in under 60 seconds, from the WhatsApp link to "It's reserved for you".
- [ ] A relative aged 65 or older reserves a gift on their own phone, unassisted. The spec records the result and any fixes it led to.
