# 02 — Accessibility check and backup script

**What to build:** CI fails on any serious accessibility issue on guest or CMS pages, and one command backs up production. Spec: `docs/specs/11-share-and-launch.md`.

**Blocked by:** None — can start immediately.

**Status:** to do

- [ ] An axe spec covers `/pin`, `/`, `/your-gifts`, both sheets open, `/admin`, the item editor, categories and guests, at 360 px and desktop.
- [ ] It reports 0 serious or critical violations. Fixes for anything it found are in this ticket.
- [ ] `scripts/backup.sh` exports production D1 to `backups/<date>.sql`. `backups/` is git-ignored.
- [ ] The production runbook has a "Backups" section.
