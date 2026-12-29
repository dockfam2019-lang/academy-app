# Phase 1: Foundation and Data-Layer Spike - Research

**Researched:** 2026-12-29
**Domain:** Cloudflare D1 concurrency, Expo + Worker monorepo, public-repo secret hygiene
**Confidence:** HIGH for local behavior and documented D1 semantics. MEDIUM for deployed D1 under burst: nothing was deployed, and that is what the spike must measure.

**Provenance tags**
- `[CITED: url]`: official docs.
- `[LAB]`: run during this research on this Mac in a throwaway directory. This was **local SQLite inside workerd/miniflare (wrangler 4.177.0, @cloudflare/vitest-plugin 1.13.2, vitest 5.1.2), not deployed D1**.
- `[VERIFIED: ...]`: checked with a tool.
- `[ASSUMED]`: a judgment or unverified claim.

## User Constraints

No CONTEXT.md exists. The user chose to plan from research and requirements. Constraints already fixed upstream:

- Stack: Expo + Expo Router (web first, iOS last), one Cloudflare Worker with Hono, Drizzle. Better Auth email OTP arrives in Phase 2.
- Database is decided in this phase. Fallback order: (1) D1, (2) per-event Durable Object on D1, (3) Postgres via Hyperdrive.
- All seat changes go through one registration engine. Side effects go through an outbox.
- Public repo: no secrets, no attendee data, fake seed data only.
- Cloudflare and Apple accounts should be the academy's.
- Beginner builder: prefer fewer tools and readable SQL.

## Project Constraints (from CLAUDE.md)

- Monorepo is `apps/mobile`, `apps/api`, `packages/shared`. No Turborepo or Nx.
- Pin Expo SDK 58, Hono 4.13.x, drizzle-orm 0.45.x, drizzle-kit 0.31.x, wrangler 4.177.x. No SDK 59 beta, Hono 5 or Drizzle 1.0 RC.
- Do not hand-upgrade TypeScript to 7.x. Use what the Expo template installs.
- Inside the Expo app use `npx expo install` for anything with native code.
- Web is an Expo static export served by the Worker (`not_found_handling: single-page-application`, `run_worker_first: ["/api/*"]`). No Pages.
- No KV for seat counts, no check-then-insert, no interactive transactions on D1.
- Secrets via `wrangler secret put` and `.dev.vars` (ignored). Never in git.
- File changes go through GSD commands.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| PLAT-01 | Run web app, API and shared code from one monorepo with a documented dev setup | Verified scaffold recipe, Pitfalls 5-7, two dev modes |
| PLAT-02 | Repo blocks secrets and attendee data; seed data is fake only | Tested gitleaks rules, hook design, exact `gh api` command. Push protection is currently **disabled** on the repo |
| PLAT-03 | Data layer chosen by a spike: exactly-N signup under 200 parallel, FIFO promotion with conflict-skip, room-overlap rejection; decision in PROJECT.md | Candidate SQL passing locally, test design with negative control, fallback triggers |
</phase_requirements>

## Summary

**D1 looks viable, and the candidate SQL already passes locally.** D1 documents that a batch runs in order in one SQLite transaction and that nothing takes effect if any statement fails. Each database is single-threaded and processes one query at a time. Cloudflare's own docs show an `AFTER INSERT` trigger maintaining a counter, which is the pattern used here. In the lab, 200 parallel signups on a 30-seat session gave 30 confirmed and 170 waitlisted, and 10 parallel cancels gave 10 FIFO promotions that skipped a conflicted waitlister. Overlapping room inserts were rejected. Only a deployed run can settle remote trigger parsing, network-level failures, overload and latency.

**Two upstream details need correcting.** STACK.md pairs Vitest 5 with `@cloudflare/vitest-pool-workers` 0.23, but that package only accepts Vitest 4. Current Cloudflare docs use `@cloudflare/vitest-plugin`, which supports Vitest 4.1+ and 5. Also, the Expo SDK 58 default template sets `web.output` to `server`, which does not produce the static SPA this design needs. It must be changed to `single`.

**The main traps are operational.** D1's remote SQL endpoint can mis-parse trigger bodies that work locally. Drizzle table rebuilds silently drop triggers. GitHub push protection does not block CSVs or `.env` files as such, so the local hook and CI must do that.

**Primary recommendation:** Build the thinnest slice on D1 with the SQL below. Prove it locally on every commit, then once against a deployed Worker with a naive negative control. Record the decision in PROJECT.md only from the deployed evidence.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Seat allocation, waitlist, promotion | Database (SQL batch + triggers) | API (engine module) | Must hold under concurrency; the API only calls it |
| Room-overlap rejection | Database (trigger) | API (maps error to 409) | Catches races between organizers |
| Input validation | API (zod from shared) | Client (same schema, for UX) | Client checks are not trusted |
| Serving the web build, SPA fallback | CDN / static (Worker assets) | — | Asset requests skip Worker code |
| Rendering, button, refetch | Browser | — | No business rules here |
| Secret and dump blocking | Git hook + CI | GitHub push protection | Each layer catches different things |

## Standard Stack

### Core

| Library | Version | Purpose | Why |
|---------|---------|---------|-----|
| expo (default template) | ~58.1.5 | Web app now, iOS later | Locked |
| hono | ^4.13.28 | API | Locked; v5 excluded |
| @hono/zod-validator | ^0.9.3 | Route validation | Peers accept hono >=4.11.2 and zod 3.25+/4 |
| zod | ^4.6.7 | Shared schemas | Locked |
| drizzle-orm / drizzle-kit | ^0.45.4 / ^0.31.11 | Schema, simple queries, migration generation | Locked |
| wrangler | 4.177.0 | Dev, migrations, deploy | Locked; needs Node >=22.19 |

