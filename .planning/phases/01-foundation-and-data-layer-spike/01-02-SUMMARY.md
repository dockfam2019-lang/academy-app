---
phase: 01-foundation-and-data-layer-spike
plan: 02
subsystem: infra
tags: [gitleaks, git-hooks, github-actions, secret-scanning, push-protection, vitest]

requires:
  - phase: 01-01
    provides: npm workspaces monorepo, .gitignore rules, fake-data.ts seed generators, npm run check
provides:
  - Pre-commit hook that blocks secret and data files by name and secrets by content
  - gitleaks config shared by the hook and CI
  - npm run test:secrets, which proves the guard in a temporary repo
  - CI workflow (not yet run on GitHub) with a full-history secret scan and npm run check
  - GitHub secret scanning and push protection, both enabled
  - Test that seed emails are only at example.com
affects: [01-06, 01-08, all later phases]

tech-stack:
  added: [gitleaks 8.30.1 (Homebrew locally, pinned release in CI)]
  patterns:
    - Hooks live in .githooks and are switched on by the npm prepare script
    - GitHub actions are pinned to full commit SHAs; downloaded tools are checked against a SHA-256

key-files:
  created:
    - .githooks/pre-commit
    - .gitleaks.toml
    - scripts/test-secret-guard.sh
    - .github/workflows/ci.yml
    - apps/api/test/seed.test.ts
  modified:
    - package.json

key-decisions:
  - "Forbidden file names are listed in both .githooks/pre-commit and .gitleaks.toml; change them together"
  - "npm run check needs gitleaks installed, and fails with the install command if it is missing"
  - "PLAT-02 stays pending until plan 01-08 shows CI passing on GitHub"

patterns-established:
  - "Fake secrets for tests are assembled at run time in a temporary repo, never written in this one"

requirements-completed: []

duration: 4min
completed: 2026-12-29
---

# Phase 1 Plan 02: Secret Guard Summary

**A gitleaks-backed commit hook that refuses secrets and data dumps even with `git add -f`, plus GitHub push protection, a ready CI scan and a test that the seed data is fake**

## Performance

- **Duration:** about 4 min
- **Completed:** 2026-12-29
- **Tasks:** 2 of 2

## Accomplishments

- The hook checks file names first, then runs gitleaks on the staged changes. Each layer was also proven without the other.
- Secret scanning and push protection were both `disabled` before and read back as `enabled` afterwards.
- CI is written with read-only permissions and no secrets. It has not run yet, because nothing was pushed.

## Task Commits

1. **Task 1: Commit guard** - `4f46981` (feat)
2. **Task 2: Seed test, CI and push protection** - `a4aace5` (feat)

## Verification

- `npm run test:secrets`: 46 of 46 checks passed under bash 3.2. Before the hook and config existed, 30 checks failed.
- Turning off the hook's name check in a scratch copy made 11 checks fail, so the test does notice a broken hook.
- `gitleaks git --redact` over the full local history: no leaks found.
- seed.test.ts: 3 of 3 passed. With the email domain temporarily changed it failed; the change was reverted.
- `npm run check` exits 0 (22 tests, web build, smoke test).
- A fresh clone passed `npm ci` and `npm run check` on macOS with Node 24, and `npm ci` switched the hook on.
- The Linux gitleaks archive was downloaded and its SHA-256 matches the one in ci.yml and in the official checksums file.
- `git log origin/main..main` still lists the local commits.

Not tested: the workflow on GitHub's Ubuntu runner (plan 08), and an actual push being refused by push protection.

## Deviations from Plan

### Small additions

**1. [Rule 2 - Missing critical] Extra guard cases**
- **Found during:** Task 1
- **Issue:** The hook's name check runs first, so it hid whether the gitleaks file rules, which CI relies on alone, worked
- **Fix:** Added cases for gitleaks alone, for a missing gitleaks, and for the token staying hidden in the hook's output
- **Committed in:** 4f46981

**2. [Rule 2 - Missing critical] `--verbose` on the hook's gitleaks command**
- **Found during:** Task 1
- **Issue:** Without it gitleaks prints only a count, not which file or line to fix
- **Fix:** Added the flag; `--redact` still hides the secret, and a test checks that
- **Committed in:** 4f46981

**Total deviations:** 2 small additions. No npm packages added.

## Known Limits

- `git commit --no-verify` skips the hook. CI then catches it only after the push.
- Push protection recognises known key formats. It does not block CSV or .env files as such.
- .gitleaks.toml follows RESEARCH.md exactly, so `*.key` files and upper-case secret names such as `.ENV` are blocked by the hook, but not by the file rules in CI.

## Issues Encountered

The first version of the missing-gitleaks case skipped itself silently. It was fixed before the commit and now runs, or prints that it was skipped.

## User Setup Required

None on this computer. Anyone else working on the repo needs `brew install gitleaks` (plan 08 puts this in the README).

## Next Phase Readiness

Ready for plan 03.

## Self-Check: PASSED
