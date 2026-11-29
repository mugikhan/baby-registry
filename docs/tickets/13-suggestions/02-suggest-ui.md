# 02 — Suggest a gift from the guest pages

**What to build:** A guest opens "Suggest a gift", sees a live duplicate warning, sends it, and sees it pending on "Your gifts". Spec: `docs/specs/13-suggestions.md`.

**Blocked by:** 01 — Suggestions API with the duplicate check.

**Status:** to do

- [ ] "Suggest a gift" below the list and on "Your gifts" opens a sheet with title, link, category, note and Turnstile.
- [ ] The duplicate warning shows under the title as the guest types.
- [ ] "Your gifts" lists pending suggestions.
- [ ] e2e: typing "towel" warns about "Hooded towels"; a sent suggestion shows on "Your gifts".
- [ ] The PR states the guest JS size before and after.