### Supporting

| Library | Version | Purpose |
|---------|---------|---------|
| vitest | ^5.1.2 | Test runner |
| @cloudflare/vitest-plugin | ^1.13.2 | Runs tests in workerd with a real local D1 binding |
| typescript | ~6.0.3 | Version the Expo 58 template installs. Use the same in api and shared |

Versions `[VERIFIED: npm registry, 2026-12-29]`. gitleaks 8.30.1 is a binary, not an npm package.

### Alternatives Considered

| Instead of | Could Use | Decision |
|------------|-----------|----------|
| @cloudflare/vitest-pool-workers 0.23.0 | — | **Do not use.** Peer range is `vitest ^4.1.0`; the current docs use the plugin |
| wrangler | `cf` 1.x | Cloudflare's changelog (2026-12-08) calls `cf` "the recommended default CLI" [CITED: developers.cloudflare.com/changelog/product/workers/]. **Stay on the pinned wrangler for this phase.** The September beta post promised 18 months of Wrangler maintenance after the beta [CITED: blog.cloudflare.com/cloudflare-cf-cli-launch/]. Many docs pages now show `cf` commands first |
| lefthook / husky | — | Use a committed `.githooks/` folder plus `core.hooksPath`. No dependency, and lefthook has a postinstall script |
| gitleaks | betterleaks 2.x | gitleaks is security-patches-only and its author is moving to betterleaks [CITED: github.com/gitleaks/gitleaks]. gitleaks is stable and its rules are tested below; revisit later |

**Installation** (planner: run from repo root after the scaffold in Pattern 1)

```bash
npm install -w @academy/shared zod@^4.6.7
npm install -w @academy/api hono@^4.13.28 @hono/zod-validator@^0.9.3 drizzle-orm@^0.45.4 zod@^4.6.7
npm install -w @academy/api -D wrangler@4.177.0 drizzle-kit@^0.31.11 vitest@^5.1.2 @cloudflare/vitest-plugin@^1.13.2 typescript@~6.0.3
```

Worker types: run `wrangler types` to generate them from the config.

Not needed in Phase 1: Better Auth, NativeWind, TanStack Query, push, camera, email. Install each in the phase that uses it.

## Package Legitimacy Audit

slopcheck 0.6.1 was run with `scan --pkg npm`. Do not use `slopcheck install` for auditing: it installs the packages.

| Package | Registry | First published | Downloads/wk | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| expo | npm | 2013 | 21M | expo/expo | [OK] | Approved |
| create-expo-app | npm | 2020 | 120k | expo/create-expo-app-legacy | [OK] | Approved (named in Expo docs) |
| hono | npm | 2021 | 129M | honojs/hono | [OK] | Approved |
| @hono/zod-validator | npm | 2023 | 9M | honojs/middleware | [OK] | Approved |
| zod | npm | 2020 | 459M | colinhacks/zod | [OK] | Approved |
| drizzle-orm, drizzle-kit | npm | 2021 | 59M, 48M | drizzle-team/drizzle-orm | [OK] | Approved |
| wrangler | npm | 2012 | 63M | cloudflare/workers-sdk | [OK] | Approved |
| @cloudflare/vitest-plugin | npm | 2026-08 | 4.5M | cloudflare/workers-sdk | [OK] | Approved (named in Cloudflare docs) |
| typescript | npm | 2012 | 477M | microsoft/TypeScript | [OK] | Approved |
| vitest | npm | 2021 | 210M | vitest-dev/vitest | [SUS] | Flagged only because the name is close to `vite`. Named in Cloudflare docs; looks like a false positive |

**Removed [SLOP]:** none. **Suspicious [SUS]:** `vitest`; protocol asks for a `checkpoint:human-verify` before install, which can be one line pointing at this row. No listed package has a postinstall script.

**Do not install the npm package named `gitleaks`** (1.0.0, repo ycjcl868/gitleaks). It is not the official distribution.

## D1 Semantics

| Question | Finding | Source |
|----------|---------|--------|
| Is `batch()` atomic? | Yes. "D1 runs the statements in order in one SQLite transaction"; if one fails, "none of the changes in the batch take effect". An UPDATE matching zero rows still succeeds and does **not** roll back | [CITED: developers.cloudflare.com/d1/worker-api/d1-database/] |
| `BEGIN`/`COMMIT`? | Rejected through the Worker binding and REST API | [CITED: .../d1/sql-api/sql-statements/] |
| Triggers? | Used in Cloudflare's own idempotency example (`AFTER INSERT` updating a balance). The SQL reference page does not state support explicitly | [CITED: .../d1/best-practices/retry-queries/] |
| `RAISE(ABORT)`? | Works locally and rolls back the whole batch. No official statement found. **Confirm on deployed D1** | [LAB] |
| CHECK, partial unique index, `ON CONFLICT ... WHERE`, `RETURNING` | All enforced locally. The same SQLite engine runs in production per the docs. **Confirm on deployed D1** | [LAB], [CITED: .../d1/best-practices/local-development/] |
| `meta.changes` | **Includes rows changed by triggers.** One signup reported 2. Use `RETURNING` rows, never `changes === 1` | [LAB] |
| Read-after-write | Replicas are used only through the Sessions API; otherwise all queries go to the primary. **Do not enable replication or call `withSession()` for seat data.** If ever needed, start with `withSession("first-primary")` | [CITED: .../d1/best-practices/read-replication/] |
| Throughput | One query at a time per database. At 1 ms average, at most 1,000 queries/s; writes can take several ms. Excess requests queue, then return "overloaded" | [CITED: .../d1/reference/faq/, .../d1/platform/limits/] |
| Retries | Read-only queries are retried automatically up to two more times; **writes are not**. A write can commit even if the app sees an error, so writes must be idempotent | [CITED: .../d1/observability/debug-d1/, .../retry-queries/] |
| Limits that matter | 100 bound parameters per query, 30 s per query, 100 KB per statement. A batch counts as one query against the per-invocation limit | [CITED: .../d1/platform/limits/] |

