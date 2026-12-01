# Baby Registry — PRD

Nov 25, 2026 · @Mugi Khan

A mobile-first baby registry at registry.mugikhan.com where family reserve gifts, choose to give cash and suggest items, built with TanStack Start on Cloudflare's free tier and shipped in sixteen testable vertical slices.

**Decided 25 Nov 2026:** the event is on Jan 30, 2027; the family PIN is 4 digits; cash gifts record no amounts, only who is giving; fund cards show only a count of givers; v1 has two item types (gift, cash fund); organisers manage them through a mobile-friendly CMS. DNS stays on Route 53 with the Pages proxy. A follow-up the same day moved deployment to slice 4 and the public domain to slice 10, so slices 1–3 build locally. The launch slices and the after-launch slices are fixed (see the delivery plan). The site sends only guest-requested emails.

## Overview

**Problem.** Without a shared list, guests double up on the same gifts and we can't see who is bringing what. Generic registry sites are store-bound, cluttered, and hard for older relatives to use on a phone.

**Goals**

- Guests reserve a gift in under 60 seconds on a phone, with no account.
- No gift is given twice: once its quantity is taken, it shows as taken, and by whom.
- Several guests can choose to give cash to the same fund, without any amounts being recorded or shown.
- Guests can suggest items; organisers approve them, and duplicates are blocked.
- Only people with the family PIN can see the list or act on it.
- Running cost: R0 (Cloudflare free tier, plus the free tier of an email API).

**Non-goals (v1)**

- Taking payments or recording amounts. Guests only say they're giving cash; the money is given outside the site, in a card or by EFT.
- Guest accounts or passwords.
- Buying through stores or tracking prices. Links are just examples.
- More than one registry. This is a single event for one family.

**Success measures**

- No double-booked single-quantity gifts (enforced by the database).
- 90% of guests who open the list and tap "I'll bring this" finish the reservation.
- At least one older relative (65+) reserves a gift on their own phone, unassisted, during the slice 16 launch checks.
- First load under 2.5 s (LCP) on a mid-range Android over 4G.

## Users and mobile-first UX

We design for a 360 px-wide phone first, used by someone in their 60s or 70s who opened a WhatsApp link. Desktop gets the same layout with more columns.

| User | Arrives via | Needs |
| --- | --- | --- |
| Guest (family and friends, many 55+) | WhatsApp link plus the family PIN | Find something still needed, reserve it, change their mind later |
| Organiser (Mugi and his wife) | Separate admin link behind Cloudflare Access | Curate items, approve suggestions, see who's bringing what, release a reservation |

**UX principles**

1. One main action per card: "I'll bring this" or "Give cash". Taken items turn grey, show who took them, and sink below the gifts still needed.
2. Base text 18 px, tap targets at least 48 px, contrast of at least WCAG AA (4.5:1), and no meaning carried by colour alone.
3. Each form asks only for what it needs: name (required), email (optional, to say thank you), and a message (optional). No sign-up.
4. Reserving is a bottom sheet: one screen, then a clear confirmation ("It's reserved for you").
5. The list renders on the server, so it's readable before JavaScript loads. That matters on older phones and slow connections.
6. Plain words, not jargon: "I can't bring this anymore", not "Unclaim".
7. Supported devices: iOS Safari 15+, Android Chrome from the last 4 years, and Samsung Internet. Tested at 360×640 and 390×844.
8. Theme: baby blue, sand and ocean, carried over from the prototype.

## Functional requirements

IDs (FR-x) are referenced by the slices below.

**Access**

- FR-1 Guests enter a shared 4-digit family PIN once per device, on a numeric keypad. The session lasts 90 days.
- FR-2 Organisers reach /admin only through Cloudflare Access (Google or email one-time code). The guest domain never serves admin routes.

**Browse**

- FR-3 Items are grouped by category, with filter chips, a search box and a "Still needed only" toggle.
- FR-4 Each card shows its picture, title, note, an optional "See an example" link, and its status. The picture is chosen in this order: the item's photo, then the item's emoji, then its category's emoji, then 🎁. If a photo fails to load, the card falls back to the emoji, so a card never shows a broken image.
- FR-5 The list refreshes when the tab regains focus and every 30 s while it's open, so items reserved by others appear without a reload.

