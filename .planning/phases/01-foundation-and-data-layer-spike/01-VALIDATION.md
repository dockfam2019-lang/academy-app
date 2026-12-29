---
phase: 1
slug: foundation-and-data-layer-spike
status: draft
nyquist_compliant: false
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
- **Before `/gsd:verify-work`:** Full suite green, three clean deployed spike runs, decision row in PROJECT.md
- **Max feedback latency:** 30 seconds for the quick run

---

## Per-Task Verification Map

Task IDs are assigned by the planner. Every row must map to at least one task.

| Task ID | Plan | Wave | Requirement | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------------|-----------|-------------------|-------------|--------|
| TBD | TBD | TBD | PLAT-01 | Unknown `/api/*` returns a JSON 404, no internals leaked | smoke | `npm run test:smoke` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | PLAT-02 | Force-added `.env`, `.dev.vars`, `.p8`, `.csv`, `.sql` rejected; migrations and `.example` files accepted | integration | `bash scripts/test-secret-guard.sh` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | PLAT-02 | Push protection reports `enabled` | check | `gh api repos/{owner}/{repo} --jq .security_and_analysis.secret_scanning_push_protection.status` | n/a | ⬜ pending |
| TBD | TBD | TBD | PLAT-02 | Seed uses only `example.com` addresses | unit | `npx vitest run test/seed.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | PLAT-03 | 200 parallel signups: 30 confirmed, 170 waitlisted; naive control overbooks | integration | `npx vitest run test/signup.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | PLAT-03 | 10 parallel cancels: 10 FIFO promotions, conflict skipped, retries safe | integration | `npx vitest run test/promotion.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | PLAT-03 | Mixed-race invariants hold | integration | `npx vitest run test/invariants.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | PLAT-03 | Room overlap rejected, back-to-back allowed, failing batch rolls back | integration | `npx vitest run test/room.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | PLAT-03 | Triggers, CHECK and partial index exist after all migrations | unit | `npx vitest run test/schema-guard.test.ts` | ❌ W0 | ⬜ pending |
| TBD | TBD | TBD | PLAT-03 | Same scenarios pass on deployed D1; spike routes return 404 without the token | e2e | `node scripts/spike.mjs <url>` | ❌ W0 | ⬜ pending |

*Vitest commands run from `apps/api`. Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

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