**Burst estimate** `[ASSUMED]`: 200 signups at 5-10 ms each is 1-2 s of queue. The last caller waits that long, which is acceptable. The deployed run replaces this estimate.

### Local versus deployed

| Aspect | Local (vitest or `wrangler dev`) | Deployed |
|--------|-------|----------|
| SQL engine and batch rollback | Same engine | Authoritative |
| Interleaving of requests | **Real**, see negative control | Real, across isolates |
| Trigger DDL parsing | Permissive | Stricter (Pitfall 1) |
| Queueing, overload, lost connections, latency | Not represented | Only visible here |
| `served_by_primary` | Docs say undefined; the vitest run returned `true`. Do not assert on it locally | Populated |

**Does the local pool give meaningful parallelism?** Yes for logic races. The naive "count, then insert" version overbooked badly under the same harness: 200 confirmed out of 200 in vitest, and 50 confirmed on a 30-seat limit over HTTP to `wrangler dev`. The atomic version gave exactly 30 in both `[LAB]`. It says nothing about capacity or overload.

## Candidate SQL

All of this passed locally `[LAB]`. Names are suggestions.

### Tables

```sql
CREATE TABLE sessions (
  id TEXT PRIMARY KEY NOT NULL,
  event_id TEXT NOT NULL,
  room_id TEXT,
  status TEXT NOT NULL DEFAULT 'published',
  starts_at INTEGER NOT NULL,            -- epoch ms UTC
  ends_at INTEGER NOT NULL,
  capacity INTEGER NOT NULL,
  confirmed_count INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT session_times CHECK (starts_at < ends_at),
  CONSTRAINT not_overbooked CHECK (confirmed_count BETWEEN 0 AND capacity)
);
CREATE INDEX sessions_room ON sessions(room_id, starts_at);

CREATE TABLE registrations (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, -- FIFO order = commit order
  id TEXT NOT NULL UNIQUE,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  user_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('confirmed','waitlisted','cancelled')),
  created_at INTEGER NOT NULL, promoted_at INTEGER, cancelled_at INTEGER,
  last_op_id TEXT
);
CREATE UNIQUE INDEX one_active_reg ON registrations(session_id, user_id) WHERE status <> 'cancelled';
CREATE INDEX reg_user  ON registrations(user_id, status);
CREATE INDEX reg_queue ON registrations(session_id, status, seq);

CREATE TABLE outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL,
  registration_id TEXT NOT NULL, op_id TEXT NOT NULL,
  UNIQUE (kind, registration_id, op_id)
);
```

Order the queue by `seq`, not `created_at`. `Date.now()` is taken in the Worker before the write is queued, so it can disagree with commit order. The lab tables omitted `event_id`; everything else matches.

### Triggers (hand-written migration)

```sql
CREATE TRIGGER room_overlap_insert BEFORE INSERT ON sessions
WHEN NEW.room_id IS NOT NULL AND NEW.status <> 'cancelled'
BEGIN
  SELECT RAISE(ABORT, 'ROOM_OVERLAP') WHERE EXISTS (
    SELECT 1 FROM sessions o
    WHERE o.room_id = NEW.room_id AND o.status <> 'cancelled' AND o.id <> NEW.id
      AND o.starts_at < NEW.ends_at AND NEW.starts_at < o.ends_at);
END;
--> statement-breakpoint
-- room_overlap_update: same body, but
-- BEFORE UPDATE OF room_id, starts_at, ends_at, status ON sessions
CREATE TRIGGER reg_count_insert AFTER INSERT ON registrations
WHEN NEW.status = 'confirmed'
BEGIN
  UPDATE sessions SET confirmed_count = confirmed_count + 1 WHERE id = NEW.session_id;
END;
--> statement-breakpoint
CREATE TRIGGER reg_count_update AFTER UPDATE OF status ON registrations
WHEN OLD.status <> NEW.status
BEGIN
  UPDATE sessions
  SET confirmed_count = confirmed_count + (NEW.status = 'confirmed') - (OLD.status = 'confirmed')
  WHERE id = NEW.session_id;
END;
```

The counter lives in triggers so no code path can forget it, and the CHECK is the backstop. Registrations are never deleted, only cancelled. If a later phase needs hard deletes, add an `AFTER DELETE` trigger.

### Signup

```sql
-- ?1 new id, ?2 session, ?3 user, ?4 now
INSERT INTO registrations (id, session_id, user_id, status, created_at)
SELECT ?1, s.id, ?3,
       CASE WHEN s.confirmed_count < s.capacity THEN 'confirmed' ELSE 'waitlisted' END, ?4
FROM sessions s
WHERE s.id = ?2 AND s.status = 'published'
  AND (s.confirmed_count >= s.capacity OR NOT EXISTS (
    SELECT 1 FROM registrations r JOIN sessions x ON x.id = r.session_id
    WHERE r.user_id = ?3 AND r.status = 'confirmed' AND x.id <> s.id AND x.status <> 'cancelled'
      AND x.starts_at < s.ends_at AND s.starts_at < x.ends_at))
ON CONFLICT (session_id, user_id) WHERE status <> 'cancelled' DO NOTHING
RETURNING id, status;
```

Batch it with `SELECT id, status FROM registrations WHERE session_id=?1 AND user_id=?2 AND status <> 'cancelled'`.