**Reserve gifts**

- FR-6 A gift has a quantity (default 1). Each guest can take at most 1 slot per gift.
- FR-7 When all slots are taken, the card shows "Taken by \<names>" and the button is disabled.
- FR-8 Two guests reserving the last slot at the same moment: exactly one succeeds. The other sees "Someone just took this".
- FR-9 A guest can cancel their own reservation from "Your gifts".

**Cash funds**

- FR-10 On a fund, guests tap "Give cash" and enter only their name (required), email (optional) and an optional message. No amount is asked for or stored.
- FR-11 Fund cards show only a count ("3 people are giving"), never names, amounts or progress. Organisers see names, emails and messages.
- FR-12 After choosing a fund, the guest sees the organiser's "how to give cash" text. A guest can withdraw their choice from "Your gifts".

**Suggestions**

- FR-13 Guests suggest an item: title (required), plus optional link, category and note.
- FR-14 Duplicate check against existing items and pending suggestions (normalised title and link match), live as they type and again on the server.
- FR-15 Suggestions wait in an approval queue. On approval, the organiser can edit before publishing; on rejection the suggestion is removed. Limit: 5 pending per guest.

**Returning guests**

- FR-16 The same device remembers the guest with a random token in an HttpOnly cookie that lasts 1 year. The name is a label, not the identity.
- FR-17 On a new device or browser, a guest opens their personal "manage my gifts" link. After the first reservation, a WhatsApp button lets them send it to themselves; that link lasts until 28 Feb 2027 (slice 6). Guests can also request it by email, where it expires after 7 days (slice 14). Every link can be used repeatedly until it expires.

**Organiser CMS**

