# Project Research Summary

**Project:** Academy App
**Domain:** Multi-track conference / symposium organizer (Sched-style) for one institution: attendee accounts, speaker proposals and review, room-by-time schedule builder, capacity-limited session signup with an auto-promoting waitlist, per-session check-in, live attendance. Ships as a mobile-first web app and a real iOS App Store app.
**Researched:** 2026-12-29
**Confidence:** MEDIUM-HIGH. The stack versions and App Store rules are well verified. The main open item is a database conflict between the research files, covered below.

## Executive Summary

This is a classic modular-monolith product. Sched, Whova and pretalx all have the same shape: one API and one relational database own every business rule, thin clients sit on top for each role, and a few background jobs (email, push, exports) run beside them. At 200 to 1,000 attendees per event there is no case for microservices, Redis, queues or a virtual waiting room. The hard parts are not the scale. They are a handful of correctness problems: seat signup must be atomic under a registration-open burst, the waitlist must behave as a state machine (promote on every freed seat, skip people with time conflicts, always notify), times must be stored with the event's timezone, roles must be scoped per event and enforced on the server, and post-publish schedule edits must notify affected attendees.

The recommended approach is **one TypeScript codebase**. An **Expo (React Native) app with Expo Router** builds both the iOS app (EAS cloud builds) and the web app (react-native-web static export). It talks to **one Cloudflare Worker** running **Hono 4 + Better Auth + Drizzle on D1**, which also serves the web build on the same origin. Polling via TanStack Query covers "realtime" for v1. Expo Push and Cloudflare Email Service handle notifications. Running cost is about $5/month plus $99/year for Apple, against roughly $600 to $3,900+/year for Sched (third-party figures). Expo is the clear choice for iOS: a WebView or Capacitor wrapper around an app that is "the website's schedule" is the textbook App Store Guideline 4.2 rejection, and a separate SwiftUI app doubles the work for a beginner builder.

The biggest risk is **an unresolved database conflict in the research**. ARCHITECTURE.md and PITFALLS.md specify the correctness guarantees in Postgres terms: `SELECT ... FOR NO KEY UPDATE` row locks, a `btree_gist` exclusion constraint for room double-booking, RLS, `timestamptz`, and `FOR UPDATE SKIP LOCKED`. STACK.md picks Cloudflare D1 (SQLite), which has none of these. The guarantees are still achievable on D1, because D1 serializes writes, `db.batch()` is atomic, and SQLite supports CHECK constraints, partial unique indexes and triggers. They have to be re-expressed deliberately, though, and proven with a concurrency test. **The roadmap should open with a short Phase 1 spike that settles this.** The recommendation is to keep D1 and prove it. The pre-approved fallback is to keep Workers, Hono, Better Auth and Drizzle and swap only the database to Postgres (Neon or Supabase through Cloudflare Hyperdrive). Other risks, all manageable: secrets leaking into the **public** repo, App Store rejection (4.2, 5.1.1(v) account deletion), event-day login friction and bad venue Wi-Fi, and over-scoping before the first real event.

## Key Findings

### Recommended Stack

See STACK.md for the full version table and install commands. Everything runs on Cloudflare, which the owner already uses, plus Expo. Pin stable releases only. Hono 5 (three weeks old), Expo SDK 59 beta, Drizzle 1.0 RC, NativeWind 5 RC and TypeScript 7 are all newer than the docs and examples Claude knows well.

