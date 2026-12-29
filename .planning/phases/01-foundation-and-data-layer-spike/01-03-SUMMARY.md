---
phase: 01-foundation-and-data-layer-spike
plan: 03
subsystem: infra
tags: [cloudflare-workers, d1, triggers, deployment, wrangler]

requires:
  - phase: 01-01
    provides: migrations, seed script, deploy:dev script, smoke test, write gate
  - phase: 01-02
    provides: commit guard against secrets and data files
provides:
  - Deployed D1 database academy-dev with both migrations and all four triggers
  - Deployed Worker academy-app-dev serving the demo page, with writes closed
  - probe-remote.mjs, a repeatable check of the database rules on deployed D1
affects: [01-04, 01-05, 01-06, 01-07, 01-08]

tech-stack:
  added: []
  patterns:
    - Remote scripts call wrangler through execFile with argument arrays and fixed SQL
    - Test rows on the deployed database use a probe- id prefix and are deleted afterwards

key-files:
  created:
    - apps/api/scripts/probe-remote.mjs
  modified:
    - apps/api/wrangler.jsonc

key-decisions:
  - "Trigger SQL works unchanged on deployed D1, so no fallback was used and plans 04 to 07 can build on the triggers"
  - "The deployed address is kept only in the ignored apps/api/.env as ACADEMY_DEV_URL"

patterns-established:
  - "A refused statement counts as a pass only when the error names the expected rule"

requirements-completed: []

duration: 3min
completed: 2026-12-29
---

# Phase 1 Plan 03: Deployed Database and Page Summary

**The four triggers and the seat CHECK work unchanged on deployed D1, and the demo page is live on Cloudflare with sign-ups closed**

## Performance

- **Duration:** about 3 min
- **Completed:** 2026-12-29
- **Tasks:** 2 of 2

## Trigger Result

No fallback was needed. Both migrations applied on the first try, exactly as written in plan 01. Plans 04 to 07 can rely on the triggers.

## Remote Resources Created

| Resource | Name | Contents |
|---|---|---|
| D1 database | academy-dev | Both migrations and the made-up demo data |
| Worker | academy-app-dev | Page and API at the academy-app-dev workers.dev URL. No secrets, variables, routes or custom domain |

## Task Commits

1. **Task 1: Create academy-dev and apply the migrations** - `ba78cf3` (feat)
2. **Task 2: Deploy the skeleton page** - no commit. It changed only the ignored apps/api/.env and the Cloudflare account

## Verification

- `npm run check:account` passed before remote work. With a made-up account id, `wrangler d1 list` failed with an authentication error; with the real one it worked.
- Neither name existed before it was created.
- `wrangler d1 migrations list academy-dev --remote`: no migrations to apply.
- `probe-remote.mjs`: 10 of 10 checks passed, run twice. It covers overlap on insert and on update, back-to-back sessions, the seat count and the refused second seat. No probe rows remained.
- `npm test`: 22 of 22 passed with the new config.
- `npx wrangler deploy --dry-run`: one binding (academy-dev), no variables. The Worker name and `preview_urls: false` were read from wrangler.jsonc.
- `node scripts/smoke.mjs --deployed`: 6 of 6 passed (see Issues Encountered for the first run).
- Signup on the deployed site returned 404 with no token, an empty token and a wrong 40-character token. `wrangler secret list` is empty.
- Headless Chrome showed "12 of 30 seats" and "Sign-ups are switched off on this public demo".
- The databases that were there before have the same id, name, creation time and table count. No command targeted any other Worker, but other Workers were not compared before and after.
- No workers.dev host name is in the tracked files.

Not tested: many signups at once on the deployed site (plan 06), and signup with a valid token, because no token is set yet.

## Deviations from Plan

None in the code. Task 2 has no commit because no tracked file changed.

## Issues Encountered

The first smoke run, a few seconds after the first deploy, failed 5 of 6 checks: Cloudflare answered 404 (error 1042) for every path. The address began working less than a minute later with no change, and the smoke test then passed twice. This looks like the normal delay for a new address.

## Notes for Later Plans

- Adding database_id may give local development a new, empty local database. `npm run dev` migrates and seeds it again.

## User Setup Required

None.

## Next Phase Readiness

Ready for plan 04.

## Self-Check: PASSED