- FR-18 A CMS at /admin to create, edit, duplicate, archive and delete items of every type, with search, filters (type, category, status) and drag-to-reorder. It works on a 390 px phone as well as desktop.
- FR-18a Each item type defines its own form fields and how guests take it (see the item types table below). Types are defined in code as one Zod schema each, so adding a type later is a small change.
- FR-18b Every item has a status: Draft (organisers only), Published (guests see it) or Archived (hidden, history kept). "Preview as guest" shows a draft as guests would see it.
- FR-18c Categories are managed in the CMS: create, rename, reorder, set an emoji.
- FR-18d Every item can have a photo and an emoji; both are optional. A photo is added by uploading from the camera roll. It is cropped to 4:3, resized to at most 1200 px, and stored in R2, so guest pages never load images from other sites. Removing the photo brings back the emoji. The CMS shows a live preview of the card.
- FR-18e An activity log records which organiser created, changed or deleted what, and when.
- FR-19 Edit the page text: heading, welcome message, cash instructions.
- FR-20 Guest list (who, email, what they're bringing or which fund, messages), CSV export, and releasing any reservation or cash choice. A "Copy manage link" action per guest lets organisers send a guest their "manage my gifts" link on WhatsApp by hand.
- FR-21 Change or rotate the family PIN. Rotating signs out all guest sessions.

| Item type | How guests take it | Fields |
| --- | --- | --- |
| Gift | One guest per slot; quantity 1–50 (1 = a single item) | Title, category, note, example link, photo, emoji, quantity |
| Cash fund | Any number of guests; name and email only, no amount | Title, note, photo, emoji |

**Notifications and sharing**

- FR-22 Later, not in v1: organisers get no automatic emails. They use the guest list (FR-20).
- FR-23 Guests who give an email can tick "Send me a confirmation". It is off by default. The confirmation includes their manage link.
- FR-24 A "Share on WhatsApp" button opens a pre-filled message with the link. This button is in the CMS only: organisers send the invite themselves, and the message includes both the link and the PIN. Guests get no share button, so the PIN only goes where organisers send it.

## Architecture

One TanStack Start app runs as a Cloudflare Worker. Guests reach it through a small Cloudflare Pages project that holds the registry.mugikhan.com CNAME, so mugikhan.com and the personal site stay untouched. DNS stays on Route 53 (decided 25 Nov 2026) because the personal site and its DNS stay on AWS.

**Why the Pages proxy.** A Worker custom domain needs the domain's DNS managed by Cloudflare ([Workers custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)). Pages can serve a subdomain from a plain CNAME at an outside DNS provider ([Pages custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/)). The Pages project is a one-file Function that forwards each request to the Worker over a service binding (no extra network hop), and returns 404 for /admin and /api/admin.

**Organiser path.** Organisers use the Worker's own workers.dev address, protected by Cloudflare Access. The Worker also checks the Access JWT on every admin route (defence in depth).

&#91;embedded content: request paths · guests via Route 53 and the Pages proxy, organisers via Access\]

Both paths end at the same Worker, which is the only thing that reads or writes D1, R2 and the outside services.

| Layer | Choice | Notes |
| --- | --- | --- |
| Framework | TanStack Start (React) + TanStack Router | SSR on Workers; file routes; loaders for reads |
| Server logic | TanStack Start server functions and server routes | Bindings via `cloudflare:workers` env; no separate API service |
| Validation | Zod | Same schemas validate forms (client) and server-function input |
| Database | Cloudflare D1 + Drizzle ORM | Migrations via drizzle-kit, applied `by Alchemy's D1Database resource (migrationsDir)` |
| Images | Cloudflare R2 | Resized in the browser (max 1200 px, \~200 KB), served by the Worker at /img/:key |
| Styling | Tailwind CSS v4 + `shadcn/ui` | Components are copied into the repo and themed with the blue/sand/ocean tokens. Guests: Button, Card, Drawer (bottom sheet), Input, Badge, ToggleGroup (filter chips), Sonner (toasts). CMS: Form, Dialog, Select, Tabs, Table + TanStack Table. CMS routes are code-split so guest pages stay within the JS budget |
| Bot / abuse | Cloudflare Turnstile | On PIN entry, suggestions and the email-link request |
| Email | Amazon SES (af-south-1) | Sends from the verified subdomain mail.mugikhan.com (DNS records go in Route 53) |
| Admin auth | Cloudflare Access (Zero Trust free plan) | Allows 2 organiser emails |
| Freshness | Refetch on focus + 30 s polling | No Durable Objects or websockets needed |
| Testing | Vitest + @cloudflare/vitest-pool-workers; Playwright mobile projects | Real D1 in tests; Pixel 5 and iPhone SE emulation |
| CI/CD | GitHub Actions + Alchemy | One alchemy.run.ts declares the Worker (TanStackStart), D1, R2 and secrets. Each PR gets its own stage (e.g. pr-123) with its own D1 and R2, destroyed when the PR closes; production deploys on merge to main; state is kept in Cloudflare. Access, Turnstile and DNS are managed by Alchemy where it has a resource for them; otherwise they're set up once in the dashboard and documented |

## Data model

Ten D1 tables. Uniqueness and quantity are enforced in SQL, not in the UI.

| Table | Key columns | Rules |
| --- | --- | --- |
| settings | id=1, title, welcome, cash\_note, pin\_hmac, pin\_version | Single row; bumping pin\_version signs out all guests |
| categories | id, name, emoji, sort | Managed in the CMS |
| items | id, type (gift \| fund), status (draft \| published \| archived), category\_id, title, note, link, emoji, image\_key, qty, sort, updated\_by | Guests only ever see published items; `type` picks the Zod schema used to validate the item |
| guests | id, name, email (nullable), device\_token\_hash, created\_at | One row per guest; email is never shown on the public list |
| claims | id, item\_id, guest\_id, note, created\_at | Gifts only. UNIQUE(item\_id, guest\_id); insert only if count < qty (see below) |
| cash\_gifts | id, item\_id, guest\_id, note, created\_at | Funds only. UNIQUE(item\_id, guest\_id); no amount column, by design |
| suggestions | id, guest\_id, title, title\_norm, link\_norm, category\_id, note, status (pending \| approved \| rejected) | Index on title\_norm for the duplicate check |
| magic\_links | token\_hash, guest\_id, expires\_at, created\_at | "Manage my gifts" links: WhatsApp self-link (slice 6), organiser copy (slice 9), email (slice 14). Stored as hashes |
| rate\_limits | key (scope + action), window\_start, count | PIN attempts (per IP and global), suggestions, email-link requests |
| audit\_log | id, actor\_email, action, entity, entity\_id, diff\_json, at | Written by every CMS change; shown in the activity log |

Race-safe reservation, as one statement:

```sql
INSERT INTO claims (item_id, guest_id, note, created_at)
SELECT ?1, ?2, ?3, ?4
WHERE (SELECT COUNT(*) FROM claims WHERE item_id = ?1)
    < (SELECT qty FROM items WHERE id = ?1 AND type = 'gift' AND status = 'published');
-- 0 rows changed means it's taken: show "Someone just took this"
```

## Security and abuse protection

The PIN keeps out strangers. Rate limits and Turnstile keep out bots. Every write is checked on the server against the guest's own cookie.

| Threat | Control |
| --- | --- |
| Stranger finds the link | Every page and API call except /pin needs a valid session cookie (HMAC-signed, HttpOnly, Secure, SameSite=Lax, 90 days). Pages send `noindex` |
| PIN guessing | A 4-digit PIN has only 10,000 combinations, so the limits do the work: Turnstile on the PIN form; 5 tries per IP per 15 min; a global cap of 30 failed tries per hour pauses the PIN form for 1 hour and shows a blocked message on the page. No email is sent. PIN stored as an HMAC with a server secret |
| Guest cancels someone else's gift | Cancel and edit only work for the guest whose device cookie or emailed link matches. Organisers can release anything |
| Spam suggestions | Turnstile, max 5 pending per guest, 20 per IP per day, length limits, server-side duplicate check |
| Leaked emails | Emails are returned only by admin routes. Guest views show names only |
| Admin takeover | Admin is never served on the public domain. Access allows 2 emails. The Worker verifies the `Cf-Access-Jwt-Assertion` signature and audience |
| XSS and bad links | React escaping, links limited to http(s) with `rel=noopener noreferrer`, a strict CSP header, images only from our own /img route |
| Bad uploads | Admin-only, image MIME types only, under 2 MB after resize, random R2 keys |
| Personal data (POPIA) | One-line privacy note on forms. Guest emails and names deleted 90 days after the event, around 30 Apr 2027 (admin button; slice 15) |

## Delivery plan: vertical slices

Each slice becomes one spec in `docs/specs/<nn>-<slug>.md`, made with `/to-spec`. One slice is one spec. It ships as 1–3 PRs. Slices 1–3 are done when they work locally and pass CI. From slice 4 on, each slice is also demoable in production behind the PIN. A slice is done when every check an agent can verify passes: its Playwright acceptance test on the 360 px mobile project in CI, plus unit and API tests. Work that needs a person, such as DNS changes, third-party sign-ups, real-phone timing or a relative testing unaided, moves to slice 16. No agent slice waits on it. Split anything bigger. Invites go out around 5 Jan 2027, so slices 1–11 make the launch set.

| # | Slice | User can… | Covers | Acceptance tests |
| --- | --- | --- | --- | --- |
| 1 | CI | Developers open a PR and see lint, type and test results as checks | Infra. GitHub Actions runs `pnpm check` and the e2e suite (Playwright, the 360 px project and the others) on every PR and on main. No Cloudflare account needed | A PR with a lint, type or test failure shows a failing check; a clean PR passes; e2e runs against the local dev or preview server in CI |
| 2 | Family PIN | Enter the 4-digit PIN once on a number pad, then browse for 90 days | FR-1. PIN set from a deploy secret and stored as an HMAC (`pin_hmac`, `pin_version`); 90-day session cookie; Turnstile on the PIN form; `rate_limits` table (reused later); 5 tries per IP per 15 min; 30 failures per hour pause the form for 1 hour and show a blocked message on the page | No cookie redirects to /pin; the PIN field has inputmode=numeric; 5 wrong PINs give a 15-min lockout; 30 failures in an hour show the blocked message; a Turnstile token is required |
| 3 | Browse the list | Scroll items by category, filter, search, show still-needed only | FR-3, 4, 5. `items` and `categories` tables. Emoji fallback; photos come in slice 8. With no items, the page shows an empty state ("Our list is coming soon"). Seed data exists only locally and in PR previews. D1 reads replace the synthetic sample file | The list renders with JS disabled; chips filter; search matches title and note; the still-needed toggle hides taken gifts; with no items the empty state shows; Lighthouse mobile LCP < 2.5 s and guest JS < 170 KB gz, enforced in CI from this slice on |
| 4 | Deploy pipeline | The developer merges to main and sees the change live on workers.dev behind the PIN | Infra; security headers, strict CSP and `noindex` on every page. `alchemy.run.ts` declares the Worker (TanStackStart), D1, R2 and secrets. Each PR gets its own stage (e.g. pr-123) with its own D1 and R2, destroyed when the PR closes. Main deploys production on workers.dev. Alchemy applies D1 migrations. The pipeline adds deploy jobs to the CI workflow from slice 1. Measure CPU per request on the seeded list with `wrangler tail` | A PR gets a preview URL; closing the PR destroys its stage; production responds over HTTPS with a CSP header and `X-Robots-Tag` or meta `noindex`; a D1 migration runs; list requests stay under the 10 ms CPU limit, or the fallback from the risks table is chosen |
| 5 | Manage items | Sign in through Access; create, edit, duplicate, publish, archive and reorder gifts and cash funds; manage categories; preview as a guest | FR-2, 18, 18a, 18b, 18c. First task: spike Cloudflare Access on workers.dev (fallback: admin password plus TOTP). One Zod schema per item type; draft, publish and archive; drag-to-reorder; categories with emoji. Every CMS write records an `audit_log` row (the viewer comes in slice 12) | No Access JWT gives 403; a forged JWT gives 403; a draft item is invisible to guests; each type's form rejects fields outside its schema; every change writes an audit\_log row; the CMS works at 390 px |
| 6 | Reserve a gift | Tap "I'll bring this", give a name, see it taken; cancel from "Your gifts" | FR-6, 7, 8, 9, 16, 17 (WhatsApp self-link). Device-cookie guest identity (`guests` table, random token hashed, 1-year HttpOnly cookie, created at the first reservation); `magic_links` and the "Send yourself a link" WhatsApp button; race-safe claim (the single INSERT…SELECT above); "Your gifts" page with "I can't bring this anymore"; the header "Your gifts" pill links to it | Card shows "Taken by Gran"; two parallel requests for the last slot = exactly one 200, one 409; qty 3 allows 3 different guests; a second claim by the same guest is refused; cancel frees the slot |
| 7 | Cash funds | Choose "Give cash" on a fund with a name, an optional email and an optional message; withdraw later | FR-10, 11, 12. `cash_gifts` table; giver count only. A migration seeds the cash note; only a redeploy edits it until slice 12. Withdraw from "Your gifts" | No amount field anywhere in UI, API or DB; the card shows the giver count only, with no names in the HTML or API response; a second choice on the same fund by the same guest is refused; withdraw works |
| 8 | Photos | Add an item photo from the phone camera roll; items without one keep showing their emoji | FR-18d (upload only). Browser crop to 4:3 and resize to 1200 px or less; random R2 keys; served at /img with cache headers; admin-only, image MIME types only, under 2 MB | Image resized to 1200 px or less before upload; non-images rejected; fallback order photo → item emoji → category emoji → 🎁 verified, including a forced 404 on /img; deleting an item or its photo removes the R2 object |
| 9 | Guest list | See who is bringing what, export it, release a reservation, and copy a guest's manage link | FR-20 (without the email part). Who, what or which fund, emails and messages (admin only); CSV export; release any reservation or cash choice; "Copy manage link" per guest (reuses `magic_links` from slice 6, 7-day expiry, reusable) | An archived item keeps its reservations in the list; CSV contents are correct; release frees the slot; a copied link logs the guest in on a fresh browser; an expired link shows a friendly error |
| 10 | Public domain | Open the Pages proxy address and reach the list over HTTPS | Infra. The Pages project (one-file Function) forwards to the Worker over a service binding, declared in `alchemy.run.ts`. Attaching registry.mugikhan.com and the Route 53 CNAME move to slice 16 | The proxy's pages.dev address serves the list over HTTPS; /admin and /api/admin return 404 through the proxy; a proxy smoke test passes in CI |
| 11 | Share and launch | Share via WhatsApp from the CMS; check accessibility and backups | FR-24. A wa.me link with the site link and the PIN; an axe-core check; a backup script | wa.me link pre-filled; axe-core shows 0 serious issues on guest and CMS pages in CI; the backup script exports D1 to a local SQL file |
| 12 | Settings | Edit page text; change or rotate the PIN; read the activity log | FR-19, 21, 18e (viewer). Heading, welcome and cash note editor; rotating the PIN signs out all guests; the gate caches the PIN version for 60 seconds, so guests are signed out within 60 seconds | Edited text shows to guests; rotating the PIN signs everyone out; the log lists who changed what |
| 13 | Suggestions | Suggest an item; organiser approves or rejects | FR-13, 14, 15 | Typing "towel" warns about "Hooded towels"; server rejects duplicates and a 6th pending suggestion; 20 per IP per day; approval creates an item from the suggestion |
| 14 | Guest-requested emails | Get a "manage my gifts" link by email; tick "Send me a confirmation" | FR-17, 23, sent through Amazon SES. Code and tests use a fake sender; the SES identity, access key and DNS records move to slice 16 | Requesting the link sends one email; the link logs the guest in on a fresh browser; the confirmation is sent only when ticked; no email address means no email |
| 15 | POPIA deletion | Organisers delete guest names and emails 90 days after the event (around 30 Apr 2027) with an admin button | Personal data row of the Security table | After deletion no guest name or email remains in D1; the item history of reservations stays |
| 16 | Human launch tasks | Organisers finish the steps only a person can do, then send the invites | Attach registry.mugikhan.com to the Pages project, add the Route 53 CNAME and add both hostnames to the Turnstile widget; verify mail.mugikhan.com in Amazon SES (DKIM, custom MAIL FROM and DMARC in Route 53) and set the access key secrets; add the real items, welcome and cash note; take a backup with the slice 11 script; real-phone QA | registry.mugikhan.com loads over HTTPS; a real email arrives and passes SPF and DKIM; a reservation takes under 60 seconds from the WhatsApp link on a real phone; 2 older relatives (one aged 65+) complete a reservation unaided; invites sent |

**Later (not in v1)**

- Organiser emails (FR-22)
- Daily digest
- PIN-lockout alert email
- Photo URL paste

Slice 1 comes before all others. Slice 2 comes before slice 4, so nothing deploys without the PIN. Slice 4 comes before slices 5 and 10. Slice 5 comes before slices 8, 9, 11, 12 and 13. Slice 6 comes before slices 7 and 9. Slice 10 comes before slice 11. Slices 1–15 come before slice 16.

## Free-tier budget, risks and resolved questions

Expected load is about 100 guests and under 10,000 requests in total, far inside every free limit. The tight constraint is the Workers free plan's 10 ms of CPU per request, not volume.

| Service | Free allowance (approximate; confirm in slice 4) | Our expected peak |
| --- | --- | --- |
| Workers + Pages Functions | 100,000 requests/day, 10 ms CPU per request | Under 2,000/day in launch week (each request counts twice: proxy + Worker) |
| D1 | 5 GB storage; 5M rows read and 100k rows written per day | Under 1 MB; a few thousand reads/day |
| R2 | 10 GB storage; 1M writes and 10M reads per month | About 40 photos, about 8 MB |
| Access, Turnstile | Free (Access up to 50 users) | 2 organisers |
| Amazon SES | About $0.10 per 1,000 emails | Under 300 emails in total, under R5 |

**Risks**

| Risk | Mitigation |
| --- | --- |
| Cloudflare Access on the workers.dev hostname doesn't behave as expected | Spike as the first task of the "Manage items" slice. Fallback: an admin password plus TOTP checked in the Worker |
| React SSR goes over 10 ms CPU on the full list | Measure in slice 4 with `wrangler tail`. Fallback: cache the rendered list for 30 s, or render the list on the client |
| Pages proxy breaks or adds latency | It's a single-file Function covered by a smoke test. Fallback: move the DNS to Cloudflare |
| Emails land in spam | SPF, DKIM and DMARC records for mail.mugikhan.com in Route 53 (with a custom MAIL FROM domain); plain-text-friendly templates |
| Older phones struggle | Server-rendered list, JS budget in CI, a test on a real older Android before launch |

**Resolved questions**

- [x] Move DNS hosting to Cloudflare? No (decided 25 Nov 2026). DNS stays on Route 53, because the personal site and its DNS stay on AWS.
- [x] Keep the Pages proxy? Yes (decided 25 Nov 2026), for the same reason.
