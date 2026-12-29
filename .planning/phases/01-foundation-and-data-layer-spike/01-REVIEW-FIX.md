---
phase: 01-foundation-and-data-layer-spike
review: 01-REVIEW.md
fixed_at: 2026-12-29
findings: 15
fixed: 11
deferred: 4
not_fixed: 0
status: fixed_with_deferrals
---

# Phase 1: Code Review Fixes

Every behavior fix started with a test that failed on the old code.

## Findings

| Finding | Result | Where |
|---|---|---|
| CR-01 CI passes real spreadsheets, databases and key files | Fixed | `da7806e` |
| WR-01 Deleting a registration loses the seat | Fixed | `4be114a` |
| WR-02 Moving or restoring a session can give two seats at once | Deferred: needs a decision by the user | Planning note in ROADMAP.md, Phase 4 |
| WR-03 Publishing does not fill free seats | Fixed | `a07ab74` |
| WR-04 Cancelled session says "You are signed up" | Fixed | `7477933` |
| WR-05 Wrong reason just before a session opens | Fixed | `a07ab74` |
| WR-06 After a lost reply the page says the opposite | Fixed | `7477933` |
| WR-07 Common exports and key files pass both checks | Fixed | `da7806e` |
| WR-08 A comment switches the scan off | Fixed | `da7806e` |
| WR-09 Any text is accepted as a session status | Fixed | `4be114a` |
| IN-01 setCapacity does not check its input | Fixed | `a07ab74`, with a database check in `4be114a` |
| IN-02 A late cancel can remove a newer signup | Deferred | Planning note in ROADMAP.md, Phase 7 |
| IN-03 No notice that a waitlisted person will be skipped | Deferred | Planning note in ROADMAP.md, Phase 7 |
| IN-04 The page never refreshes by itself | Deferred | Planning note in ROADMAP.md, Phase 6 |
| IN-05 Unused mobile packages | Fixed: three removed, three kept | `242cb91` |

## What changed

**Secret guard.** `scripts/check-names.sh` holds the one list of forbidden names. The commit hook and CI both use it. CI runs `scripts/scan-history.sh`, and the guard test runs that same command on binary, empty, renamed, deleted and merged files, on other branches, and on names with spaces and line breaks. `.gitignore` still needs its own copy of the names; the test checks that it covers every one. The first CI run (52598561258) failed on that test: capital letters matter on Linux, so names like `PEOPLE.CSV` were blocked but not ignored there. `.gitignore` now lists them, and the test is case-sensitive on every computer.

The file name rules in `.gitleaks.toml` were removed, because they missed binary files and were a second list to maintain.

**Email rule: kept.** gitleaks now blocks email addresses in `.json`, `.jsonl`, `.ndjson`, `.txt` and `.sql` files. It gave no false alarm on the full history. The only exemptions are the example.com, example.org and example.net domains, and image names like `icon@2x.png`. No real address is in the config.

**Migration 0002.** It adds the status check, the `draft` default, a whole-number check on capacity, and two triggers: `reg_count_delete` gives a seat back, and `reg_session_fixed` refuses to move a registration to another session. That last rule was a choice: such a move would skip the seat count, the waitlist and the time conflict rule.

The way Drizzle normally rebuilds a table was tried first, on a database with registrations. It failed at the end and left the data as it was. The migration therefore copies the rows out, creates `sessions` again under its own name, and copies them back. `apps/api/test/migration.test.ts` keeps testing this on existing rows.

**Publishing.** `publishSession` refuses a cancelled session, because bringing one back is the open question in WR-02.

## Remote database and deployment

| `academy-dev` | Sessions | Registrations | Outbox |
|---|---|---|---|
| Before 0002 | 2 | 18 | 0 |
| After 0002 | 2 | 18 | 0 |
| After the probe | 2 | 18 | 0 |

Every session and registration row was identical before and after the migration. A Time Travel bookmark from before it is in the ignored `apps/api/.env`. The probe passed all 15 checks. `academy-app-dev` was redeployed and the deployed smoke test passes, with signup closed.

## Limits

- The deployed spike runs cover the engine from before these fixes. This is stated in the PROJECT.md decision row. The local burst, promotion, mixed-race and room tests pass on the new code; the deployed load test is in Phase 10.
- `publishSession` and `setCapacity` have no route yet, so they are tested only through the engine.
- The guard looks at file names and at text. It does not catch names without email addresses in a `.json` or `.txt` file, or attendee data inside a picture or a PDF.
- Someone could still weaken the guard by editing its own files. Those changes are visible in review.
- An email address in a `package.json` author field would be blocked too. That has not come up.
