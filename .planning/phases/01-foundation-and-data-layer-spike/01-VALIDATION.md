---
phase: 1
slug: foundation-and-data-layer-spike
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-29
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: 01-RESEARCH.md, "Validation Architecture".

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 5.1.x + @cloudflare/vitest-plugin 1.13.x (local D1 in workerd) |
| **Config file** | `apps/api/vitest.config.ts` (none yet, Wave 0 creates it) |
| **Quick run command** | `npm test -w @academy/api` |
| **Full suite command** | `npm run check` (typecheck, tests, web export, asset smoke test, secret-guard test) |
| **Estimated runtime** | Quick: a few seconds (lab equivalent took about 1 s). Full: not measured yet |

---

## Sampling Rate

- **After every task commit:** Run `npm test -w @academy/api` (once it exists)
- **After every plan wave:** Run `npm run check`
- **Before `/gsd:verify-work`:** Full suite green, `Verdict: PASS` confirmed by `check-runs.mjs --require-pass`, decision row in PROJECT.md
- **Max feedback latency:** 30 seconds for the quick run

---

## Per-Task Verification Map

Task ID format: phase-plan-task. T1 is the first task in that plan. Checkpoints are 01-01-T1 and 01-08-T2.

| Task ID | Plan | Wave | Requirement | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------------|-----------|-------------------|-------------|--------|
| 01-01-T2, 01-01-T4 | 01 | 1 | PLAT-01 | Unknown `/api/*` returns a JSON 404, no internals leaked | smoke | `npm run test:smoke` | ❌ W0 | ⬜ pending |
| 01-02-T1 | 02 | 2 | PLAT-02 | Force-added `.env`, `.dev.vars`, `.p8`, `.csv`, `.sql` rejected; migrations and `.example` files accepted | integration | `bash scripts/test-secret-guard.sh` | ❌ W0 | ⬜ pending |
| 01-02-T2 | 02 | 2 | PLAT-02 | Secret scanning and push protection both report `enabled` (user approved 2026-12-29) | check | `gh api repos/{owner}/{repo} --jq .security_and_analysis` | n/a | ⬜ pending |
| 01-02-T2 | 02 | 2 | PLAT-02 | Seed uses only `example.com` addresses | unit | `npx vitest run test/seed.test.ts` | ❌ W0 | ⬜ pending |
| 01-04-T1 | 04 | 4 | PLAT-03 | 200 parallel signups: 30 confirmed, 170 waitlisted; naive control overbooks | integration | `npx vitest run test/signup.test.ts` | ❌ W0 | ⬜ pending |
| 01-05-T1 | 05 | 5 | PLAT-03 | 10 parallel cancels: 10 FIFO promotions, conflict skipped, retries safe | integration | `npx vitest run test/promotion.test.ts` | ❌ W0 | ⬜ pending |
| 01-05-T2 | 05 | 5 | PLAT-03 | Mixed-race invariants hold | integration | `npx vitest run test/invariants.test.ts` | ❌ W0 | ⬜ pending |
| 01-04-T2 | 04 | 4 | PLAT-03 | Room overlap rejected, back-to-back allowed, failing batch rolls back | integration | `npx vitest run test/room.test.ts` | ❌ W0 | ⬜ pending |
| 01-01-T3 | 01 | 1 | PLAT-03 | Triggers, CHECK and partial index exist after all migrations | unit | `npx vitest run test/schema-guard.test.ts` | ❌ W0 | ⬜ pending |
| 01-06-T1, 01-06-T2 | 06 | 6 | PLAT-03 | Same scenarios run on deployed D1; the verdict follows from the run files; spike routes closed at the end | e2e | `node scripts/check-runs.mjs` and `node --env-file=.dev.vars scripts/spike.mjs --deployed --expect-closed` | ❌ W0 | ⬜ pending |
| 01-01-T1 | 01 | 1 | PLAT-01 | Cloudflare login done; vitest and CLAUDE.md edits answered by the user | checkpoint | `npx wrangler@4.177.0 whoami` | n/a | ⬜ pending |
| 01-03-T1 | 03 | 3 | PLAT-03 | Triggers and CHECK enforced on deployed D1; only new resources created | integration | `node scripts/probe-remote.mjs` | ❌ W0 | ⬜ pending |
| 01-03-T2 | 03 | 3 | PLAT-01 | Deployed page loads; writes return 404 without a token | smoke | `node scripts/smoke.mjs --deployed` (repo root) | ❌ W0 | ⬜ pending |
| 01-06-T1 | 06 | 6 | PLAT-03 | Spike routes closed without the token, even with demo writes on | integration | `npx vitest run test/spike-gate.test.ts` | ❌ W0 | ⬜ pending |
| 01-06-T1 | 06 | 6 | PLAT-03 | Verdict rules: an unexplained FAIL cannot be outvoted | unit | `node --test scripts/check-runs.test.mjs` | ❌ W0 | ⬜ pending |
| 01-07-T1 | 07 | 7 | PLAT-03 | Decision row cites deployed evidence | check | `grep -n "01-SPIKE-RESULTS.md" .planning/PROJECT.md` (repo root) | n/a | ⬜ pending |
| 01-07-T2 | 07 | 7 | PLAT-03 | Spike routes and secret removed | check | `npm run check` (repo root) and `npx wrangler secret list --name academy-app-dev` | n/a | ⬜ pending |
| 01-08-T1 | 08 | 8 | PLAT-01 | Fresh clone passes using the README | e2e | clone to a temp folder, `npm ci && npm run check` | n/a | ⬜ pending |
| 01-08-T2 | 08 | 8 | PLAT-01 | User confirms the page and the decision | checkpoint | `curl -sf http://localhost:8787/api/health` | n/a | ⬜ pending |
| 01-08-T3 | 08 | 8 | PLAT-02 | Approved: CI passes for the pushed commit. Declined: origin/main unchanged | check | branches on the `Push:` line, see plan 01-08 Task 3 | n/a | ⬜ pending |

*Vitest and `node scripts/` commands run from `apps/api` unless marked repo root. Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

There is no separate Wave 0. Plan 01-01 installs the test tools, config and setup; each later test file is written first inside the task that needs it.

- [ ] Vitest and `@cloudflare/vitest-plugin` install
- [ ] `apps/api/vitest.config.ts`, `apps/api/test/setup.ts`, invariant-check helper
- [ ] Test files listed in the map above
- [ ] `scripts/test-secret-guard.sh`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| A fresh clone runs by following the README | PLAT-01 | Checks that the written steps are complete | Clone to a temp folder, follow the README exactly, open the page and sign up for the fake session |
| Database decision reads clearly and matches the evidence | PLAT-03 | Needs human judgment | Compare the PROJECT.md decision row with the deployed run summaries in the phase folder |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
