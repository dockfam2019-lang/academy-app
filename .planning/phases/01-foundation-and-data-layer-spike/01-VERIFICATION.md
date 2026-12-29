---
phase: 01-foundation-and-data-layer-spike
verified: 2026-12-29T19:25:00Z
status: human_needed
score: 5/5 roadmap success criteria verified; 29/31 plan truths verified, 2 need the user
overrides_applied: 0
human_verification:
  - test: "Run npm run dev and open http://localhost:8787. Sign up, refresh, cancel. Then open /sessions/demo-session-full and join the waitlist."
    expected: "12 of 30 becomes 13, stays 13 after the refresh, and goes back to 12. On the full session: You are number 2 on the waitlist."
    why_human: "Plan 08 requires the user to have seen the page. Only automated walkthroughs have been done."
  - test: "Read the 'Database: Cloudflare D1' row under Key Decisions in .planning/PROJECT.md, including its limits."
    expected: "The user agrees with choosing D1, and with 3 seconds as the response-time limit, or asks for a change."
    why_human: "Plan 08 requires the user's agreement. Nobody can give it for them."
  - test: "Open the other live app on the same Cloudflare account and check that it works as usual."
    expected: "It is unchanged."
    why_human: "Plan 03 says nothing else in the account was changed. The verifier was not allowed to look at that app."
---

# Phase 1: Foundation and Data-Layer Spike Verification Report

**Phase Goal:** The project has a safe, runnable codebase and a proven data layer that can guarantee exact seat counts, FIFO promotion and room-conflict rejection
**Verified:** 2026-12-29T19:25:00Z
**Commit:** `c2d5541` (local main equals origin/main)
**Status:** human_needed
**Re-verification:** No, initial verification

No gaps were found. Three items need the user.

Method: a fresh clone from GitHub, run in a temporary folder; separate race and browser tests written for this check; read-only queries on the deployed `academy-dev` database; the GitHub API; and the saved run files.

**MVP format note:** ROADMAP.md marks this phase `mode: mvp`, but its goal is not a user story ("As a ..., I want to ..., so that ..."). The MVP rules say to stop in that case. This check used the five roadmap success criteria instead, as the task asked. Phases 2, 3 and 7 are also marked mvp and have goals in the same style. To use the MVP checks there, set the goals with `/gsd mvp-phase`.

## Goal Achievement

### Roadmap Success Criteria

| # | Truth | Status | Evidence |
|---|---|---|---|
| 1 | Clone, follow the setup, run web, API and shared package from one monorepo, with the Worker serving the web build | VERIFIED | Fresh clone from GitHub: `npm install` worked and set the commit hook; `npm run check` exited 0. The Worker served the page and the API on one port. See the note below the table |
| 2 | Secrets and data files blocked, push protection on, seed data clearly fake | VERIFIED | Real commit attempts with `git add -f` in the clone: `.env`, `.dev.vars`, `.p8`, `.csv`, `.sql` and a token inside a text file were all refused, and a plain file was accepted. All five file types are also ignored by git. GitHub reports secret scanning and push protection `enabled`. The page says "Demo with made-up data" |
| 3 | 200 signups for 30 seats give exactly 30, then 10 cancels give 10 FIFO promotions that skip a conflict | VERIFIED | Three saved deployed runs, plus a separate HTTP race test on a local server: 30 and 170, then 10 promoted in queue order, with the conflicted person still waiting |
| 4 | Overlapping sessions in one room are rejected by the data layer | VERIFIED | The triggers exist on deployed D1 and locally. Local test: overlap 409 ROOM_OVERLAP, back-to-back 201, 20 parallel creates gave 1 session. With the trigger disabled, the room tests fail |
| 5 | Decision and test evidence recorded in PROJECT.md, with fallbacks in order | VERIFIED | The Key Decisions row names D1, the measurements, the limits, the evidence file, and the fallbacks: Durable Object on D1, then Postgres via Hyperdrive. Its numbers match the run files |

**Score:** 5/5

Note on criterion 1: `npm run dev` itself was not run, because its port 8787 was reserved. Its four steps (web build, migration, seed, `wrangler dev`) were run separately in the clone, with the server on another port.

### Plan Truths

| Plan | Verified | Not verified |
|---|---|---|
| 01 | 4/4 | |
| 02 | 4/4 | |
| 03 | 3/4 | "Nothing else in the Cloudflare account was changed" is UNCERTAIN: outside what the verifier may check |
| 04 | 4/4 | |
| 05 | 4/4 | |
| 06 | 4/4 | |
| 07 | 4/4 | |
| 08 | 2/3 | "The user has seen the page work and agrees with the database decision" is UNCERTAIN: not done yet |

**Score:** 29/31

### User Flow Coverage

Checked in headless Chrome against the clone's local server. No console errors.

| Step | Seen on the page | Status |
|---|---|---|
| Open the page | 12 of 30 seats, Sign up | VERIFIED |
| Sign up | 13 of 30 seats, "You are signed up." | VERIFIED |
| Reload | Still 13 of 30 | VERIFIED |
| Cancel my spot | 12 of 30 seats | VERIFIED |
| Join the waitlist of the full session | "You are number 2 on the waitlist" | VERIFIED |

## How Strong Is the Deployed Evidence?

The spike routes were removed on purpose, so the deployed runs cannot be repeated at HEAD. They were judged this way:

