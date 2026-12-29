---
phase: 01-foundation-and-data-layer-spike
reviewed: 2026-12-29T19:22:49Z
depth: standard
files_reviewed: 54
files_reviewed_list:
  - .gitattributes
  - .githooks/pre-commit
  - .github/workflows/ci.yml
  - .gitignore
  - .gitleaks.toml
  - apps/api/drizzle.config.ts
  - apps/api/migrations/0000_init.sql
  - apps/api/migrations/0001_triggers.sql
  - apps/api/package.json
  - apps/api/scripts/check-runs.mjs
  - apps/api/scripts/probe-remote.mjs
  - apps/api/scripts/seed.mjs
  - apps/api/src/db/schema.ts
  - apps/api/src/env.ts
  - apps/api/src/gate.ts
  - apps/api/src/index.ts
  - apps/api/src/registration/engine.ts
  - apps/api/src/routes/demo.ts
  - apps/api/src/seed/fake-data.ts
  - apps/api/src/sessions/create.ts
  - apps/api/test/demo-routes.test.ts
  - apps/api/test/helpers.ts
  - apps/api/test/invariants.test.ts
  - apps/api/test/naive.ts
  - apps/api/test/promotion.test.ts
  - apps/api/test/room.test.ts
  - apps/api/test/schema-guard.test.ts
  - apps/api/test/seed.test.ts
  - apps/api/test/setup.ts
  - apps/api/test/signup.test.ts
  - apps/api/tsconfig.json
  - apps/api/vitest.config.ts
  - apps/api/wrangler.jsonc
  - apps/api/wrangler.test.jsonc
  - apps/mobile/.gitignore
  - apps/mobile/app.json
  - apps/mobile/package.json
  - apps/mobile/src/app/_layout.tsx
  - apps/mobile/src/app/index.tsx
  - apps/mobile/src/app/sessions/[id].tsx
  - apps/mobile/src/components/demo-session.tsx
  - apps/mobile/src/components/themed-text.tsx
  - apps/mobile/src/components/themed-view.tsx
  - apps/mobile/src/constants/theme.ts
  - apps/mobile/src/hooks/use-color-scheme.ts
  - apps/mobile/src/hooks/use-color-scheme.web.ts
  - apps/mobile/src/hooks/use-theme.ts
  - package.json
  - packages/shared/package.json
  - packages/shared/src/index.ts
  - scripts/check-account.mjs
  - scripts/ensure-expo-env.mjs
  - scripts/smoke.mjs
  - scripts/test-secret-guard.sh
findings:
  critical: 1
  warning: 9
  info: 5
  total: 15
status: issues_found
---

# Phase 1: Code Review Report

**Reviewed:** 2026-12-29T19:22:49Z
**Depth:** standard
**Files Reviewed:** 54
**Status:** issues_found

## Narrative Findings (AI reviewer)

## Summary

No way was found to overbook a session, promote out of order, or write to the public site. The one critical finding is in the secret guard: the CI check does not see real spreadsheets or databases, although its test suite says it does.

The engine findings share one cause. The rules hold when registrations are inserted or change status, but not when a registration is deleted or a session itself changes (time, status). No Phase 1 route does those things, so nothing is broken for users today. Phases 4, 7 and 8 will do all of them.

"Confirmed" means the behavior was reproduced with a throwaway test against local D1, or in a temporary git repo with gitleaks 8.30.1. "Confirmed by reading" means the code path was traced but not run. The throwaway tests are deleted.

## Critical Issues

### CR-01: CI passes real spreadsheets, databases and key files

**Severity:** BLOCKER
**File:** `.github/workflows/ci.yml:34`, `.gitleaks.toml:5-17`, `scripts/test-secret-guard.sh:114-122`
**Evidence:** Confirmed

**Issue:** The path rules in `.gitleaks.toml` do not fire for several kinds of commit, so `gitleaks git --redact` exits 0. The local hook blocks the first three, but CI is the only check when the hook does not run: `--no-verify`, an upload through the GitHub website, or a clone where `npm install` was not run.

| Committed | Hook | CI command |
|---|---|---|
| Binary `people.xlsx`, `data.sqlite`, `data.db`, `key.p12` | blocked | **passes** |
| Empty `people.csv` | blocked | **passes** |
| `notes.txt` renamed to `people.csv`, content unchanged | blocked | **passes** |
| `people.csv` or a GitHub token added inside a merge commit | not tested | **passes** |

