# Spec 10: Public domain proxy

Slice 10 of the [PRD](../../Baby%20Registry%20—%20PRD.md) delivery plan. Covers the guest path in the Architecture section. Attaching registry.mugikhan.com and its Route 53 CNAME is slice 16. Status: ready for agent.

## Problem Statement

Guests will open registry.mugikhan.com. DNS for mugikhan.com stays on Route 53, and a Worker custom domain needs Cloudflare DNS. A Cloudflare Pages project can serve a subdomain from a plain CNAME, so a tiny Pages project must sit in front of the Worker. It must never let anyone reach the admin.

## Solution

A Pages project `baby-registry` holds one file, `_worker.js`, in advanced mode. It forwards every request to the production Worker over a service binding, and answers 404 for `/admin` and `/api/admin` paths. CI deploys it after production. A smoke test hits its `pages.dev` address after each deploy. In slice 16 an organiser attaches registry.mugikhan.com to the project and adds the CNAME. No code changes then.

## User Stories

1. As a guest, I want the registry on a short address over HTTPS, so that the WhatsApp link looks trustworthy.
2. As a guest, I want the proxy to behave exactly like the Worker, so that the PIN, the list and my gifts all work through it.
3. As an organiser, I want the admin unreachable through the guest address, so that guests never see the CMS.
4. As the developer, I want the proxy deployed by CI on every production deploy, so that it never drifts.
5. As the developer, I want a smoke test on the proxy address, so that a broken proxy fails CI.

## Implementation Decisions

- The proxy lives in `proxy/`: `proxy/wrangler.jsonc` (Pages config with `pages_build_output_dir` and a `services` binding `WORKER` to `baby-registry-prod`) and `proxy/public/_worker.js`.
- `_worker.js` returns 404 for any path equal to `/admin` or `/api/admin`, or starting with `/admin/` or `/api/admin/`, after decoding and normalising the path. A case trick such as `/Admin` or `/%61dmin` must also get 404. Everything else goes to `env.WORKER.fetch(request)` unchanged, so cookies, methods and bodies pass through.
- Alchemy 0.93 has no Pages resource. The production deploy job runs `wrangler pages project create` when the project is missing, then `wrangler pages deploy proxy/public --project-name baby-registry --branch main`.
- The Worker already answers admin routes only on `ADMIN_HOST`, so a request through the proxy can't reach admin even if the proxy check failed. This stays.
- Manage links use `GUEST_ORIGIN` from slice 9. Production keeps the workers.dev origin until slice 16 sets it to registry.mugikhan.com.
- Previews keep using their own workers.dev URLs. The proxy has no preview stage, because a service binding names one Worker.
- A smoke script `scripts/smoke-proxy.ts` runs after the proxy deploy against `https://baby-registry-161.pages.dev`:
  - `/` redirects to `/pin`;
  - `/pin` returns 200 with a CSP header and `noindex`;
  - `/admin`, `/api/admin/me`, `/Admin` and `/%61dmin` return 404;
  - `/api/list` returns 401 without a session.
- Unit tests cover the proxy's path check, run against the `_worker.js` module with a stub `WORKER`.
- If the CI token lacks the Pages permission, the deploy step fails loudly, and adding the permission joins slice 16.

## Testing Decisions

- **Vitest:** the path check refuses every admin spelling and forwards everything else with the request unchanged.
- **CI smoke test** on the `pages.dev` address after each production deploy, as listed above.
- **Prior art:** `e2e/security-headers.spec.ts` and the deploy jobs in `.github/workflows/ci.yml`.

## Out of Scope

- Attaching registry.mugikhan.com and the Route 53 CNAME (slice 16).
- Moving DNS to Cloudflare.

## Further Notes

- Follow CLAUDE.md: load `/typescript-best-practices` before writing TypeScript.
- The proxy counts each request twice against the Workers free plan. The PRD's budget already allows for it.
