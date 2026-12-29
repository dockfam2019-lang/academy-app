---
phase: 01-foundation-and-data-layer-spike
plan: 06
subsystem: database
tags: [d1, concurrency, load-test, cloudflare-workers, evidence]

requires:
  - phase: 01-03
    provides: deployed Worker academy-app-dev and database academy-dev
  - phase: 01-05
    provides: cancel, promotion and capacity changes in the engine
provides:
  - Verdict PASS for D1, from three clean deployed runs on one commit
  - spike.mjs, a runner that checks every step from the database
  - check-runs.mjs, which works out the verdict from the saved runs
affects: [01-07, 01-08, phase-2, phase-10]

tech-stack:
  added: []
  patterns:
    - Evidence files are never overwritten, and a script works out the verdict from them
    - Temporary public routes need a secret token and answer 404 without it

key-files:
  created:
    - apps/api/src/spike/routes.ts
    - apps/api/scripts/spike.mjs
    - apps/api/scripts/check-runs.mjs
    - apps/api/scripts/check-runs.test.mjs
    - apps/api/test/spike-gate.test.ts
    - apps/api/.dev.vars.example
    - .planning/phases/01-foundation-and-data-layer-spike/01-SPIKE-RESULTS.md
    - .planning/phases/01-foundation-and-data-layer-spike/spike-runs/
  modified:
    - apps/api/src/gate.ts
    - apps/api/src/index.ts
    - apps/api/vitest.config.ts

key-decisions:
  - "Deployed D1 passed: 30 of 200 confirmed and 10 promotions in order in all three runs, signup p95 at most 480 ms, no failed requests"
  - "The engine, triggers and migrations were not changed for the deployed test"

patterns-established:
  - "Wait until the deployed site answers steadily before a timed test, so a slow rollout is not mistaken for a result"

requirements-completed: []

duration: 9min
completed: 2026-12-29
---

# Phase 1 Plan 06: Deployed Database Test Summary

**Deployed D1 passed three runs in a row: 200 parallel signups gave exactly 30 seats, 10 cancels gave 10 promotions in queue order, and signup p95 was at most 480 ms**

## Performance

- **Duration:** about 9 min
- **Completed:** 2026-12-29
- **Tasks:** 2 of 2

## Verdict: PASS

| | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| Confirmed / waitlisted of 200 | 30 / 170 | 30 / 170 | 30 / 170 |
| Promotions after 10 cancels, in order | 10 | 10 | 10 |
| Naive control, 30 seats | 40 | 40 | 40 |
| Signup p50 / p95 / max (ms) | 466 / 480 / 482 | 332 / 376 / 389 | 344 / 357 / 363 |
| First-try failures / retries / lost | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |

These are the only deployed runs. Full table: 01-SPIKE-RESULTS.md.

## Task Commits

1. **Task 1: Routes and runner** - `d0cb179` (feat)
2. **Task 2: Deployed runs and verdict** - `b7a275f` (test)

## Verification

- `check-runs.mjs --require-pass` exits 0. Its 12 tests pass.
- `npm run check` exits 0: 98 of 98 tests, web build, smoke test. The API tests pass with and without `.dev.vars`.
- Two full local rehearsals passed. Stopping the local server mid-run still saved a summary, marked INVALID.
- `--expect-closed` failed against an open local server, as it should, and passed on the deployed site with the old token.
- `wrangler secret list` is empty, no spike rows are left on academy-dev, and the deployed smoke test passes.
- The run files and results contain no token, host name or account id.

## Limits of the Evidence

- The control overbooked by exactly 10 in every run, so about 10 signups overlapped at the database at once, not 200. The reason was not established.
- All requests came from one computer through one Cloudflare data center.
- No request failed, so retries were not exercised.
- 1,000 users and Better Auth on D1 were not tested.

## Deviations from Plan

**1. [Rule 3 - Blocking] vitest.config.ts now only runs test/**/*.test.ts**
- Vitest's default file pattern also matches scripts/check-runs.test.mjs, which is written for `node --test`.
- **Commit:** d0cb179

**2. Tests and code share one commit in Task 1**
- The task was marked TDD, but the tests were not run before the code existed, so there is no failing-first commit.

**3. Small additions to the runner and checker**
- The runner waits until health and the token answer steadily before it starts, and stops if Cloudflare answers 429.
- The mixed race also checks for duplicates and that all 35 and 20 seats are filled.
- `--expect-closed` also covers the three demo write routes and needs health to be up, so an outage does not look like closed routes.
- check-runs also refuses unexpected file names and repeated run ids, and counts a lost signup as FAIL.

**4. A few hundred extra read-only requests after the runs**
- Used to look into the bunched response times. They wrote nothing.

## Notes for Later Plans

- Plan 07 can start: its precondition holds. It still has to remove the route code, the empty table spike_naive_signups, spike.mjs and the local .dev.vars.
- `check-runs.test.mjs` is not part of `npm run check`.
- PLAT-03 stays pending until plan 07 records the decision.

## User Setup Required

None.

## Next Phase Readiness

Ready for plan 07.

## Self-Check: PASSED
