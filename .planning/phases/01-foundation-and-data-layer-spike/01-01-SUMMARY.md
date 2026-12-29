---
phase: 01-foundation-and-data-layer-spike
plan: 01
subsystem: infra
tags: [expo, expo-router, cloudflare-workers, hono, d1, drizzle, vitest, zod]

requires: []
provides:
  - npm workspaces monorepo (apps/mobile, apps/api, packages/shared) with one install
  - One Worker serving the Expo web build and /api/*
  - D1 migrations with room-overlap and seat-counter triggers
  - signup() engine, the only code that writes registrations
  - Demo page with a working signup, and an end-to-end smoke test (local, --url, --deployed)
affects: [01-02, 01-03, 01-04, 01-05, 01-06, 01-07, 01-08, phase-2, phase-6, phase-7]

tech-stack:
  added: [expo 58.1.5, react-native 0.88.2, react 19.3.0, hono 4.13.28, "@hono/zod-validator 0.9.3", zod 4.6, drizzle-orm 0.45, drizzle-kit 0.31, wrangler 4.177.0, vitest 5.1.2, "@cloudflare/vitest-plugin 1.13.2", typescript 6.0.3]
  patterns:
    - Seat changes are one atomic db.batch() of commented raw SQL, read back with RETURNING
    - Seat counts are kept by triggers, with a CHECK as the last defence
    - Demo writes are closed by default and answer like an unknown path
    - Request and response shapes come from zod schemas in @academy/shared

key-files:
  created:
    - apps/api/src/registration/engine.ts
    - apps/api/src/db/schema.ts
    - apps/api/migrations/0000_init.sql
    - apps/api/migrations/0001_triggers.sql
    - apps/api/src/gate.ts
    - apps/api/src/routes/demo.ts
    - apps/api/src/seed/fake-data.ts
    - apps/api/scripts/seed.mjs
    - apps/api/test/demo-routes.test.ts
    - apps/mobile/src/components/demo-session.tsx
    - packages/shared/src/index.ts
    - scripts/smoke.mjs
    - scripts/check-account.mjs
  modified:
    - .gitignore

key-decisions:
  - "wrangler is pinned to exactly 4.177.0; npm had saved it as a caret range"
  - "Template AGENTS.md, .claude/, LICENSE, README.md and scripts/reset-project.js were removed from apps/mobile"
  - "PLAT-01 stays pending until plan 08 writes the documented dev setup"

patterns-established:
  - "Drizzle defines tables; triggers live in hand-written migrations guarded by schema-guard.test.ts"
  - "Smoke and browser tests use a throwaway --persist-to folder, never the developer's local data"

requirements-completed: []

duration: 7min
completed: 2026-12-29
---

# Phase 1 Plan 01: Walking Skeleton Summary

**An Expo web page served by one Hono Worker that signs a demo visitor up through an atomic D1 batch, moving 12 of 30 seats to 13 and keeping it after a reload**

## Performance

- **Duration:** about 7 min
- **Completed:** 2026-12-29T18:33:52Z
- **Tasks:** 4 of 4 (Task 1 was answered before execution started)

## Approvals

| Item | Answer | Basis |
|---|---|---|
| 1. Cloudflare login | Handled by the orchestrator. Account chosen, stored locally | `npm run check:account` printed "Account OK" during Task 2 |
| 2. Install `vitest` | Yes | On 2026-12-29 the user said "you have all permission" and "dont ask for my permission anymore", as relayed by the orchestrator |
| 3. Fix outdated setup notes in CLAUDE.md (plan 07) | Yes | Same basis as item 2 |

CLAUDE.md was not changed in this plan.

## Accomplishments

- One root `npm install` sets up the page, API and shared package.
- `npm run dev` builds the page, migrates, seeds and serves everything on http://localhost:8787.
- Double signups return the same registration. The database keeps the seat count itself.
- Writes are closed unless `DEMO_WRITES` is on or a valid spike token is sent.

## Task Commits

1. **Task 1: Approvals and login** - no commit (see Approvals)
2. **Task 2: Monorepo scaffold and smoke test** - `f17c450` (feat)
3. **Task 3: Seat rules and signup engine** - `32d3288` (test), `a5a3805` (feat)
4. **Task 4: Sign up from the page** - `2c3df57` (test), `45e0afc` (feat)

## Verification

- `npm run check` exits 0: type checking in all three workspaces, 19 of 19 tests in 3 files, web build, 11 of 11 smoke checks.
- Red before green: the smoke test had 4 passes and 7 failures after Task 2. The new tests failed before each implementation.
- `npm run seed` ran twice and demo-session still had 12 confirmed.
- Headless Chrome: 12 of 30, click Sign up, 13 of 30, still 13 after a reload. The unknown-session page and the "switched off" message also showed correctly, with no console errors.
- `npm run dev` was started once, checked on port 8787 and stopped.

Not tested: a deployed Worker or deployed D1 (plan 03), parallel signups (plan 04), `dev:web` hot reload with `dev:api` in a browser (only the CORS rule has a test), and iOS.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Malformed JSON would have returned 500**
- **Found during:** Task 4
- **Issue:** Hono throws on broken JSON, and the planned onError handler turns every error into a 500
- **Fix:** onError returns 400 `INVALID_REQUEST` for Hono's 400 errors
- **Files modified:** apps/api/src/index.ts
- **Verification:** covered in demo-routes.test.ts
- **Committed in:** 45e0afc

**2. [Rule 2 - Missing critical] Tests for the write gate and route answers**
- **Found during:** Task 4
- **Issue:** The acceptance criteria for 404 and 400 answers had no automated check
- **Fix:** Added apps/api/test/demo-routes.test.ts, which was not in the plan's file list
- **Committed in:** 2c3df57

**Total deviations:** 2 auto-fixed. No scope change, and no packages beyond the approved list.

## Issues Encountered

`npm audit` reports 7 moderate advisories, all in development tooling that comes with drizzle-kit (an old esbuild) and Expo (minimatch). npm's only offered fix downgrades drizzle-kit and Expo to old versions, so nothing was changed.

## Notes for Later Plans

- Some template dependencies in apps/mobile (for example expo-image and @expo/ui) are no longer imported. They were left in place because removing them was not in the plan.
- The demo-session-full page shows "Sign up"; plan 04 adds the waitlist wording.
- The app icon and splash image are still Expo's template art until branding work.

## User Setup Required

None beyond the Cloudflare login.

## Next Phase Readiness

Ready for plan 02 (secret guards) and plan 03 (deployment).

## Self-Check: PASSED
