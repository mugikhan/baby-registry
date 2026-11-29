# 01 — Pages proxy in front of the Worker

**What to build:** A Pages project that forwards guest requests to the production Worker and refuses admin paths, deployed and smoke-tested by CI. Spec: `docs/specs/10-public-domain.md`.

**Blocked by:** None — can start immediately.

**Status:** done

- [x] `proxy/public/_worker.js` returns 404 for every spelling of `/admin` and `/api/admin` paths, and forwards everything else unchanged through the `WORKER` service binding.
- [x] `proxy/wrangler.jsonc` declares the Pages output directory and the binding to `baby-registry-prod`.
- [x] The production deploy job creates the Pages project when it is missing, then deploys the proxy.
- [x] `scripts/smoke-proxy.ts` checks the `pages.dev` address: `/` redirects to `/pin`, `/pin` has the CSP and `noindex`, admin spellings return 404, `/api/list` returns 401. CI runs it after the proxy deploy.
- [x] Vitest covers the path check with a stub binding.
- [x] CI deploys the proxy after merge and the smoke test passes against it. It passed on 29 Nov 2026 against `baby-registry-161.pages.dev`.