| Insert returned | Select returned | Meaning |
|---|---|---|
| row | row | New registration |
| none | row | Retry or double tap: return the existing one with 200 |
| none | none | Refused: conflict, not published, or unknown session. Run a follow-up read to give the reason |

The unique index makes retries safe without a client idempotency key. One gap: a delayed retry arriving after the user cancelled would sign them up again. Phase 6 can add a key if that matters.

### Cancel and promote (one batch, three statements)

```sql
-- 1. cancel: ?1 session, ?2 user, ?3 now, ?4 op id
UPDATE registrations SET status='cancelled', cancelled_at=?3, last_op_id=?4
WHERE session_id=?1 AND user_id=?2 AND status <> 'cancelled' RETURNING id;

-- 2. fill free seats: ?1 session, ?2 now, ?3 op id
UPDATE registrations SET status='confirmed', promoted_at=?2, last_op_id=?3
WHERE seq IN (
  SELECT w.seq FROM registrations w JOIN sessions s ON s.id = w.session_id
  WHERE w.session_id=?1 AND w.status='waitlisted' AND s.status='published'
    AND NOT EXISTS (
      SELECT 1 FROM registrations r JOIN sessions x ON x.id = r.session_id
      WHERE r.user_id = w.user_id AND r.status='confirmed' AND x.id <> s.id AND x.status <> 'cancelled'
        AND x.starts_at < s.ends_at AND s.starts_at < x.ends_at)
  ORDER BY w.seq
  LIMIT (SELECT max(0, capacity - confirmed_count) FROM sessions WHERE id=?1))
RETURNING id, user_id;

-- 3. outbox: ?1 session, ?2 op id
INSERT INTO outbox (kind, registration_id, op_id)
SELECT 'promoted', id, ?2 FROM registrations
WHERE session_id=?1 AND last_op_id=?2 AND status='confirmed';
```

Statement 2 is reusable. It fills however many seats are free, so it also covers capacity raises (5 extra seats promoted 5 people `[LAB]`), and repeating it is harmless. Keep the `max(0, ...)`: in SQLite a negative LIMIT means no limit.

**Finding for Phase 7: stranded seats.** Y is waitlisted for A and confirmed in overlapping B. A seat in A frees and Y is skipped. Y then cancels B. A now has a free seat, an eligible waitlister, and nothing that triggers promotion. Reproduced `[LAB]`. The fix is to also run "fill" for the cancelling user's other waitlisted sessions. Out of scope for the Phase 1 criteria, but note it in the decision record.

### How to assess each candidate

| Candidate | Passes when | Evidence so far |
|---|---|---|
| Signup | 200 parallel: 30 confirmed, 170 waitlisted, no duplicates, counter equals actual count | Local pass |
| Retry | 20 parallel repeats return one id | Local pass |
| Cancel + promote | 10 parallel cancels: 10 promotions, exactly the first 10 eligible by `seq`, 10 outbox rows | Local pass |
| Mixed race | Signups, cancels, overlapping signups and a capacity raise together: counter = count, count <= capacity, nobody confirmed in two overlapping sessions | Local pass |
| Room overlap | Overlap rejected, back-to-back allowed, 20 parallel same-slot inserts leave 1, a failing batch rolls back its earlier statements | Local pass |

Query plans use the indexes with no full scans (checked with the sqlite3 CLI).

### What triggers a fallback

| Observation on deployed D1 | Action |
|---|---|
| Any wrong count, duplicate, FIFO or conflict violation that is not a test bug | Stop. Go to fallback 1 |
| Trigger or RAISE cannot be made to work remotely after the Pitfall 1 checks | Counter: update it in the batch. Room rule: use a conditional `INSERT ... WHERE NOT EXISTS`. If that also fails, fallback 1 |
| Overload errors or lost writes at 200 parallel that remain after idempotent retry with backoff | Fallback 1 |
| p95 above about 3 s at 200 parallel `[ASSUMED threshold]` | Check indexes and D1 location first, then fallback 1 |
| The user or a reviewer cannot follow the SQL with comments | Fallback 1 |
| Fallback 1 also fails, or cross-session rules get too complex | Fallback 2: Postgres via Hyperdrive |

**Fallback 1, per-event Durable Object:** route every seat change with `env.REG.getByName(eventId)`. Per event, not per session, because conflict checks span sessions. **A Durable Object does not stay exclusive while awaiting D1**, since other requests can interleave at external I/O `[ASSUMED]`. It therefore needs an explicit promise queue around each operation, and should keep the final write as one `batch()`. Do not assume moving the naive code into an object fixes it. Soft limit is 1,000 requests/s per object, and SQLite-backed objects work on the Free plan [CITED: .../durable-objects/platform/limits/].

**Fallback 2, Postgres:** use the `FOR NO KEY UPDATE` function and exclusion constraint in ARCHITECTURE.md as written. Hyperdrive is on the Free plan at 100,000 queries/day [CITED: .../hyperdrive/platform/pricing/]. It adds a second vendor and an account.

## Architecture Patterns

### System diagram

```
Browser ──GET /, /sessions/x──> Worker static assets ──> index.html + JS (no Worker code)
   │
   └──fetch /api/*──> Hono ──zod (shared)──> registration engine ──db.batch()──> D1
                        │                                                 │
                        │                        triggers: room overlap, seat counter
                        │                        CHECK: count <= capacity
                        └── 400 invalid | 409 conflict | 404 JSON | 200 result

Spike runner (Node script) ──200 parallel──> same /api routes (token-gated) ──> asserts + report
```

### Recommended structure

