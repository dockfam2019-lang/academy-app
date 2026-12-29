---
phase: 01-foundation-and-data-layer-spike
plan: 04
subsystem: api
tags: [d1, concurrency, waitlist, triggers, vitest, hono]

requires:
  - phase: 01-01
    provides: signup engine, seat and room triggers, write gate, demo page
  - phase: 01-03
    provides: proof that the triggers work on deployed D1, so no fallback applies here
provides:
  - Local proof that 200 parallel signups fill exactly 30 of 30 seats, with a control that overbooks
  - makeSession, countRows and assertInvariants test helpers
  - createSession() and POST /api/demo/sessions, with ROOM_OVERLAP and DUPLICATE_ID answers
  - waitlistPosition in the session view, and the waitlist wording on the page
affects: [01-05, 01-06, 01-07, phase-3, phase-6, phase-7]

tech-stack:
  added: []
  patterns:
    - Race tests check totals in the database and have a control that must fail the rule
    - The database refuses bad writes; code only translates the error into a reason code

key-files:
  created:
    - apps/api/src/sessions/create.ts
    - apps/api/src/spike/naive.ts
    - apps/api/test/helpers.ts
    - apps/api/test/room.test.ts
  modified:
    - apps/api/test/signup.test.ts
    - apps/api/src/routes/demo.ts
    - packages/shared/src/index.ts
    - apps/mobile/src/components/demo-session.tsx

key-decisions:
  - "The signup engine, triggers and migrations passed the race tests unchanged"
  - "The NewSession type comes from newSessionSchema in @academy/shared and is re-exported by create.ts"

patterns-established:
  - "Waitlist order is always seq, never created_at"
  - "Each test uses its own session and room ids, because tests in one file share a database"

requirements-completed: []

duration: 4min
completed: 2026-12-29
---

# Phase 1 Plan 04: Signup Burst and Room Overlap Summary

**200 parallel signups fill exactly 30 of 30 seats locally while a count-then-insert control confirms all 200, and the D1 triggers refuse double-booked rooms**

## Performance

- **Duration:** about 4 min
- **Completed:** 2026-12-29
- **Tasks:** 2 of 2

## Results

| Test | Result |
|---|---|
| 200 parallel signups, 30 seats, engine called directly | 30 confirmed, 170 waitlisted, counter 30 |
| The same over HTTP | 200 answers with status 201, same totals |
| Naive control, 200 parallel, 30 seats | 200 confirmed (overbooked, as it must be) |
| 20 parallel repeats by one person | 1 row, 1 id, 1 created and 19 existing |
| 20 parallel creates for one room slot | 1 created, 19 ROOM_OVERLAP |
| A direct 31st confirmed row | Refused by the not_overbooked CHECK |

Totals are counted from database rows, not from responses.

## Task Commits

1. **Task 1: Waitlist and burst** - `c3a5c08` (test), `70f7860` (feat)
2. **Task 2: Room overlap** - `d8a804f` (test), `e84a692` (feat)

## Verification

- `npm run check` exits 0: 57 of 57 tests in 5 files, web build, 11 of 11 smoke checks.
- signup.test.ts passed five times in a row (12 of 12). After Task 2 changed the helper, signup.test.ts and room.test.ts together passed five more times (36 of 36). The control confirmed 200 in each of those five runs.
- Red before green: in Task 1 only the two waitlist-position tests failed first. The burst, retry and refusal tests passed at once, because the engine from plan 01 was already correct. In Task 2 the test file failed because create.ts did not exist.
- Headless Chrome on a throwaway database: demo-session-full showed "Join the waitlist", then "You are number 2 on the waitlist", also after a reload. An overlapping session showed "You already have a session at that time".
- With `npm run dev` running, two overlapping curl posts returned 201 and then 409 `{"error":"ROOM_OVERLAP"}`. The curl row was deleted afterwards.
- No migration or schema file mentions spike_naive_signups, and no route uses the naive code.

Not tested: any of this on deployed D1 (plan 06). Local tests say nothing about overload or latency. This plan did not deploy, so the public site still has the plan 03 version.

## Deviations from Plan

No fixes were needed. Small additions beyond the listed behaviors: one person racing for two overlapping sessions, a check that assertInvariants notices a wrong counter, and tests for the 400 and closed-gate answers of the new route. The route also returns 409 `DUPLICATE_ID`, which the plan defined for createSession but not for HTTP.

## Issues Encountered

None.

## Notes for Later Plans

- PLAT-03 stays pending until the deployed runs and the recorded decision (plans 06 and 07).
- src/spike/naive.ts moves into test code in plan 07.

## User Setup Required

None.

## Next Phase Readiness

Ready for plan 05 (cancel and promotion).

## Self-Check: PASSED