- **The test was sound.** At `d0cb179` the runner sends 200 requests at once and reads the results back from database rows, not from the signup answers. The expected promotion order is worked out before the cancels.
- **The verdict follows from the files.** `check-runs.mjs --require-pass` exits 0. A separate read of the three files agrees: 22 of 22 assertions in each, all deployed, all on `d0cb179`.
- **The tested code is still the current code.** The registration engine, session creation, migrations and shared package are unchanged since `d0cb179`.
- **The database shows matching traffic.** The deployed registrations counter stands at 1207. The seed (18), two probe runs (2) and the insert attempts in the three run files (396 + 396 + 395) add up to exactly 1207. This supports that the runs happened and that there were no other signup runs on this database.

Limits, all stated in PROJECT.md too:

- The control confirmed 40 for 30 seats, so the race at the database was about 10 wide, not 200.
- One computer and one Cloudflare data center were used.
- No request failed, so retries were not exercised.
- 1,000 users at once was not tested (Phase 10).

## Required Artifacts and Key Links

All planned artifacts exist, have real content and are used, except `apps/api/scripts/spike.mjs`, which plan 07 removed on purpose and which is still in git at `d0cb179`.

The link tool reported six links as not found. None is a gap:

| Link | Finding |
|---|---|
| demo.ts to engine.ts `signup()`; demo.ts to create.ts `createSession()` | WIRED. The tool could not read the search pattern; both calls are in the code |
| wrangler.jsonc to `../mobile/dist`; package.json to `core.hooksPath` | WIRED. Same pattern problem; both are in the files and work in the clone |
| spike.mjs to the demo routes; index.ts to the spike routes | Removed on purpose in plan 07; present at `d0cb179` |

### Data-Flow Trace

| Artifact | Data | Source | Status |
|---|---|---|---|
| demo-session.tsx | Seats, own status, place in line | `GET /api/demo/sessions/:id`, which queries D1 | FLOWING |

## Behavioral Checks

| Check | Result | Status |
|---|---|---|
| `npm run check` in the fresh clone | 70 of 70 tests, 12 of 12 verdict tests, secret guard, web build and smoke test | PASS |
| CI on `c2d5541` | Success. Log shows 44 commits scanned, no leaks, 70 tests passed | PASS |
| Conflict skip removed from the engine (clone only) | The FIFO promotion test fails, so it does test the rule | PASS |
| Deployed smoke test | 6 of 6 | PASS |
| Deployed spike and write routes | POST to signup, cancel, sessions and `/api/spike/runs` returns 404 | PASS |
| Deployed Worker secrets | None | PASS |
| Deployed database | Both migrations, four triggers, the `not_overbooked` rule, 2 demo sessions, 18 demo registrations, no spike table | PASS |
| Full-history search for the account id and deployed host name | 0 commits | PASS |

`probe-remote.mjs` was not run again, because it writes to the remote database. Its result was checked by reading the deployed schema instead. The phase has no `probe-*.sh` scripts.

## Requirements Coverage

| Requirement | Plans | Status | Evidence |
|---|---|---|---|
| PLAT-01 | 01, 03, 08 | SATISFIED | Criterion 1 |
| PLAT-02 | 02, 08 | SATISFIED | Criterion 2 |
| PLAT-03 | 03, 04, 05, 06, 07 | SATISFIED | Criteria 3, 4 and 5 |

REQUIREMENTS.md maps only these three to Phase 1. None is orphaned.

## Anti-Patterns Found

No TBD, FIXME, XXX, TODO or HACK markers in `apps`, `packages`, `scripts`, the README or the CI file. No stubs.

| Item | Severity | Note |
|---|---|---|
| Demo routes take the user id from the request | Info | Marked in the code as demo only. Writes are closed on the deployed site. Must change in Phase 2 |
| A skipped waitlister is not offered a free seat after their conflict clears | Info | Outside the Phase 1 criteria. Recorded for Phase 7 in ROADMAP.md and STATE.md |
| `git commit --no-verify` skips the local hook | Info | CI scans too, but only after a push. GitHub push protection covers known token types, not CSV files |
| A push being refused by GitHub was never tried | Info | The setting is on; the criterion asks for no more |
| 7 moderate npm audit findings, per the plan 08 summary | Info | Not looked into yet |

## Human Verification Required

### 1. See the page work

**Test:** Run `npm run dev` and open http://localhost:8787. Sign up, refresh, cancel. Then open `/sessions/demo-session-full` and join the waitlist. For a clean start, first delete `apps/api/.wrangler/state`.
**Expected:** 12 becomes 13, stays 13, then goes back to 12. On the full session: "You are number 2 on the waitlist".
**Why human:** Plan 08 asks for the user's own look.

### 2. Agree with the database decision

**Test:** Read the "Database: Cloudflare D1" row in PROJECT.md, including the limits.
**Expected:** Agreement with D1 and the 3-second limit, or a requested change.
**Why human:** It is the user's decision.

### 3. Check the other app

**Test:** Open the other live app on the same Cloudflare account.
**Expected:** It works as usual.
**Why human:** The verifier was not allowed to look at it.

## Gaps Summary

None. The phase can be marked complete once the user has answered the items above.

---

_Verified: 2026-12-29T19:25:00Z_
_Verifier: Claude (gsd-verifier)_