```
apps/mobile/                 Expo app (src/app/ holds routes in the SDK 58 template)
apps/api/src/index.ts        Hono app, exports AppType
apps/api/src/registration/   engine.ts: the only code that writes registrations
apps/api/src/db/schema.ts    Drizzle schema
apps/api/migrations/         0000_*.sql generated, 0001_triggers.sql hand-written
apps/api/test/               engine, room, schema-guard tests
apps/api/scripts/spike.mjs   parallel HTTP runner for a deployed URL
packages/shared/src/         zod schemas
scripts/seed-fake.sql.ts     generates fake seed (see Pitfall 9 on .sql files)
.githooks/pre-commit  .gitleaks.toml  .github/workflows/ci.yml
```

### Pattern 1: Scaffold (verified in the lab)

1. Root `package.json`: `"private": true, "workspaces": ["apps/*", "packages/*"]`.
2. `npx create-expo-app@latest apps/mobile --template default --no-install --yes`
3. **Delete `apps/mobile/.git`.** The CLI creates a nested repo. Also review the generated `.claude/`, `AGENTS.md` and `LICENSE`, and keep or remove them on purpose.
4. In `app.json` set `web.output` to `"single"`, plus the app name, slug and scheme.
5. `packages/shared/package.json`: `"exports": { ".": "./src/index.ts" }`. Metro and Wrangler both consumed raw TypeScript with no build step.
6. Consumers depend on `"@academy/shared": "*"`. npm does not support `workspace:*` `[ASSUMED]`.
7. One `npm install` at the root. **No Metro config needed**: "Expo configures Metro automatically for monorepos" [CITED: docs.expo.dev/guides/monorepos/]. The install hoisted to one version each of react (19.3.0) and react-native (0.88.2).
8. `tsc` fails in a fresh app until `expo-env.d.ts` exists, and that file is gitignored. For CI, create it with the single line `/// <reference types="expo/types" />` before type checking.

### Pattern 2: Worker serves the web build

```jsonc
{
  "name": "academy-app-dev",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "../mobile/dist",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*"]
  },
  "d1_databases": [
    { "binding": "DB", "database_name": "academy-dev", "migrations_dir": "migrations" }
  ]
}
```

Tested with browser-style navigation headers: `/` and `/sessions/abc` return `index.html`, `/api/health` returns JSON, unknown `/api/*` returns a JSON 404 `[LAB]`. `run_worker_first` matters because navigation requests otherwise skip the Worker [CITED: .../workers/static-assets/routing/single-page-application/].

The config above omits `database_id`. Wrangler can create the database on deploy and write the ID back into the file [CITED: .../workers/wrangler/configuration/]. A D1 ID is not a credential, but **do not commit the ID from a throwaway account**.

### Pattern 3: Two local dev modes

| Command | What runs | Use |
|---|---|---|
| `npm run dev` | Export web, apply local migrations, `wrangler dev` on :8787 | Default. Same origin, same as production, satisfies criterion 1 |
| `npm run dev:web` | `expo start --web` plus `wrangler dev` | UI hot reload. Cross-origin, so set `EXPO_PUBLIC_API_URL=http://localhost:8787` and allow the Expo dev origin through Hono CORS only when a `.dev.vars` flag is set |

`EXPO_PUBLIC_*` values are baked into the public bundle. Never put a secret in one.

### Pattern 4: Drizzle for schema, raw SQL for the engine

Drizzle Kit generated the CHECK and the partial unique index correctly `[LAB]`. It does not manage triggers: create an empty file with `drizzle-kit generate --custom --name triggers`. Keep the three engine statements as commented raw SQL with `prepare().bind()`. Apply with `wrangler d1 migrations apply`, not `drizzle-kit migrate`.

### Walking skeleton slice

One page lists a fake session with "12 of 30 seats", and a "Sign up" button that posts to the API and shows the result. It reads and writes D1 through the real engine. Identity is a fake demo user until Phase 2, so label it as a demo and keep write routes gated when deployed.

### Anti-patterns

- `INSERT OR REPLACE` on sessions or registrations: it deletes and reinserts, which bypasses the counter logic.
- Updating `registrations.status` outside the engine module.
- Deciding in JS between two D1 calls.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead |
|---------|-------------|-------------|
| Secret detection | Regex for API keys | gitleaks default rules plus GitHub push protection |
| Migrations | Custom runner | `wrangler d1 migrations apply`; `readD1Migrations` + `applyD1Migrations` in tests |
| Locks or queues for seats | KV flags, in-memory locks | One batch on D1 |
| SPA fallback | Hono catch-all route | `not_found_handling` |
| D1 mocks | Fake DB | Local D1 through the vitest plugin |

## Common Pitfalls

### 1. Trigger SQL that works locally fails on deployed D1
**What goes wrong:** `incomplete input [code: 7500]`. Reported causes: lowercase `begin`/`end`, CRLF line endings, and an `END;` that closes a `CASE` inside the trigger being taken as the end of the trigger. The last comes from a third-party report that says it was reproduced on real D1; `--file` execution reportedly parses correctly.
**Avoid:** uppercase `BEGIN`/`END`, LF endings (enforce with `.gitattributes`: `*.sql text eol=lf`), no `CASE` in trigger bodies, no `END;` in comments or strings. The triggers above follow this.
**Sources:** github.com/cloudflare/workers-sdk/issues/4998 (closed), github.com/appflare/appflare/pull/75. MEDIUM confidence. **Apply migrations to a deployed D1 early in the phase, before building on them.**

### 2. Drizzle table rebuilds silently drop triggers
Changing a CHECK makes Drizzle create a new table, copy, drop the old one and rename. Afterwards the triggers on it were gone with no warning `[LAB]`. With referencing rows present, the same migration failed with a foreign key error `[LAB]`; D1's documented tool is `PRAGMA defer_foreign_keys = true`.
**Avoid:** a schema-guard test that all four triggers, the partial index and the CHECK exist in `sqlite_master` after all migrations. Review generated SQL for `__new_`, and re-create triggers in the same migration.

