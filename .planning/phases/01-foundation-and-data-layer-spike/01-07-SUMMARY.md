---
phase: 01-foundation-and-data-layer-spike
plan: 07
subsystem: database
tags: [d1, decision-record, cleanup, gitleaks]

requires:
  - phase: 01-06
    provides: Verdict PASS and the saved runs against deployed D1
provides:
  - Database decision (Cloudflare D1) in PROJECT.md with evidence, limits and fallbacks in order
  - A deployed Worker without test routes or a token
  - Corrected setup notes in STACK.md and CLAUDE.md
  - Stranded-seat note for Phase 7
affects: [01-08, phase-2, phase-7, phase-10]

tech-stack:
  added: []
  patterns:
    - Code that is wrong on purpose lives in test/, so it cannot be deployed

key-files:
  created: []
  modified:
    - .planning/PROJECT.md
    - .planning/STATE.md
    - .planning/ROADMAP.md
    - .planning/research/STACK.md
    - CLAUDE.md
    - apps/api/src/gate.ts
    - apps/api/src/index.ts
    - apps/api/test/naive.ts
    - apps/api/test/demo-routes.test.ts
    - .gitleaks.toml
    - scripts/test-secret-guard.sh

key-decisions:
  - "Database: Cloudflare D1, with seat rules in SQL batches and triggers. Fallbacks in order: per-event Durable Object on D1, then Postgres via Hyperdrive"

patterns-established:
  - "Demo writes depend only on DEMO_WRITES, which is never set in wrangler.jsonc"

requirements-completed: [PLAT-03]

duration: 4min
completed: 2026-12-29
---

# Phase 1 Plan 07: Database Decision and Cleanup Summary

**Cloudflare D1 is recorded as the database with its measured evidence and limits, and the temporary test routes, token and table are gone from the code and the deployed site**

## Performance

- **Duration:** about 4 min
- **Completed:** 2026-12-29
- **Tasks:** 2 of 2, plus one addition from the orchestrator

## Task Commits

1. **Task 1: Record the decision and correct the notes** - `c9134d3` (docs)
2. **Task 2: Remove the spike routes and secret, and redeploy** - `3976163` (chore), `8ecbca8` (chore, smoke test name)
3. **Addition: secret guard gap** - `21225ec` (fix)

## Remote Changes

| Where | Change |
|---|---|
| D1 `academy-dev` | Dropped the table `spike_naive_signups`, which had 0 rows |
| Worker `academy-app-dev` | Redeployed without the spike code, version `ebd81b98-251c-499e-8e30-229e1789fc09` |

There were no spike sessions, registrations or outbox rows, so no rows were deleted. The two demo sessions are unchanged (12 of 30 and 5 of 5). `wrangler secret list` was already empty. The local `apps/api/.dev.vars` was deleted.

## Verification

- `check-runs.mjs --require-pass` exits 0, before and after the cleanup. Its own 12 tests pass.
- `npm run check` exits 0: secret guard, type checking, 70 of 70 tests, web build, smoke test. There were 98 tests before; the difference is the removed route and token tests.
- The negative control still runs in signup.test.ts, from test/naive.ts.
- The deployed smoke test passes.
- On the deployed site, POST to /api/spike/runs, /api/spike/naive-signup, /api/spike/capacity, /api/demo/signup and /api/demo/cancel returns 404.
- `gitleaks git --redact` over the full history finds nothing.

## Limits of the Evidence

These are also in the PROJECT.md decision row.

- The naive control overbooked by only 10, so the race at the database was about 10 wide, not 200.
- All requests came from one Mac through one Cloudflare data center.
- No request failed, so retries were not exercised.
- 1,000 users at once was not tested (Phase 10).

Better Auth on D1 was not tested either. STATE.md lists it as the first thing to confirm in Phase 2.

## Deviations from Plan

**1. [Requested by the orchestrator] The gitleaks file rules now cover `*.key` and upper-case names**
- **Issue:** The local hook blocked `*.key` and names like `.ENV`, but CI, which only has .gitleaks.toml, did not.
- **Fix:** The rule ignores case and includes `key`. Seven new names are tested; all seven got past gitleaks alone before the fix. Allowed names (`.example` files, a migration, README.md) are now also tested with gitleaks alone.
- **Commit:** 21225ec

**2. [Rule 3 - Blocking] Two test files the plan did not list**
- demo-routes.test.ts and test/env.d.ts used SPIKE_TOKEN. The two token tests were replaced by one that checks signup works when DEMO_WRITES is on.
- **Commit:** 3976163

**3. Smoke test name**
- "signup without a token" became "signup is closed", because there is no token any more.
- **Commit:** 8ecbca8

CLAUDE.md was edited under approval item 3 in 01-01-SUMMARY.md, with only the four planned corrections.

## Notes for Later Plans

- The runner for the Phase 10 load test is in commit `d0cb179`: `apps/api/scripts/spike.mjs` and `apps/api/src/spike/`.
- `check-runs.mjs` and its test were kept for plan 08. The test is still not part of `npm run check`.
- Nothing was pushed to GitHub.

## User Setup Required

None.

## Next Phase Readiness

Ready for plan 08.

## Self-Check: PASSED