The guard test misses this because it writes the text "harmless text" into `data.sqlite` instead of binary content. Real files of these types are binary.

The scan of this repo's full history, including merge commits, found no secrets, and no forbidden file name is in the history.

**Fix:** Check names in CI with git itself, and include merge commits in the content scan. Both commands were tried: the first lists a binary file added in a merge, and the second catches a token added in a merge and passes on this repo.

```yaml
- name: Check every file name in the history
  run: |
    # Move check_names out of the hook into scripts/check-names.sh and use it in both places.
    git log --all -m --name-only -z --diff-filter=ACMR --format= | bash scripts/check-names.sh

- name: Scan the full history for secrets
  run: gitleaks git --redact --ignore-gitleaks-allow --log-opts="--full-history --all -m"
```

In the guard test, add binary content, an empty file, a rename and a merge commit, and run them against the exact CI commands.

## Warnings

### WR-01: Deleting a confirmed registration loses the seat for good

**Severity:** WARNING
**File:** `apps/api/migrations/0001_triggers.sql:29-40`
**Evidence:** Confirmed

**Issue:** The seat counter has triggers for INSERT and UPDATE OF status, but none for DELETE.
**Sequence:** Capacity 1. One person signs up, then their row is deleted. The counter stays at 1 with 0 confirmed rows, and the next person is waitlisted in an empty session.
**Reach:** No current code deletes registrations, except the probe script, which also deletes its sessions. Account deletion is planned for Phase 7. The file header says these rules hold "whatever code is running". Changing `session_id` on a row has the same gap (by reading).

**Fix:** Add a new migration, and add the trigger to `schema-guard.test.ts`:

```sql
CREATE TRIGGER reg_count_delete AFTER DELETE ON registrations
WHEN OLD.status = 'confirmed'
BEGIN
  UPDATE sessions SET confirmed_count = confirmed_count - 1 WHERE id = OLD.session_id;
END;
```

This corrects the count but promotes nobody, so account deletion should still cancel through the engine first.

### WR-02: Moving or restoring a session can give one person two seats at the same time

**Severity:** WARNING
**File:** `apps/api/src/registration/engine.ts:29-32`, `apps/api/migrations/0001_triggers.sql:18-26`
**Evidence:** Confirmed, both sequences

**Issue:** Attendee conflicts are checked only at signup and promotion. Changing a session rechecks the room, but not the people.
**Sequence 1:** A person has seats in back-to-back sessions A and B. A's end time moves 500 ms into B. The person is confirmed in both.
**Sequence 2:** A person has a seat in A. A is cancelled, so they can sign up for B at the same time. A is published again. They are confirmed in both.
**Reach:** No route changes sessions yet. Phase 8 plans moves and cancellations, but the roadmap does not mention this case.

**Fix:** Decide the policy before Phase 4 or 8, for example: refuse the change, or allow it and tell the affected people. Then put all session changes in one engine function that finds the affected people in the same batch. Do not leave them as plain `UPDATE sessions` statements.

### WR-03: Publishing a session again does not fill free seats, and a newcomer can jump the line

**Severity:** WARNING
**File:** `apps/api/src/registration/engine.ts:97`
**Evidence:** Confirmed