### 3. Test passes without proving anything
**Avoid:** always run the naive negative control in the same harness and require it to overbook. If it does not, the requests were not really parallel.

### 4. Treating HTTP errors as pass
On the deployed run, 30 confirmed with 20 failed requests is not a pass. Assert 200 successful responses, or retry idempotently and report both numbers. Verify from the database, not only from responses.

### 5. `web.output: "server"` in the SDK 58 template
Produces `dist/client` and `dist/server` instead of `dist/index.html`. Set `"single"` `[LAB]`.

### 6. Nested `.git` in `apps/mobile`
The parent repo records it as an embedded repository, so the app's files never reach GitHub. Delete it before the first `git add`.

### 7. Stale web build
`wrangler dev` serves whatever is in `dist/`. Make `dev` and `deploy` run the export first. `dist/` is ignored, so CI must build it too.

### 8. Test state leaks
Storage is isolated per test **file**, not per test [CITED: .../vitest-integration/isolation-and-concurrency/]. Use unique session IDs per test. Older `isolatedStorage` advice no longer applies.

### 9. `.sql` rule blocks legitimate files
Only `apps/api/migrations/NNNN_name.sql` is allowed. Write seed data as a script, not a `.sql` file. Drizzle's name must match lowercase, digits and underscores, so always pass `--name`.

## Secret Protection

**Current state** `[VERIFIED: gh api, 2026-12-29]`: the repo is public, owned by a user account, the logged-in `gh` user has admin, and secret scanning and push protection are both **disabled**. The root `.gitignore` covers `.env`, `.env.*`, `node_modules/`, `.DS_Store` and `dist/`, but not `.dev.vars`, `*.p8`, CSV or SQL.

| Layer | Blocks | Limits |
|---|---|---|
| `.gitignore` | Accidental `git add` | Bypassed by `git add -f` |
| Pre-commit hook | Forbidden filenames and detected secrets in staged files | Bypassed by `--no-verify`; needs setup per clone |
| CI gitleaks over full history | Anything that got through | Runs after the push, so the data is already public |
| GitHub push protection | Known token formats, including Cloudflare tokens and Resend keys [CITED: docs.github.com supported patterns] | Does **not** block CSVs or `.env` files as such. Custom patterns are listed for organization repos |

### .gitignore additions

```gitignore
.dev.vars
.dev.vars.*
!.dev.vars.example
!.env.example
*.p8
*.p12
*.pem
*.key
*.mobileprovision
.wrangler/
.expo/
expo-env.d.ts
*.csv
*.tsv
*.xls
*.xlsx
*.dump
*.sqlite
*.sqlite3
*.db
*.sql
!apps/api/migrations/*.sql
```

Do not ignore Drizzle's `migrations/meta/` JSON files; commit them.

### .gitleaks.toml (tested with 8.30.1)

```toml
title = "academy-app"
[extend]
useDefault = true

[[rules]]
id = "forbidden-secret-file"
description = "Secret or key file must never be committed"
path = '''(^|/)(\.env(\..+)?|\.dev\.vars(\..+)?|[^/]+\.(p8|p12|pem|mobileprovision))$'''
[[rules.allowlists]]
paths = ['''(^|/)\.(env|dev\.vars)\.example$''']

[[rules]]
id = "forbidden-data-dump"
description = "CSV/SQL/SQLite dump must never be committed"
path = '''(?i)\.(csv|tsv|xlsx?|sql|dump|sqlite3?|db)$'''
[[rules.allowlists]]
paths = ['''^apps/api/migrations/[0-9]{4}_[a-z0-9_]+\.sql$''']
```

With files force-added, it blocked `.env`, `.dev.vars`, `AuthKey.p8`, `people.csv`, `dump.sql` and `apps/api/migrations/export.sql` (exit 1), and allowed `0001_init.sql` and `.dev.vars.example` `[LAB]`.

### Hook

`.githooks/pre-commit`, enabled by a root script `"prepare": "git config core.hooksPath .githooks"`, which npm runs on install:

1. A plain shell check of `git diff --cached --name-only --diff-filter=ACMR` against the forbidden names. This needs no tools and also catches binary or empty files that a content scanner may skip.
2. `gitleaks git --pre-commit --staged --redact --no-banner`. If gitleaks is missing, **fail** with the install instruction (`brew install gitleaks`).

### CI

On push and pull request: checkout with `fetch-depth: 0`, download the pinned gitleaks release, verify its checksum, run `gitleaks git --redact`. Using the binary avoids checking gitleaks-action's licence terms. Set `permissions: contents: read`. CI needs no Cloudflare secrets in this phase.

### Enable push protection

This changes a GitHub setting, so get the user's go-ahead first.

```bash
gh api -X PATCH repos/{owner}/{repo} --input - <<'JSON'
{"security_and_analysis":{"secret_scanning":{"status":"enabled"},"secret_scanning_push_protection":{"status":"enabled"}}}
JSON
gh api repos/{owner}/{repo} --jq .security_and_analysis
```

`gh` fills in `{owner}/{repo}` when run inside the repo. Fields documented at docs.github.com/en/rest/repos/repos; not executed here. If the API refuses, use Settings > Advanced Security.

**Fake seed rules:** generated names such as "Test Attendee 001", emails only at `example.com`, and a test that fails on any other domain.

## Running the Spike

**Local (every commit):** Vitest with the plugin. Config shape that worked:

