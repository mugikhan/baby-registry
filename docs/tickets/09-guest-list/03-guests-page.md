# 03 — Guests page in the CMS

**What to build:** A "Guests" page where organisers see who is bringing what, release a reservation, copy a manage link and download the CSV, on a phone or a desktop. Spec: `docs/specs/09-guest-list.md`.

**Blocked by:** 02 — Copy a guest's manage link.

**Status:** to do

- [ ] The CMS nav links to "Guests". Guests show as cards at 390 px and as table rows on wide screens.
- [ ] Each claim and cash choice has "Release" with a confirm dialog naming the guest and the item.
- [ ] "Copy manage link" copies the URL and says it lasts 7 days, or shows it in a read-only field when the clipboard is blocked.
- [ ] A name search and "Download CSV". Archived items carry an "Archived" badge.
- [ ] e2e with signed tokens: the page lists a guest's gift and fund; release frees the gift for guests; a copied link logs a fresh browser in; an expired organiser link shows the friendly page; the CSV has the right rows; no token gives 403; the page works at 390 px.
