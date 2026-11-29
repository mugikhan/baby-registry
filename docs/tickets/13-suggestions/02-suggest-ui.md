# 02 — Suggest a gift from the guest pages

**What to build:** A guest opens "Suggest a gift", sees a live duplicate warning, sends it, and sees it pending on "Your gifts". Spec: `docs/specs/13-suggestions.md`.

**Blocked by:** 01 — Suggestions API with the duplicate check.

**Status:** done

- [x] "Suggest a gift" below the list and on "Your gifts" opens a sheet with title, link, category, note and Turnstile.
- [x] The duplicate warning shows under the title as the guest types.
- [x] "Your gifts" lists pending suggestions.
- [x] e2e: typing "towel" warns about "Hooded towels"; a sent suggestion shows on "Your gifts".
- [x] The PR states the guest JS size before and after.

Notes:

- Guest JS, gzipped. First load of `/` (entry, `/` route and static imports): 160.3 KB before, 161.2 KB after.
- On-demand `SuggestSheet` chunk: 3.1 KB. It loads on the tap, with the Turnstile script.
- The old method (sum of all non-admin chunks) gave 162.8 KB before and 166.9 KB after. The after figure includes the on-demand chunk.
- The PR body repeats these numbers.