**Issue:** The fill step runs only on a cancel or a capacity change, and only while the session is published. Nothing runs it when a session becomes published again.
**Sequence:** Capacity 1, w1 has the seat, w2 waits. The session goes to draft, w1 cancels, the session is published. There are now 0 confirmed and 1 waiting. A newcomer signs up and gets the seat, while w2 is still number 1 in line with no conflict.
**Not the known gap:** The Phase 7 item covers a time conflict that clears. Its planned fix (fill the cancelling person's other sessions) would not cover this.

**Fix:** Make publishing an engine function that runs `UPDATE sessions SET status = 'published'` and `fillStatements(...)` in one batch. Raising capacity while in draft needs the same step.

### WR-04: A person with a seat in a cancelled session is told they are signed up

**Severity:** WARNING
**File:** `apps/api/src/routes/demo.ts:33-59`, `packages/shared/src/index.ts:26-44`, `apps/api/src/registration/engine.ts:62-66`, `apps/mobile/src/components/demo-session.tsx:147-153`
**Evidence:** API and engine confirmed; page text confirmed by reading

**Issue:** The session view does not return the session's status, so the page cannot know that it was cancelled.
**Sequence:** A person has a seat and the session's status becomes `cancelled`. GET returns `me.status: "confirmed"`, and the page shows "You are signed up." Signing up again also returns `existing` / `confirmed` with status 200.
**Also:** The public GET route returns the title, time and room of a draft session to anyone who knows its id, and the page offers a sign-up button if writes are open.
**Reach:** Nothing sets these statuses yet. Phase 8 plans to free the seats of a cancelled session, but the view would still not say it was cancelled.

**Fix:** Add `status` to `sessionViewSchema` and to the query, return 404 for drafts, and show "This session was cancelled" ahead of the registration status. In `signup`, return the session status in the same batch and refuse when it is cancelled.

### WR-05: Someone who signs up just before a session opens can get the wrong reason

**Severity:** WARNING
**File:** `apps/api/src/registration/engine.ts:68-75`
**Evidence:** Confirmed by changing the status between the two reads

**Issue:** The reason for a refusal is read after the batch, so the session can change in between. Anything left over is reported as a time conflict.
**Sequence:** The session is a draft when the insert runs and is published before the status read. A person with no other sessions gets `SCHEDULE_CONFLICT`, and the page says "You already have a session at that time". The most likely moment is when signups open and many people are pressing the button.

**Fix:** Put `SELECT_SESSION_STATUS` in the same batch as a third statement, so all three see the same data.

```ts
const [inserted, active, found] = await db.batch<RegRow>([
  db.prepare(INSERT_REGISTRATION).bind(crypto.randomUUID(), sessionId, userId, Date.now()),
  db.prepare(SELECT_ACTIVE_REGISTRATION).bind(sessionId, userId),
  db.prepare(SELECT_SESSION_STATUS).bind(sessionId),
]);
```

### WR-06: After a lost reply, the page says the opposite of what was saved

**Severity:** WARNING
**File:** `apps/mobile/src/components/demo-session.tsx:65-68`, `81-84`, `111-118`
**Evidence:** Confirmed by reading

**Issue:** A lost connection is reported as a failed action, and the page does not read the real state again.
**Signup:** The server saves the seat, but the reply is lost. The page says "Sign-up did not work" and still shows the sign-up button. The person may leave while holding a seat.
**Cancel:** The server cancels and gives the seat away, but the reply is lost. The page says "Cancelling did not work" and still shows "You are signed up." The person may turn up without a seat.
**Also:** If the signup works but the reload after it fails, the page shows only "Could not load this session." The requests have no time limit, so a stuck one leaves the button on "Signing up...".
**Reach:** Writes are off on the public site, so this affects only local use today. Phase 6 will probably copy this pattern.

**Fix:** Separate "the server refused" from "no answer". After no answer or a 5xx, reload the page state and show that. If the reload fails too, say "We could not check whether your sign-up was saved" and offer a retry. Add `AbortSignal.timeout(...)` to each request.

### WR-07: Common attendee exports and key files pass both the hook and CI

**Severity:** WARNING
**File:** `.githooks/pre-commit:21-26`, `.gitleaks.toml:8,15`, `.gitignore:23-33`
**Evidence:** Confirmed

**Issue:** The file name lists are short. Each of these was committed with a made-up name and email inside, was not ignored by git, and passed both checks:

- Attendee data: `attendees.json`, `attendees.txt`, `people.numbers`, `people.ods`, `people.xlsm`, `people.csv.gz`, `dump.sql.gz`, `people.zip`, `people.csv.bak`, `data.sqlite-wal`
- Secrets by name: `prod.env`, `.envrc`, `id_rsa`, `app.jks`
- A data dump named like a migration: `apps/api/migrations/0002_people.sql`

For the second group, gitleaks may still catch a recognizable key inside the file. Attendee names and emails have no such backup.

**Fix:** Add `numbers`, `ods`, `xlsm`, `xlsb`, `zip`, `gz`, `bak`, `*-wal`, `*-shm`, `*.env`, `.envrc`, `id_rsa*`, `id_ed25519*`, `jks` and `keystore` to all three lists. For JSON, text and migrations, add a gitleaks content rule for email addresses that allows `example.com` and the few legitimate addresses. Tune it against the current repo first.

### WR-08: A comment in the code switches off the secret scan for that line

**Severity:** WARNING
**File:** `.githooks/pre-commit:50`, `.github/workflows/ci.yml:34`
**Evidence:** Confirmed

**Issue:** gitleaks skips any line that contains `gitleaks:allow`.
**Input:** A line with a GitHub-style token followed by `// gitleaks:allow` passes both the hook and CI. The same line without the comment is blocked by both. A person or coding assistant could add the comment to get past a blocked commit.

**Fix:** Add `--ignore-gitleaks-allow` to both commands, and a case to the guard test. Real exceptions can go in `.gitleaks.toml`, where they are visible in review. This repo passes with the flag on.

### WR-09: The database accepts any text as a session status

**Severity:** WARNING
**File:** `apps/api/migrations/0000_init.sql:29`, `apps/api/src/db/schema.ts:18`
**Evidence:** Accepting the value confirmed; the effects confirmed by reading

**Issue:** `registrations.status` has a CHECK and `sessions.status` does not. The rules compare against exact words: signup needs `published`, while the room and conflict rules ignore only `cancelled`.
**Input:** `UPDATE sessions SET status = 'canceled'` (one L) is accepted. Signups close, so it looks cancelled, but the session keeps its room and still blocks its attendees from signing up for other sessions at that time.
**Also:** The default is `published`, so an insert that leaves out the status opens signups at once. `createSession` does this, which does not fit the draft step planned for Phase 4.

**Fix:** Add `CHECK(status IN ('draft','published','cancelled'))`, change the default to `draft`, and set the status explicitly in `createSession`. SQLite must rebuild the table for this, which drops its triggers, so re-create them in the same migration. It is easiest now, while there is no real data.

## Info

### IN-01: setCapacity does not check its input

**File:** `apps/api/src/registration/engine.ts:153-173`
**Evidence:** Confirmed
**Issue:** A capacity of -1 returns `BELOW_CONFIRMED`, which is the wrong reason. A capacity of 2.5 or NaN throws a raw database error. In these cases nothing is saved. A capacity of 0 is accepted, although creating a session requires at least 1.
**Fix:** Move the capacity rule in `packages/shared` to its own schema and use it for both. Consider `CHECK(typeof(capacity) = 'integer')` as well: a 1.5 written directly to the table is accepted, and then the second signup throws.

### IN-02: A delayed cancel can remove a newer signup

**File:** `apps/api/src/registration/engine.ts:81-84`
**Evidence:** Engine behavior confirmed; whether it happens in practice is suspected
**Issue:** Cancel identifies the person and session, not the registration. In the order sign up, cancel, sign up again, then a late copy of the first cancel, the new registration is cancelled.
**Fix:** Accept an optional `registrationId` in `cancel` and match on it. The page would need that id in the session view.

### IN-03: A waitlisted person with a time conflict is not told they will be skipped

**File:** `apps/api/src/routes/demo.ts:45-53`, `apps/mobile/src/components/demo-session.tsx:151`
**Evidence:** API confirmed; page text confirmed by reading
**Issue:** Someone with a seat elsewhere at the same time can join the waitlist and sees "You are number 1 on the waitlist", but will be skipped while the conflict lasts. The skipping is intended; the missing explanation is the problem.
**Fix:** Return a `hasConflict` value with the position and explain it on the page, in Phase 7.

### IN-04: The page never refreshes by itself

**File:** `apps/mobile/src/components/demo-session.tsx:96-104`
**Evidence:** Confirmed by reading
**Issue:** State is loaded once. Someone who is promoted while the page is open keeps seeing their old waitlist number.
**Fix:** Refetch on focus and on a timer. The stack notes already plan this with react-query.

### IN-05: Some mobile packages are not imported

**File:** `apps/mobile/package.json:7-20`
**Evidence:** Suspected
**Issue:** `@expo/ui`, `expo-device`, `expo-glass-effect`, `expo-image`, `expo-symbols` and `expo-web-browser` come from the template and are not imported in `apps/mobile/src`. Some may be needed by other packages.
**Fix:** Check each with `npm explain`, and remove those that nothing needs.

## Checked, No Finding

- **Seat engine:** seat limits, waitlist order, repeated signups and cancels, and undoing a refused capacity change. These rest on reading the SQL and the existing tests; the race tests were not repeated.
- **Room rules:** insert, move, retime and restore all recheck the room.
- **Public writes:** all three demo POST routes check the gate before reading the body, and `DEMO_WRITES` is not in the deployed config. The deployed site itself was not contacted.
- **Input, CORS and errors:** ids are limited to safe characters, SQL values are bound, CORS is off unless a local-only setting is present, and unexpected errors return a fixed message.
- **CI permissions:** read-only contents, no secrets used, actions pinned to commits, gitleaks checked by checksum.

---

_Reviewed: 2026-12-29T19:22:49Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
