---
phase: 01-foundation-and-data-layer-spike
plan: 05
subsystem: api
tags: [d1, concurrency, waitlist, outbox, vitest, hono]

requires:
  - phase: 01-01
    provides: signup engine, seat-count triggers, outbox table, write gate, demo page
  - phase: 01-04
    provides: makeSession, countRows and assertInvariants test helpers
provides:
  - cancel() and setCapacity() in the registration engine, sharing one fill step
  - POST /api/demo/cancel and a Cancel my spot button
  - Local proof of FIFO promotion with conflict-skip, and of the seat rules under a mixed race
  - A named test that pins the stranded-seat gap for Phase 7
affects: [01-06, 01-07, phase-6, phase-7]

tech-stack:
  added: []
  patterns:
    - Any operation that can free a seat runs fillStatements in its own batch
    - Promotion order is read from outbox.id, never from promoted_at

key-files:
  created:
    - apps/api/test/promotion.test.ts
    - apps/api/test/invariants.test.ts
  modified:
    - apps/api/src/registration/engine.ts
    - apps/api/src/routes/demo.ts
    - packages/shared/src/index.ts
    - apps/mobile/src/components/demo-session.tsx

key-decisions:
  - "The fill statement's LIMIT is wrapped in coalesce(..., 0); the version in 01-RESEARCH.md errors for an unknown session"
  - "Cancelling for an unknown session answers 200 cancelled false, the same as having nothing to cancel"

patterns-established:
  - "Tests that reuse user names give each session its own time slot, or the conflict rule applies"

requirements-completed: []

duration: 5min
completed: 2026-12-29
---

# Phase 1 Plan 05: Cancel and Promote Summary

**One atomic D1 batch cancels a spot, promotes the next eligible waitlister by seq and records it in the outbox; locally, 10 parallel cancels gave exactly 10 promotions in queue order**

## Performance

- **Duration:** about 5 min
- **Completed:** 2026-12-29
- **Tasks:** 2 of 2

## Results (local D1 only)

| Test | Result |
|---|---|
| 10 parallel cancels, 30 seats, 170 waiting, third in line has a time conflict | 10 promotions, the same ordered list of user ids as expected; the conflicted person still waits; 30 confirmed, 160 waitlisted |
| Outbox after those cancels | 10 promoted rows for 10 different registrations |
| 10 parallel repeats of one cancel | 1 cancellation, 1 promotion |
| Mixed race, 10 rounds of 151 calls in random order | No call threw; all invariants held; A ended at 35 of 35 and B at 20 of 20 every round |
| Capacity 30 to 35 | Exactly the first 5 eligible promoted, in order |
| Capacity below the confirmed count | BELOW_CONFIRMED, rows unchanged |

Each mixed round has 130 signups across two overlapping sessions, 20 cancels and 1 capacity raise.

## Task Commits

1. **Task 1: Cancel and promote** - `a8395ee` (test), `734e873` (feat)
2. **Task 2: Mixed race and capacity** - `f450acc` (test), `a909057` (feat, includes the unknown-session fix)

## Verification

- `npm run check` exits 0: 71 of 71 tests in 7 files, web build, 11 of 11 smoke checks.
- promotion.test.ts passed five times in a row. After the fix, promotion and invariants together passed five more times (14 of 14).
- The API suite takes about 4 seconds.
- Red before green: all 7 promotion tests failed first. In Task 2, 5 of 6 failed first; the stranded-seat test passed at once, because it describes current behavior and uses only code from Task 1.
- Headless Chrome on a throwaway database: sign up (13 of 30), cancel (12 of 30), sign up again (13 of 30). On the full session: number 2, cancel, rejoin, number 1 after one seated person cancelled, then "You are signed up." after another did.
- Only the engine writes registrations under apps/api/src.

Not tested: any of this on deployed D1 (plan 06). This plan did not deploy.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Promotion SQL failed for an unknown session**
- **Found during:** Task 2, by the NOT_FOUND test
- **Issue:** In the SQL from 01-RESEARCH.md, the LIMIT subquery is NULL when the session does not exist, and SQLite raises SQLITE_MISMATCH. setCapacity threw, and POST /api/demo/cancel returned 500. Task 1's commit has this fault. No seat data was affected.
- **Fix:** `LIMIT coalesce((SELECT max(0, ...)), 0)`. A new HTTP test failed with 500 before the fix and passes now.
- **Files modified:** apps/api/src/registration/engine.ts, apps/api/test/promotion.test.ts
- **Commit:** a909057

### Test correction

Three promotion tests failed on the first implementation run because they reused names in sessions at the same time, so the conflict rule correctly skipped those people. Each small session now has its own time slot. No assertion changed.

### Acceptance check that does not match literally

`grep -c "db.batch(" engine.ts` prints 0, because the calls are written `db.batch<Type>(`. There are three such calls, one each in signup, cancel and setCapacity.

## Known Gap (intentional)

Stranded seat: if a waitlister is skipped for a conflict and the conflict later clears, the free seat is not offered to them. Pinned by "known gap for Phase 7: freed seat is not offered after a conflict clears".

## Notes for Later Plans

- Use the engine's SQL, not the research version, if the statement is copied anywhere.
- PLAT-03 stays pending until the deployed runs and the recorded decision (plans 06 and 07).
- Nothing reads the outbox yet.

## User Setup Required

None.

## Next Phase Readiness

Ready for plan 06 (deployed spike runs).

## Self-Check: PASSED