```ts
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
export default defineConfig({
  plugins: [cloudflareTest(async () => ({
    wrangler: { configPath: "./wrangler.jsonc" },
    miniflare: { bindings: { TEST_MIGRATIONS: await readD1Migrations("migrations") } },
  }))],
  test: { setupFiles: ["./test/setup.ts"] },
});
// test/setup.ts: applyD1Migrations from "cloudflare:test", env from "cloudflare:workers"
// send requests with exports.default.fetch(...) from "cloudflare:workers"
```

The assets directory must exist if the test config includes `assets` `[ASSUMED]`; the lab test config had none.

**Deployed (decision evidence):** `spike.mjs <url>` in Node, using `Promise.all` over `fetch`, in this order:

1. Create a unique run ID and fake sessions through a gated route.
2. Naive control, 200 parallel. Must overbook.
3. 200 parallel signups at 30 seats. Record statuses, errors, p50/p95/max.
4. Repeat 20 of them. No new rows.
5. Give one early waitlister a conflicting confirmed session, then 10 parallel cancels.
6. Mixed race.
7. Room overlap, sequential and parallel.
8. Read final state from the database and print a JSON summary.

Run it at least 3 times. Write the summary to a file in this phase directory. It contains only fake data.

**Gate the spike routes.** They write to a public URL. Require a random token stored as a Worker secret, return 404 without it, and remove the naive and reset routes after the decision.

### Running without blocking on the academy account

| Option | How | Trade-off |
|---|---|---|
| **A. Temporary account (recommended first)** | `wrangler deploy --temporary`: no login; prints a claim link | Deleted after 60 minutes if unclaimed. One D1 database up to 100 MB. Proceeding accepts Cloudflare's Terms, so **the user must approve it**. Docs warn some operations may be refused |
| B. User's own account | User runs `wrangler login` | Fake data only; delete afterwards |
| C. Academy account | Academy creates it and invites the user under Members | Right long-term home; needed before real data |

Temporary mode fails if any Cloudflare credentials exist; this Mac is currently not logged in, so it applies. In wrangler 4.177.0's source, `d1 create`, `d1 migrations apply`, `d1 execute` and `secret put` are marked as supporting it `[VERIFIED: package source, not executed]`. Details: [CITED: .../workers/platform/claim-deployments/].

Moving to the academy account later means a new database ID and re-running migrations. With only fake data there is nothing to migrate, so account ownership does not block Phase 1. It should be settled before Phase 2 stores real emails.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | Everything | ✓ | 24.15.0 | — |
| npm | Workspaces | ✓ | 11.12.1 | — |
| git | Hooks | ✓ | 2.50.1 | — |
| gh, logged in with repo admin | Push protection | ✓ | 2.92.0 | GitHub web settings |
| wrangler | Dev, deploy | ✗ global | — | Use the dev dependency via npm scripts |
| Cloudflare login | Deployed spike | ✗ not logged in | — | Temporary account |
| gitleaks | Hook | ✗ | brew has 8.30.1 | Shell filename check only |
| Homebrew | Install gitleaks | ✓ | 7.0.21 | Release binary |
| sqlite3 | Optional inspection | ✓ | 3.51.0 | `wrangler d1 execute --local` |
| watchman, Docker | Not needed | ✗ | — | — |

**Blocking with no fallback:** none. **Needs the user:** approve `brew install gitleaks`; approve the GitHub settings change; approve temporary-account Terms or run `wrangler login`; ask the academy to create its Cloudflare account.

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 5.1.x + @cloudflare/vitest-plugin 1.13.x |
| Config file | `apps/api/vitest.config.ts` (none yet, Wave 0) |
| Quick run command | `npm test -w @academy/api` (lab equivalent took about 1 s) |
| Full suite command | `npm run check` (typecheck, tests, web export, asset smoke test, secret-guard test) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| PLAT-01 | Web export imports shared, Worker serves `/`, a deep link and `/api/health`; unknown API path is a JSON 404 | smoke | `npm run test:smoke` | ❌ Wave 0 |
| PLAT-01 | A fresh clone runs by following the README | manual | Clone to a temp folder and follow it; checks the docs themselves | ❌ |
| PLAT-02 | Force-added `.env`, `.dev.vars`, `.p8`, `.csv`, `.sql` rejected; migration and `.example` files accepted | integration | `bash scripts/test-secret-guard.sh` (temp repo) | ❌ Wave 0 |
| PLAT-02 | Push protection enabled | check | `gh api repos/{owner}/{repo} --jq .security_and_analysis.secret_scanning_push_protection.status` | n/a |
| PLAT-02 | Seed uses only `example.com` | unit | `npx vitest run test/seed.test.ts` | ❌ Wave 0 |
| PLAT-03 | 200 parallel: 30 confirmed, 170 waitlisted; naive control overbooks | integration | `npx vitest run test/signup.test.ts` | ❌ Wave 0 |
| PLAT-03 | 10 cancels: 10 FIFO promotions, conflict skipped, retries safe | integration | `npx vitest run test/promotion.test.ts` | ❌ Wave 0 |
| PLAT-03 | Mixed-race invariants | integration | `npx vitest run test/invariants.test.ts` | ❌ Wave 0 |
| PLAT-03 | Room overlap rejected, back-to-back allowed, batch rolls back | integration | `npx vitest run test/room.test.ts` | ❌ Wave 0 |
| PLAT-03 | Triggers, CHECK and partial index exist after all migrations | unit | `npx vitest run test/schema-guard.test.ts` | ❌ Wave 0 |
| PLAT-03 | Same scenarios on deployed D1 | e2e | `node scripts/spike.mjs <url>` | ❌ |
| PLAT-03 | Decision recorded with evidence | check | `grep -n "D1" .planning/PROJECT.md` plus human read | n/a |

### Sampling Rate
- **Per task commit:** quick run
- **Per wave merge:** full suite
- **Phase gate:** full suite green, three clean deployed runs, decision row in PROJECT.md

