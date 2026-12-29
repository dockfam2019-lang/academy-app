---
phase: 01-foundation-and-data-layer-spike
plan: 08
subsystem: docs
tags: [readme, onboarding, github-actions, ci]

requires:
  - phase: 01-02
    provides: Commit hook, CI workflow, push protection
  - phase: 01-07
    provides: Database decision and a code base without test routes
provides:
  - README with setup, daily commands, secret rules, database changes and deploy steps
  - Phase 1 on GitHub main, with CI green on GitHub's runner
  - npm run check also runs the verdict rule tests
affects: [all later phases]

tech-stack:
  added: []
  patterns:
    - Run npm run check before a push; CI runs the same command

key-files:
  created: []
  modified:
    - README.md
    - package.json
    - .planning/phases/01-foundation-and-data-layer-spike/01-VALIDATION.md

key-decisions:
  - "npm run check now includes the check-runs verdict tests, so CI covers them"

patterns-established:
  - "README commands are tested in a fresh clone before they are published"

requirements-completed: [PLAT-01, PLAT-02]

duration: 6min
completed: 2026-12-29
---

# Phase 1 Plan 08: Setup Guide and First CI Run Summary

**A README that takes a new person from clone to a working signup page, tested in a fresh clone, and Phase 1 pushed to GitHub with the first CI run green**

## Performance

- **Duration:** about 6 min
- **Completed:** 2026-12-29
- **Tasks:** Tasks 1 and 3 done. Task 2: push approved, user review still open (see below)

## Push

Push: approved
Origin-before: 1af5957b431c75ad24e6166a4c2cdd2254f223f0
Pushed-SHA: ffbc110e7c71edcb611361f424410fb04c24f29a

Basis for the approval: on 2026-12-29 the user said "you have all permission" and "dont ask for my permission anymore". The orchestrator then told the user that this would include the push to GitHub at the end, and the user replied "keep going through all the plans". This was relayed by the orchestrator.

Pushed-SHA is the last commit before this summary. The commit that adds this summary is pushed after it, so its CI result cannot be written here.

## User Review

User review: not yet done, offered after the phase

The user has not confirmed the page or the database decision. The executor ran the walkthrough instead, as an automated check in headless Chrome against a fresh local database:

- 12 of 30 seats, Sign up, 13 of 30, still 13 after a reload, Cancel my spot, 12 of 30.
- On demo-session-full: Join the waitlist, then "You are number 2 on the waitlist".
- No console errors.

Commits already used GitHub's private no-reply address before this plan. Git settings were not changed.

## Task Commits

1. **Addition: verdict rule tests in the full check** - `91b1fd9` (chore)
2. **Task 1: README** - `ffbc110` (docs)
3. **Task 3: Push and CI** - no code commit; ci.yml needed no change

## CI Runs

| Run | Commit | Result |
|---|---|---|
| 52594397285 | ffbc110 | success, 78 s, first attempt |

It scanned 43 commits for secrets and found none, then ran `npm ci` and `npm run check` on Ubuntu.

## Verification

- Fresh clone, following the README: `npm install` and `npm run dev` served the page, and the full walkthrough above passed. `core.hooksPath` is `.githooks`.
- In the same clone, `npm run seed` worked, and the walkthrough also passed on port 8081 with `dev:api` and `dev:web`. This was the first browser test of that pair.
- The README's local database steps worked with a trial table, in that clone only.
- Second fresh clone: `npm ci` and `npm run check` exit 0 (secret guard, types, 70 of 70 tests, 12 of 12 verdict tests, web build, smoke test).
- `check-runs.mjs --require-pass` exits 0.
- The deployed smoke test passes: 6 of 6, with signup closed.
- Before the push, `gitleaks git --redact` found nothing in the full history. A search of the history for the Cloudflare account id, the deployed host name and the local home path had no hits.
- Secret scanning and push protection both read back as `enabled`.

Not tested: the README's deploy steps and the remote migration command, because this plan makes no remote changes; the README on a computer other than this Mac; and a push actually being refused by push protection.

## Deviations from Plan

**1. [Requested by the orchestrator] The verdict rule tests are part of `npm run check`**
- Added the script `test:check-runs`, which runs `node --test` on apps/api/scripts/check-runs.test.mjs.
- **Commit:** 91b1fd9

**2. [Task 2] No stop at the human checkpoint**
- The orchestrator asked for this. The open review is recorded above and is still pending in 01-VALIDATION.md.

**3. [Requested by the orchestrator] Phase 1 is not marked complete**
- The planning tool ticked the whole phase in ROADMAP.md and STATE.md. Those marks were set back, because code review and verification come first.

The clone tests used a local copy of the repo, because the README had to be tested before the push. The README tells people to copy the address from GitHub's Code button.

## Issues Encountered

- `npm install` reports 7 moderate vulnerabilities in dependencies. They were not looked into in this plan.
- Stopping `wrangler dev` by its port left its parent process running. Both were stopped, and the local demo database was deleted, so the next `npm run dev` starts fresh.

## User Setup Required

None.

## Next Phase Readiness

Ready for the Phase 1 code review and verification. The user review above is still open.

## Self-Check: PASSED
