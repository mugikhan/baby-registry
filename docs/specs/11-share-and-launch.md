# Spec 11: Share and launch

Slice 11 of the [PRD](../../Baby%20Registry%20—%20PRD.md) delivery plan. Covers FR-24, the accessibility check and a backup script. Real-phone QA, the relatives test and sending invites are slice 16. Status: ready for agent.

## Problem Statement

The organisers will invite family on WhatsApp. Typing the link and the PIN into every chat is slow and error-prone. Before invites go out, the site must pass an accessibility check, because many guests are older. The organisers also need a way to keep a copy of the data.

## Solution

The CMS gets a "Share on WhatsApp" button. It opens WhatsApp with a ready message holding the guest link and the family PIN. CI runs axe-core on every guest and CMS page and fails on any serious or critical issue. A backup script exports the production database to a local SQL file.

## User Stories

1. As an organiser, I want one button that opens WhatsApp with the invite ready, so that inviting family takes seconds.
2. As an organiser, I want the message to hold the link and the PIN, so that guests can get in straight away.
3. As an organiser, I want to read the message before sending, so that I can add a personal line.
4. As a guest, I want no share button on my pages, so that the PIN only goes where the organisers send it.
5. As an older guest using a screen reader or large text, I want every page to pass an accessibility check, so that I can reserve on my own.
6. As an organiser, I want a one-command backup, so that we keep a copy of who is bringing what.

## Implementation Decisions

**Share**

- `GET /api/admin/invite` returns `{ text }`: the page title, a short invitation, the guest link from `GUEST_ORIGIN` and the PIN from the `FAMILY_PIN` binding. It is behind the Access check and sends `no-store`.
- The PIN is a secret binding. Only this admin route reads it for display. It never reaches a guest route.
- The CMS shows a "Share on WhatsApp" card on the item list page: the message in a read-only text area, "Share on WhatsApp" (opens `https://wa.me/?text=…`), and "Copy message".
- Example text: "You're invited to Ayesha & Mughees' baby shower on 30 Jan 2027. See the gift list and pick something: <link> The family PIN is <pin>."

**Accessibility**

- Add `@axe-core/playwright` as a dev dependency.
- One e2e spec runs axe on `/pin`, `/`, `/your-gifts`, the reserve sheet open, the fund sheet open, `/admin`, the item editor, the categories page and the guests page.
- It fails on any `serious` or `critical` violation. Fix what it finds in this slice.

**Backup**

- `scripts/backup.sh` runs `wrangler d1 export baby-registry-db-prod --remote --output backups/<date>.sql`.
- `backups/` is git-ignored, because the export holds names and emails.
- `docs/runbooks/production-changes.md` gains a short "Backups" section. Slice 16 takes the launch backup with it.

## Testing Decisions

- **Vitest:** the invite text holds the guest origin and the PIN, and the route needs Access.
- **Playwright e2e:** the share card shows the message; the wa.me link is pre-filled with the encoded text; guest pages have no share button; no token gives 403 on `/api/admin/invite`.
- **axe spec:** 0 serious or critical issues on every listed page, at 360 px and on desktop.
- **Prior art:** `e2e/admin-items.spec.ts`, the slice 6 manage-link button.

## Out of Scope

- Sending invites, real-phone QA and the relatives test (slice 16).
- A guest-facing share button.

## Further Notes

- Follow CLAUDE.md: load `/typescript-best-practices` before writing TypeScript.
- The repo is public. The PIN appears only at runtime from the secret.