**Core technologies:**
- **Expo SDK 58 + Expo Router (RN 0.88.2, React 19.3.0):** one client for iOS and web. Native UI, camera, push and offline storage make the iOS app a "real app" for review. Web-only organizer screens (the schedule-builder grid) go in `.web.tsx` routes. Always install packages with `npx expo install`.
- **Cloudflare Worker + Hono 4.13.x:** API plus static hosting of the web build. Same-origin, no CORS, one deploy.
- **Better Auth 1.7.32 + @better-auth/expo:** self-hosted accounts, so the academy owns the data. Email OTP, sessions in D1 through the Drizzle adapter (there is no native D1 adapter). Roles live in your own `event_roles` table.
- **Cloudflare D1 + Drizzle 0.45.4 / drizzle-kit 0.31:** relational store. Serialized writes plus atomic `db.batch()` are the basis for race-safe capacity. **Pending the Phase 1 spike (see Gaps).**
- **TanStack Query 5:** polling, refetch-on-focus and a persisted offline cache for "My Agenda".
- **zod 4 + hono/client:** shared validation and an end-to-end typed API client. This replaces the OpenAPI/Swift contract ARCHITECTURE.md assumed.
- **expo-notifications + Expo Push Service:** free APNs push. **Cloudflare Email Service** for email (Resend Pro as fallback; never Resend's free tier on registration day).
- **expo-camera + react-native-qrcode-svg:** QR ticket and staff scanner.
- **Workers Paid ($5/mo) is mandatory.** The free tier's daily hard caps fail exactly during a signup burst.

### Expected Features

See FEATURES.md. Sched's capacity, waitlist and check-in features (its paid tiers) are exactly the academy's v1 core.

**Must have (table stakes, v1):**
- Accounts (passwordless email code preferred) with per-event roles: attendee, speaker, organizer, check-in staff
- Reusable event entity with rooms (capacity), time slots, IANA timezone, branding, archive
- **Organizer manual session creation (does not depend on the CFP)**, plus pinned all-attendee sessions (keynote, lunch)
- Proposal form, status pipeline (submitted, accepted/rejected, confirmed, withdrawn, with `pending_*` decisions released in bulk), review list with an optional 1-5 score and comment, template decision emails, speaker confirm link
- Schedule builder (form-based first, drag-and-drop grid later) with hard conflicts (room, speaker, session runs past slot) and soft ones (room capacity below signups, speaker availability), plus a draft/published state
- Public schedule (mobile list grouped by time slot, filters, search), session detail pages, seat labels ("X left / Full / Waitlist")
- Atomic signup with capacity, time-conflict blocking, a server-enforced `registration_opens_at`, and idempotency
- Waitlist: FIFO auto-promotion, conflict-skip, email notice, visible position, cutoff before start
- Cancel/leave, personal agenda with a now/next view
- Change notifications to registrants when a session's room or time moves
- Check-in roster: name search, tap, undo, walk-ups. Live attendance dashboard (polling). CSV exports. Admin overrides.
- In-app account deletion (needed for App Store 5.1.1(v), so design it early)

**Should have (v1.x differentiators):**
- Freeze rosters; attendee QR plus staff camera scanner; self check-in via a room QR (within ±15 min)
- Door-release of no-show seats; a "claim within N minutes" waitlist mode near start
- Per-attendee signup limits; ICS calendar feed; blind review and reviewer assignment; clone past event
- Native iOS app with push (planned milestone)

**Defer (v2+):** certificates and attendance reports, session feedback, fully offline-first check-in, versioned schedule releases with a changelog, venue maps.

**Anti-features (do not build):** payments/ticketing, networking/chat/social feed (minors may be present), streaming/polls, sponsors/gamification, Elo or multi-phase review, automatic schedule generation, overbooking by default, lottery-only allocation, Android native, multi-tenant SaaS, public attendee directories, badge-printer hardware.

### Architecture Approach

See ARCHITECTURE.md. Use a modular monolith in which **the database layer owns the rules** and every client (web, iOS, organizer tools) goes through one versioned API (`/v1`). Every domain row is scoped by `event_id`. Roles are per event. Seat-changing operations (signup, cancel, promote, capacity change, force-enroll, session cancel, account deletion) all go through **one registration engine**. There is no side door. Side effects go through a **transactional outbox** that a cron worker drains, so no email or push call ever runs inside a seat-changing write. Attendees read one cached "event bundle" plus a light seat-count endpoint. Bookmarks (`agenda_items`) are kept apart from seat-holding `registrations`. Records are soft-deleted or anonymized, never hard-deleted.

**Major components:**
1. **Auth & Roles:** Better Auth identity plus the `event_roles(event_id, user_id, role)` table. Authorization is enforced in Hono middleware (D1 has no RLS).
2. **Events & Venue:** event lifecycle status, timezone, open/close windows, rooms, tracks, slot grid, clone.
3. **Proposals & Review:** submission, co-speakers, review, pending/bulk-release decisions. Accepting a proposal creates a draft session, and data flows one way only.
4. **Schedule Builder & Publishing:** placement, room/speaker conflict checks, publish, and post-publish change handling (notify registrants, flag new attendee conflicts, write an audit log entry).
5. **Registration Engine:** the only writer of seats, counters and waitlist. Idempotent, conflict-aware, FIFO by `(created_at, id)`, writes outbox rows. Comes with a mandatory concurrency test suite.
6. **Check-in & Live Dashboard:** idempotent check-ins (`UNIQUE(session_id, user_id)`, client UUID), walk-ins flagged `was_registered=false`, polling aggregate. A Durable Object WebSocket room is optional later.
7. **Notifications:** outbox plus a Cron Trigger worker sending email and, later, Expo push.
8. **Branding/Theme:** org/event theme tokens shared across web and iOS through NativeWind config.

### Critical Pitfalls

See PITFALLS.md for all 15.

1. **Oversold sessions (check-then-insert race).** Enforce capacity inside one atomic DB write with a stored counter, `CHECK (confirmed_count <= capacity)` and a partial unique index on active registrations. Ship a test that fires 200 parallel signups at a 30-seat session and asserts exactly 30 are confirmed and the rest waitlisted, then 10 parallel cancels that produce 10 FIFO promotions.
2. **Waitlist promotion bugs.** Use one registrations table with a status column, not a separate waitlist table. Promote in the same atomic write as every seat-freeing event: cancel, capacity increase, account deletion, admin removal. Skip conflicted waitlisters, always notify, and stop auto-promotion near start.
3. **Timezone/DST errors.** Store an IANA timezone per event and UTC instants (on D1, as integer epoch ms or ISO-8601 UTC text, since there is no `timestamptz`). Always render in the event's timezone. Test a DST-day event viewed from a device in another zone, including Arizona.
4. **Secrets or attendee data in the public repo.** In Phase 1, set up `.gitignore` (`.env*`, `.dev.vars`, `*.p8`, CSV/SQL dumps), GitHub push protection and gitleaks, and use only synthetic seed data. Secrets go in `wrangler secret put` and EAS secrets.
5. **Role and authorization gaps.** With no RLS on D1, every route needs server-side role checks through shared middleware, plus negative tests per role (an attendee cannot read emails, edit sessions or check people in). Check-in staff see names only.
6. **App Store rejection (4.2 / 5.1.1(v) / 4.8).** Ship native value (offline agenda, QR ticket and scanner, push, calendar), in-app account deletion, a reviewer demo account with a populated sample event, and a privacy policy. No social login in v1, which avoids the Sign in with Apple obligation. Submit 4-6 weeks before any event that depends on the app.
7. **Registration-open burst and event-day realities.** Cache the schedule bundle, make signup idempotent, run a load test (~1,000 users in 60 s), use a real email provider with SPF/DKIM/DMARC on the academy domain, use passwordless codes, cache the agenda offline, and keep a paper roster fallback.

## THE OPEN DECISION: D1 vs Postgres (resolve in Phase 1)

**Conflict:** ARCHITECTURE.md and PITFALLS.md write every correctness guarantee in Postgres terms. STACK.md chooses D1/SQLite. ARCHITECTURE.md itself rates its D1 notes as LOW confidence. This must be decided before any schema exists.

| Guarantee | Postgres design (ARCH/PITFALLS) | D1 / SQLite re-expression |
|---|---|---|
| No overbooking | `FOR NO KEY UPDATE` row lock, then logic in a plpgsql function | D1 serializes all writes per database. Use a single conditional statement or an atomic `db.batch()`, e.g. `INSERT ... SELECT ... CASE WHEN confirmed_count < capacity THEN 'confirmed' ELSE 'waitlisted' END` plus a conditional counter `UPDATE`. Keep `CHECK (confirmed_count <= capacity)`, which SQLite supports. **No interactive transactions**: a batch cannot branch on an earlier statement's result in JS, so all branching must happen inside SQL. |
| One active registration per person | Partial unique index | Same. SQLite supports partial indexes. |
| FIFO promotion with conflict-skip | Loop inside the function, `SKIP LOCKED` | A single `UPDATE ... WHERE id = (SELECT ... ORDER BY created_at, id ... AND NOT EXISTS (overlapping confirmed) LIMIT 1)` in the same batch as the cancel. If this SQL gets too hairy, move the registration engine into a **per-event Durable Object**, which is single-threaded and lets the logic be plain TypeScript writing to D1. STACK.md already names this as the escalation path. |
| No room double-booking | `btree_gist` exclusion constraint | No exclusion constraints. Use a SQLite `BEFORE INSERT/UPDATE` trigger with `RAISE(ABORT, ...)` doing a half-open overlap check, or a conditional write in the builder's save statement. Verify trigger support on D1 in the spike. |
| Authorization | RLS policies | Hono middleware plus per-role negative tests. |
| Times | `timestamptz`, `tstzrange` | Integer epoch ms (UTC) plus `events.timezone`. Overlap math uses `a.start < b.end AND b.start < a.end`. |
| Outbox | Same transaction | Same `db.batch()`, drained by a Cron Trigger. |
| Realtime | Supabase Broadcast | Polling, then a Durable Object WebSocket room later. |

**Recommendation: keep D1, but make it earn its place in a Phase 1 spike.** Within the first phase, build the `sessions`/`registrations` schema, the signup/cancel/promote statements and the room-overlap trigger, and run the 200-parallel-signup and 10-parallel-cancel tests under `@cloudflare/vitest-pool-workers` and against a deployed D1. Also confirm that reads after writes hit the primary (no read replica serving stale seat counts). **Exit criteria:** exactly-N confirmed, correct FIFO promotion with conflict-skip, room overlap rejected, and SQL the builder can still read. If the spike fails or the SQL becomes unmaintainable, pick one of these in order: (a) a per-event Durable Object as the registration engine on D1, or (b) **Postgres via Hyperdrive (Neon or Supabase)**, keeping Workers, Hono, Better Auth and Drizzle (pg dialect) and using ARCHITECTURE.md's designs as written. Moving fully to Supabase (Auth + Realtime) is the least preferred option: it costs about $25/mo, free projects pause, and it adds a second vendor. Whichever wins, record it as a key decision in PROJECT.md before Phase 2.

Related reconciliations the roadmapper should apply:
- **iOS client:** ARCHITECTURE.md drew a Swift/SwiftUI app with an OpenAPI contract, and PITFALLS.md mentioned Capacitor. **Use Expo, per STACK.md.** The shared contract is zod schemas plus `hono/client` types in `packages/shared`.
- **"iOS last" still holds with Expo.** Build and ship the web target first, and only add the native build, push, camera and App Store work after the web flows have survived a full dry run or a real event. The web export should be installable (PWA-style) to cover iPhones for event #1. Offline caching on the web is a known gap with Expo web; see Gaps.
- **Login:** FEATURES.md leans toward magic links, PITFALLS.md toward 6-digit codes. **Use email OTP codes** (Better Auth email OTP), because links break in in-app browsers.

## Open Product-Policy Questions (need the academy's answers; recommended defaults shown)

| # | Question | Recommended default | Affects phase |
|---|---|---|---|
| 1 | Attendee time overlap on signup: block or warn? | **Block** confirmed overlaps, controlled by an event setting (Sched's "allow double booking" toggle) | Signup |
| 2 | Waitlisted person now has a conflict at promotion time | **Skip them**, leave them waitlisted, promote the next person. Never auto-swap their other session. | Waitlist |
| 3 | Stop auto-promotion before start? | **Yes**, configurable N minutes (e.g. 60) before start. After that, the door/walk-in path takes over. | Waitlist |
| 4 | Walk-ins at full sessions | **Allow** staff check-in with `was_registered=false` and a staff capacity override. Fire code is the organizer's call. | Check-in |
| 5 | Per-attendee session cap (anti-hoarding) | **Defer**. Implicitly one per time slot through the overlap block. Add max-N if hoarding shows up (needs per-user serialization). | Signup / v1.x |
| 6 | Minors / COPPA: can under-13s sign up? | **Ask the academy now.** If yes, this needs a deeper look before accounts ship. Either way, no public attendee directory and no chat. | Foundation / Auth |
| 7 | No-show seat release | **Defer to v1.x.** Revisit after the first event shows the actual no-show rate (needs a scheduled job). | Check-in v1.x |
| 8 | Lowering capacity below current confirmed count | **Refuse**, unless the organizer explicitly picks who moves to the head of the waitlist | Builder / Signup |
| 9 | Deleted speaker with an accepted session | Keep the session. The speaker name becomes organizer-editable text. | Auth (deletion design) |
| 10 | Data ownership: whose Cloudflare/Apple accounts? | **The academy's**, not a personal account | Phase 1 |

## Implications for Roadmap

Anchor the roadmap to the date of the next real event. Every phase is either "must work by event day" or "after."

### Phase 1: Foundation and Data-Layer Spike
**Rationale:** Every later phase depends on identity, event scoping, time handling, repo hygiene and, above all, the D1-vs-Postgres decision.
**Delivers:** Monorepo (`apps/mobile`, `apps/api`, `packages/shared`). Worker serving the Expo web build. Better Auth with email OTP. `event_roles` and authorization middleware. Events with IANA timezone and status. Theme tokens. Audit log table. `.gitignore`, push protection and gitleaks. Accounts owned by the academy. **The D1 concurrency spike with a written decision.** An account-deletion design.
**Addresses:** accounts and roles, branding basics, reusable event model.
**Avoids:** pitfalls 3 (timezone), 5 (secrets), 6 (authorization), 8 (deletion design), 9 (no social login), 15 (data ownership).

### Phase 2: Event, Venue and Organizer-Created Sessions
**Rationale:** Sessions must exist without the CFP, so the attendee path can be built and tested first and manual entry covers event #1 if proposals slip.
**Delivers:** Rooms (capacity), tracks, slot grid, manual session creation, pinned sessions, speakers as linked users.
**Implements:** the Events & Venue component and the session model (`proposal_id` nullable).

### Phase 3: Schedule Builder and Publishing
**Rationale:** Signup needs placed, published sessions, and conflict rules belong with placement.
**Delivers:** Form-based placement (drag-and-drop grid on web later), room-overlap enforcement (trigger or exclusion constraint, per the spike), speaker and capacity warnings, a draft/published flag, and the cached event bundle.
**Avoids:** pitfall 11 (narrow conflict detection).

### Phase 4: Attendee Browse and Personal Agenda
**Rationale:** Low risk, and it gives attendees value before signup. It also establishes the read path that has to survive the registration-open burst.
**Delivers:** Mobile list grouped by time slot, filters and search, session pages with seat labels, bookmarks, a now/next agenda, an offline-cached agenda, and event-timezone rendering.
**Avoids:** pitfalls 4 (N+1 reads) and 13 (offline).

### Phase 5: Registration Engine (Signup + Waitlist)
**Rationale:** The highest-risk logic. It needs a stable session model and gets its own phase with concurrency tests as a deliverable.
**Delivers:** Atomic signup, overlap block, server-side open time, idempotency, cancel, FIFO auto-promote with conflict-skip and cutoff, promotion on capacity increase, deletion and removal, admin overrides, the outbox plus email notices, and the waitlist position display.
**Avoids:** pitfalls 1 and 2. Needs answers to policy questions 1, 2, 3 and 8.

### Phase 6: Proposals (CFP) and Review
**Rationale:** Not on the signup critical path, because sessions don't need proposals. **Move it to right after Phase 3 if the academy's next CFP opens before registration does.**
**Delivers:** Submission form with open/close dates, co-speakers, the status pipeline with `pending_*` and bulk release, 1-5 score and comment, template emails, a confirm link, and accept creating a draft session.

### Phase 7: Check-in and Live Attendance
**Rationale:** Depends on rosters, and it is only used during the event.
**Delivers:** Per-session staff roster (name search, tap, undo, walk-ups), idempotent check-ins with a local retry queue, the polling live dashboard, CSV exports, and organizer tools to "look up attendee" and "resend login code".
**Avoids:** pitfalls 10 (venue login friction) and 13. Needs answers to policy questions 4 and 7.

### Phase 8: Notifications Hardening and Post-Publish Changes
**Rationale:** Moving a session after people signed up is the most commonly missed dependency.
**Delivers:** Change alerts to registrants, a "N attendees affected" view in the builder, reminder emails, deliverability (SPF/DKIM/DMARC, tested to Gmail, Outlook and iCloud).
**Note:** Could merge into Phases 5 and 3 if time is short, but must not be dropped.

### Phase 9: Event Readiness / Load Test / Dry Run
**Rationale:** Registration-open day decides whether the academy trusts the app.
**Delivers:** A k6/autocannon load test (~1,000 users in 60 s) against production, a check that Workers Paid is active, a counter reconciliation query, throttled-network and airplane-mode tests, a gitleaks scan of full history, a paper roster fallback, a staff runbook, and a full dry run with fake data.

### Phase 10: iOS App and App Store Submission
**Rationale:** Comes last, after the API is stable and the web flows are proven. Because Expo shares the code, this phase is native polish and compliance, not a rewrite.
**Delivers:** EAS builds, the native tab bar, the QR ticket and camera scanner, contextual push permission and Expo push on promotion or room change, offline agenda, add-to-calendar, in-app deletion verified, reviewer demo account and sample event, privacy labels and policy. Submit 4-6 weeks before the event that needs it.
**Avoids:** pitfalls 7, 8 and 14.

### Phase Ordering Rationale

- The order follows the dependency chain found in both FEATURES.md and ARCHITECTURE.md: identity and event scope, then sessions, then placement and publish, then read, then signup, then check-in. The rules live in the data layer, so they have to be correct (Phases 1-3) before any client depends on them.
- **Organizer-created sessions come before proposals**, so the attendee path doesn't wait on the CFP and event #1 can run on manual entry.
- The registration engine is isolated in its own phase because it carries the oversell, waitlist and burst risks. The spike in Phase 1 lowers its risk ahead of time.
- **iOS comes last**, but with Expo it's an incremental target, not a second app. PITFALLS.md's over-scoping warning (two frontends at once) is avoided by design.
- A dedicated readiness phase exists because the failure modes (burst, email, Wi-Fi, logins) only show up under event conditions.

### Research Flags

Phases likely needing `/gsd:plan-phase --research-phase`:
- **Phase 1:** D1 semantics (batch atomicity, triggers, read-replica/Sessions API consistency, CHECK enforcement), Better Auth on D1 through the Drizzle adapter (camelCase vs snake_case, migrations through wrangler), and Expo web served from Worker assets.
- **Phase 5:** single-statement SQLite formulations of signup, promote and conflict-skip, versus a Durable Object engine, and how to concurrency-test them under vitest-pool-workers.
- **Phase 10:** current App Store guideline wording (4.2, 5.1.1(v), privacy manifests), EAS Submit, Expo push credentials, iOS 27 specifics.
- **Phase 3 (light):** a drag-and-drop grid in a `.web.tsx`/DOM component with @dnd-kit, only if the grid isn't deferred.
- **Phase 7 (light):** whether Cloudflare Email Service is still in beta, and the offline queue on Expo web versus native.

Phases with standard patterns (skip research): Phase 2 (CRUD), Phase 4 (list/filter/cache with TanStack Query), Phase 6 (the pretalx-lite workflow is well specified in FEATURES.md), Phase 8, Phase 9.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | MEDIUM-HIGH | Versions verified on the npm registry and in official docs on 2026-12-29. Better Auth plus D1 wiring and Cloudflare Email Service GA status are MEDIUM. App Store 4.2 risk magnitude rests on forum evidence. |
| Features | MEDIUM-HIGH | Sched, Whova, pretalx and Sessionize mechanics come from their own docs (HIGH). Sched's waitlist promotion details and pricing are LOW/MEDIUM. |
| Architecture | HIGH for the patterns, MEDIUM for this stack | The patterns (event scoping, single registration engine, outbox, cached bundle) are stack-neutral and solid. The concrete SQL is Postgres-only, and the D1 translation is unverified (LOW). |
| Pitfalls | MEDIUM-HIGH | App Store rules verified against Apple's current pages. The concurrency patterns have several sources. Venue and event-day items come from domain experience. Some Supabase-specific items don't apply if D1 is kept. |

**Overall confidence:** MEDIUM-HIGH. It becomes HIGH once the Phase 1 spike resolves the database question.

### Gaps to Address

- **D1 vs Postgres:** settle it in the Phase 1 spike using the exit criteria above, then record the decision in PROJECT.md.
- **D1 read consistency:** make sure seat-count reads after a signup aren't served from a stale replica (D1 read replication/Sessions API). Verify in the spike.
- **Expo web offline caching:** a service worker or PWA on an Expo web export is less turnkey than on Vite. Confirm the approach in Phase 4, or accept "native-only offline" plus a printed fallback for event #1.
- **Cloudflare Email Service status:** if it is still beta-gated, use Resend Pro for registration months.
- **Policy questions 1-10 above:** get the academy's answers before Phases 5 and 7. **COPPA/minors (Q6) should be asked before Phase 1 ends.**
- **Next event date and CFP date:** these decide whether Phase 6 moves up, and set the iOS submission deadline.
- **Sched's actual invoice:** the cost comparison uses third-party numbers. Get the real figure for the business case.

## Sources

### Primary (HIGH confidence)
- npm registry (2026-12-29) and Expo SDK 58 `bundledNativeModules.json`: all pinned versions
- Expo docs (SDK 58 versions, pricing, push FAQ), Better Auth Expo integration
- Cloudflare docs: Workers, D1, Durable Objects pricing, Workers static assets
- Apple App Review Guidelines (4.2, 4.2.2, 4.8, 5.1.1(v)) and "Offering account deletion in your app"
- Sched support (session registration, check-in app), Whova attendance tools, pretalx sessions/review docs, Sessionize playbook
- PostgreSQL docs (btree_gist exclusion, explicit locking), relevant if the Postgres fallback is taken

### Secondary (MEDIUM confidence)
- Hono's Better Auth on Cloudflare example and community D1 guides; Hono v5 release notes
- Cloudflare Email Service pricing (beta label in one FAQ)
- Apple Developer Forum 4.2 rejection threads; Ionic forum
- Cybertec, EnterpriseDB, Prisma and dev.to articles on read-modify-write races, SKIP LOCKED and exclusion constraints
- Waitlist industry patterns (Eventbrite, Stitch, Almabase, Dynamics 365); Supabase Realtime docs

### Tertiary (LOW confidence)
- ARCHITECTURE.md's own D1 translation notes (unverified against current D1 semantics)
- Sched pricing from third-party listings (Capterra, G2); no-show and overbooking patterns (NeurIPS, HeyPeers)
- Supabase free-tier pause and SMTP limits (training knowledge)

---
*Research completed: 2026-12-29*
*Ready for roadmap: yes (with the Phase 1 D1-vs-Postgres spike as a gating item)*