### Wave 0 Gaps
- [ ] `apps/api/vitest.config.ts`, `test/setup.ts`, invariant-check helper
- [ ] Test files listed above
- [ ] `scripts/test-secret-guard.sh`
- [ ] Vitest and plugin install

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No (Phase 2) | Fake demo user only. State this in the UI and SKELETON.md |
| V3 Session Management | No (Phase 2) | — |
| V4 Access Control | Partly | Token gate on deployed spike routes |
| V5 Input Validation | Yes | Shared zod schemas on every route, with length limits |
| V6 Cryptography | No custom crypto | Web Crypto for UUIDs and the random token |
| V14 Configuration | Yes | Secret handling, pinned dependencies, CI permissions |

### Threat patterns for per-plan threat models

| Threat | STRIDE | Mitigation |
|---------|--------|---------------------|
| Secret or attendee export pushed to the public repo | Information disclosure | Four layers above. If a secret leaks, **revoke it first**; removing the commit is not enough |
| Bypass with `--no-verify` or `add -f` | Tampering | CI scan and push protection |
| SQL injection | Tampering | `prepare().bind()` only; no user input in SQL strings; no route that runs arbitrary SQL |
| Public spike routes abused | Denial of service / Tampering | Secret token, 404 without it, remove after the spike, throwaway database |
| Client picks any `user_id` | Spoofing | Accepted for the fake demo only. Phase 2 must take the user from the session |
| D1 error text returned to clients | Information disclosure | Map `ROOM_OVERLAP`, `UNIQUE` and `CHECK` to codes; generic 500 otherwise |
| Permissive CORS left on | Information disclosure | Local-only flag; same origin when deployed |
| Malicious or mistyped package | Tampering | Audit table, committed lockfile, `npm ci` in CI |
| Leaked claim link for a temporary account | Elevation of privilege | Do not paste it into commits, logs or reports |

## State of the Art

| Old | Current | Impact |
|--------------|------------------|--------|
| `@cloudflare/vitest-pool-workers`, `defineWorkersConfig`, `isolatedStorage` | `@cloudflare/vitest-plugin`, `cloudflareTest()`, per-file isolation | Most tutorials are out of date |
| Manual Metro `watchFolders` for monorepos | Automatic since SDK 52 | Do not add a Metro config for this |
| wrangler | `cf` CLI | Stay pinned; plan a later migration |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Triggers with `RAISE(ABORT)` behave on deployed D1 as locally | D1 Semantics | Use the conditional-insert fallback; the spike tests it |
| A2 | 200 signups drain in 1-2 s on deployed D1 | D1 Semantics | Measured by the spike |
| A3 | p95 of 3 s is the acceptable limit | Fallback triggers | User may want a different bar |
| A4 | A Durable Object can interleave while awaiting D1 | Fallback 1 | Only matters if the fallback is used |
| A5 | Temporary accounts run the full spike within 60 minutes and quota | Running the Spike | Use option B |
| A6 | A seat may go to a new signup when every waitlister is conflicted | Candidate SQL | Policy choice for Phase 7 |
| A7 | npm rejects `workspace:*` | Pattern 1 | None; `*` works either way |
| A8 | Test config needs the assets directory to exist | Running the Spike | Minor setup fix |

## Open Questions (RESOLVED)

1. **Does deployed D1 match the local results?** Not tested here. Put the remote migration and a small smoke test early in the phase so surprises surface before the UI work. **RESOLVED:** measured on deployed D1 by plan 01-03 (triggers and CHECK) and plan 01-06 (full runs with a computed verdict).
2. **Which account hosts the dev deployment after the spike?** Recommend option A for evidence, then the academy account. A lasting dev URL is not in the success criteria; the skeleton template accepts a documented local full-stack command. **RESOLVED:** the user's own Cloudflare account, approved 2026-12-29, fake data only. Move to an academy account before real emails are stored.
3. **Better Auth on D1 through Drizzle** is named in the roadmap's research flag but was not researched here, since accounts are Phase 2. If D1 wins, Phase 2 should confirm it first. **RESOLVED:** deferred to Phase 2. Recorded in SKELETON.md, and added to STATE.md by plan 01-07.

## Sources

### Primary (HIGH confidence)
- developers.cloudflare.com/d1: worker-api/d1-database, worker-api/return-object, platform/limits, reference/faq, reference/migrations, sql-api/sql-statements, best-practices/{read-replication, retry-queries, local-development}, observability/debug-d1
- developers.cloudflare.com/workers: static-assets/routing/single-page-application, testing/vitest-integration/{write-your-first-test, configuration, isolation-and-concurrency, known-issues}, platform/{limits, claim-deployments}, wrangler/configuration, changelog
- developers.cloudflare.com: durable-objects/platform/limits, hyperdrive/platform/pricing
- docs.expo.dev: guides/monorepos, guides/publishing-websites, more/create-expo
- docs.github.com: REST repos, push protection, supported secret patterns
- npm registry; `gh api` for repo settings; local lab runs

### Secondary (MEDIUM confidence)
- github.com/cloudflare/workers-sdk/issues/4998; github.com/appflare/appflare/pull/75; github.com/gitleaks/gitleaks README

Cloudflare pages were mostly read through a summarizing fetch tool. Quotes above are short; re-check a page before relying on exact wording.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. Versions checked, and the core combination was installed and run.
- Architecture: HIGH locally, MEDIUM for deployed D1.
- Pitfalls: HIGH for those reproduced; MEDIUM for remote trigger parsing.

**Research date:** 2026-12-29
**Valid until:** 2027-01-28 (sooner for Cloudflare tooling, which is changing quickly)
