# Architecture Research

**Domain:** Multi-track conference / symposium organizer (proposals, scheduling, capacity-limited session signup with waitlists, check-in), with a web app and a native iOS app sharing one backend
**Researched:** 2026-12-29
**Confidence:** HIGH for the data model and concurrency pattern (standard relational/Postgres techniques, checked against Postgres docs and several write-ups). MEDIUM for realtime and App Store items (vendor docs plus training knowledge). Stack-specific details depend on STACK.md. This file assumes a **Postgres** source of truth. If the stack ends up on something else, see "If the stack is not Postgres" below.

---

## Standard Architecture

Products like Sched, Whova and Cvent all have the same shape. There is one central API and relational database that owns every business rule. On top of it sit thin clients for each role. A small set of async side jobs (email, push, exports) runs beside it. At 200 to 1,000 attendees per event, this is a **modular monolith**. Microservices, queues-as-infrastructure and event sourcing are all overkill here.

### System Overview

```
┌──────────────────────────────────────────────────────────────────────────┐
│                               CLIENTS                                     │
│  ┌──────────────────┐  ┌──────────────────┐  ┌────────────────────────┐  │
│  │ Web app (mobile- │  │ iOS app (Swift / │  │ Staff check-in view    │  │
│  │ first): attendee,│  │ SwiftUI): attendee│  │ (web route or iOS tab):│  │
│  │ speaker, organizer│ │ + speaker first   │  │ QR scan / name search  │  │
│  └────────┬─────────┘  └────────┬─────────┘  └───────────┬────────────┘  │
│           │ HTTPS/JSON          │ HTTPS/JSON             │                │
├───────────┴─────────────────────┴────────────────────────┴───────────────┤
│                     API LAYER (one versioned API)                         │
│  ┌─────────┐ ┌──────────┐ ┌──────────┐ ┌────────────┐ ┌──────────────┐   │
│  │ Auth &  │ │ Events & │ │ Proposals│ │ Schedule   │ │ Registration │   │
│  │ Roles   │ │ Venue    │ │ (CFP) &  │ │ Builder &  │ │ Engine       │   │
│  │         │ │ (rooms)  │ │ Review   │ │ Publishing │ │ (signup/WL)  │   │
│  └─────────┘ └──────────┘ └──────────┘ └────────────┘ └──────────────┘   │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────────────────┐  │
│  │ Check-in &   │ │ Notifications  │ │ Branding / Theme config        │  │
│  │ Attendance   │ │ (outbox reader)│ │ (per org / per event)          │  │
│  └──────────────┘ └────────────────┘ └────────────────────────────────┘  │
├──────────────────────────────────────────────────────────────────────────┤
│                     DATA LAYER (single source of truth)                   │
│  ┌──────────────────────────────┐  ┌────────────┐  ┌──────────────────┐  │
│  │ Postgres: all tables, row     │  │ Object     │  │ Outbox table ->  │  │
│  │ locks, exclusion constraints, │  │ storage    │  │ email / APNs push│  │
│  │ DB functions for signup/cancel│  │ (logos,    │  │ (async worker /  │  │
│  │ and check-in                  │  │ headshots) │  │ cron / queue)    │  │
│  └──────────────────────────────┘  └────────────┘  └──────────────────┘  │
└──────────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility (what it owns) | Typical Implementation | Talks to |
|-----------|-------------------------------|------------------------|----------|
| **Auth & Roles** | Identity, login (email/password or magic link, Sign in with Apple), per-event role assignment, authorization checks | Managed auth (Supabase Auth / Clerk / similar). A `event_roles` table holds the role per event. Every API call checks it, with RLS policies or middleware. | Every other component reads it. Nothing writes to it except organizer admin screens. |
| **Organizations & Events** | Tenant (the academy), event lifecycle (draft, CFP open, scheduling, registration open, live, archived), event timezone, registration open/close times | Plain CRUD tables plus a `status` enum. State changes happen only through explicit API actions. | Read by all. Its lifecycle status gates Proposals, Registration and Check-in. |
| **Venue (rooms, tracks)** | Rooms with physical capacity, tracks/categories, the optional time-slot grid | CRUD, scoped to the event. Can be copied from the previous event ("clone event"). | Schedule Builder reads it. |
| **Proposals (CFP) & Review** | Speaker submissions, co-speakers, organizer review status (submitted, accepted, rejected, withdrawn), reviewer notes | CRUD plus a status workflow. Accepting a proposal creates a draft **session** that links back to it. | Writes into Sessions on accept. Notifications tell the speaker the decision. |
| **Schedule Builder & Publishing** | Placing sessions into room + time, conflict detection (room, speaker, attendee), publish/unpublish, schedule version | Organizer UI (desktop-capable web) with a grid. A **DB exclusion constraint** prevents room double-booking. A speaker-overlap query shows warnings. | Reads Venue, Proposals and Sessions. Publishing makes sessions visible to the read API and the cache. |
| **Schedule Read API** | Fast, cacheable, public view of the published schedule (sessions, rooms, speakers, live seat counts) | One "event bundle" JSON endpoint, CDN- or HTTP-cached for a short time. Seat counts come separately or with a short TTL. | Web and iOS read it. Only Publishing and the Registration counters change it. |
| **Personal Agenda** | Bookmarks ("starred" sessions) **separate from** registrations | `agenda_items(user_id, session_id)`. No capacity logic. | The client merges it with the user's registrations to draw "My Schedule". |
| **Registration Engine** | Signup, cancel, waitlist join, auto-promotion, capacity changes, personal time-conflict rule, idempotency | **Transactional DB functions** (`register_for_session`, `cancel_registration`, `set_session_capacity`). Rules are never enforced in client code. | Writes registrations and session counters, and inserts outbox rows. The Read API and Check-in read from it. |
| **Check-in & Attendance** | Recording that a person attended a session, walk-ins, idempotent re-scans, live counts | `check_ins` table with a unique `(session_id, user_id)`. The client sends a UUID for offline retries. Counts come from an aggregate query or a counter. | Reads Registrations for the expected list. Feeds the organizer's live dashboard. |
| **Live Dashboard** | Organizer view of registered, waitlisted and checked-in counts per session in near real time | Start with **polling every 5 to 10 s** of one aggregate endpoint. Move to a realtime channel (e.g. Supabase Broadcast) only if needed. | Reads Check-in and Registration counts. |
| **Notifications** | "You've been promoted from the waitlist", proposal decisions, schedule changes, reminders | A **transactional outbox**: the same DB transaction that changes state inserts a `notifications_outbox` row. A worker or cron sends email and APNs push, then marks the row sent. | Reads the outbox and calls the email provider and APNs. Never called inline from a signup request. |
| **Branding / Theme** | Academy colors, logo, fonts, event hero image | A theme record per org (optionally per event), turned into CSS variables on the web and a theme struct on iOS. | Read by both clients at startup. |

---

## Data Model

Everything below the organization is **scoped by `event_id`**, which makes the app reusable across events. Past events become `archived`. They are never deleted.

```
organizations ─┬─< events ─┬─< rooms
               │           ├─< tracks
               │           ├─< time_slots            (optional grid)
               │           ├─< event_roles >── users  (role per event)
               │           ├─< proposals ─┬─< proposal_speakers >── users
               │           │              └─< proposal_reviews
               │           ├─< sessions ──┬── room_id → rooms
               │           │   (proposal_id nullable)
               │           │              ├─< session_speakers >── users
               │           │              ├─< registrations >── users   (confirmed / waitlisted / cancelled)
               │           │              ├─< check_ins >── users
               │           │              └─< agenda_items >── users   (bookmarks)
               │           └─< notifications_outbox
               └── theme
users ── profiles (display name, bio, headshot, affiliation)
```

### Core tables (key columns only)

| Table | Key columns | Notes |
|-------|-------------|-------|
| `organizations` | id, name, slug, theme_json | There is one row (the academy) today. It keeps the door open for a second academy later at almost no cost. |
| `users` / `profiles` | id (from auth), email, display_name, bio, headshot_url | One account across all events. Speakers and attendees are the same `users`. Role is not a property of the user. |
| `events` | id, org_id, name, slug, **timezone (IANA)**, starts_on, ends_on, status, cfp_opens_at, cfp_closes_at, **registration_opens_at**, registration_closes_at, max_sessions_per_attendee (nullable) | `status` enum: `draft, cfp_open, cfp_closed, scheduling, registration_open, live, archived`. The server compares the open/close times to `now()` and never trusts the client clock. |
| `event_roles` | event_id, user_id, role, unique(event_id, user_id, role) | Roles: `attendee, speaker, organizer, checkin_staff`. A user can hold several (a speaker is also an attendee). Org-wide admins live in a separate `org_admins` table. Attendee role is granted automatically on "join event". |
| `rooms` | id, event_id, name, capacity, location_notes, sort_order | Physical capacity. Session capacity defaults to it. |
| `tracks` | id, event_id, name, color | For filtering and color-coding. Optional per session. |
| `time_slots` | id, event_id, starts_at, ends_at | **Optional.** A grid of standard slots makes the builder UI simpler. Sessions still store their own `starts_at`/`ends_at`, so off-grid sessions (keynotes, 90-min workshops) work. |
| `proposals` | id, event_id, submitted_by, title, abstract, format, requested_duration, track_id, status, decided_by, decided_at | `status`: `draft, submitted, under_review, accepted, rejected, withdrawn`. Speakers see their own proposals only. |
| `proposal_speakers` | proposal_id, user_id (or invited_email), is_primary | Supports co-presenters, including invites to people with no account yet. |
| `proposal_reviews` | proposal_id, reviewer_id, score, comment | Optional in v1. One organizer can simply decide. |
| `sessions` | id, event_id, proposal_id (nullable), title, description, track_id, room_id (nullable until placed), starts_at, ends_at, **time_range tstzrange (generated)**, **capacity**, **confirmed_count**, **waitlist_count**, registration_required (bool), status, version | `status`: `draft, scheduled, published, cancelled`. `proposal_id` is nullable so organizers can create keynotes and breaks directly. **CHECK (confirmed_count <= capacity)** is the safety net against overbooking. |
| `session_speakers` | session_id, user_id | Copied from the proposal's speakers on accept and editable afterwards. |
| `registrations` | id, session_id, user_id, **status**, waitlist_position (or uses created_at), created_at, promoted_at, cancelled_at, idempotency_key | `status`: `confirmed, waitlisted, cancelled`. **Partial unique index** on (session_id, user_id) WHERE status <> 'cancelled', so a person can never hold two active rows for one session. |
| `agenda_items` | user_id, session_id, created_at | Bookmarks for sessions that do not need registration, or for sessions the user is just interested in. Kept separate from `registrations` on purpose. |
| `check_ins` | id, session_id, user_id, checked_in_by, checked_in_at, source (`qr`, `search`, `walk_in`), client_uuid, was_registered | unique(session_id, user_id) makes re-scans harmless. unique(client_uuid) makes offline retries harmless. |
| `notifications_outbox` | id, user_id, kind, payload_json, created_at, sent_at, attempts | Written in the same transaction as the state change it describes. |
| `audit_log` | actor_id, event_id, action, entity, entity_id, before/after, at | Records who force-enrolled, who changed capacity, who moved a session. This is cheap to add early and painful to add later. |

### Constraints that carry the business rules (do these in the DB, not the app)

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. A room can never host two live sessions at once (hard rule)
ALTER TABLE sessions ADD CONSTRAINT no_room_overlap
  EXCLUDE USING gist (room_id WITH =, time_range WITH &&)
  WHERE (room_id IS NOT NULL AND status <> 'cancelled');
-- time_range = tstzrange(starts_at, ends_at, '[)')  -- half-open: back-to-back sessions are OK
-- Violation raises SQLSTATE 23P01 -> builder shows "Room already booked 10:00-11:00 by <title>"

-- 2. Never overbook (safety net under the locking logic)
ALTER TABLE sessions ADD CONSTRAINT not_overbooked CHECK (confirmed_count <= capacity);

-- 3. One active registration per person per session
CREATE UNIQUE INDEX one_active_reg ON registrations (session_id, user_id)
  WHERE status <> 'cancelled';

-- 4. One check-in per person per session
CREATE UNIQUE INDEX one_checkin ON check_ins (session_id, user_id);
```

### Three kinds of conflict detection (each handled differently)

| Conflict | Enforcement | Why |
|----------|-------------|-----|
| **Room double-booked** | **Hard**: exclusion constraint (above) | There is never a valid reason for it, and the database catches races between two organizers. |
| **Speaker in two places at once** | **Soft warning** in the builder: a query joins `session_speakers` to sessions with overlapping `time_range` | Organizers sometimes do this on purpose (a panel plus a talk, or a placeholder). Warn, and allow an override. |
| **Attendee signed up for overlapping sessions** | **Enforced in `register_for_session`**: reject a *confirmed* signup that overlaps another confirmed one. Allow a *waitlist* entry, then handle it at promotion time (see below). | Prevents seat hoarding across parallel tracks. Sched-style apps generally prevent overlapping registrations. Product decision: confirm with the user. |

---

## Signup / Waitlist Concurrency (the critical part)

### The problem

When registration opens, hundreds of people tap "Sign up" at the same time. The naive version is "read the count, check `< capacity`, insert". Two requests both read 29 of 30, both insert, and the session ends up with 31. This is the classic **read-modify-write race** (EnterpriseDB calls it a top Postgres anti-pattern). Waitlist promotion has the same race in reverse: two people cancel at once, and either both promote the same waitlister or the session skips one.

### Recommended pattern: per-session row lock inside one DB function

Every operation that changes a session's seats (signup, cancel, organizer capacity change, organizer force-enroll or remove) goes through a **single transactional function**. Its first step is to lock that session's row. All seat changes for one session then happen **one at a time**, while different sessions still run fully in parallel. At this scale (1,000 people, tens of sessions, each transaction under 10 ms), the per-session queue is invisible to users.

```sql
-- Sketch (Postgres / plpgsql). Runs in ONE transaction.
CREATE FUNCTION register_for_session(p_session uuid, p_user uuid, p_idem text)
RETURNS registrations AS $$
DECLARE s sessions; r registrations;
BEGIN
  -- 1. Serialize all seat changes for this session
  SELECT * INTO s FROM sessions WHERE id = p_session FOR NO KEY UPDATE;

  -- 2. Gate: published, registration window open (server clock), user is an attendee of the event
  -- 3. Idempotency: if an active registration already exists, return it (double-tap / retry safe)
  SELECT * INTO r FROM registrations
    WHERE session_id = p_session AND user_id = p_user AND status <> 'cancelled';
  IF FOUND THEN RETURN r; END IF;

  -- 4. Personal conflict rule: reject if user has a CONFIRMED overlapping session
  --    (join registrations -> sessions on time_range && s.time_range)

  -- 5. Seat or waitlist
  IF s.confirmed_count < s.capacity THEN
    INSERT INTO registrations(..., status) VALUES (..., 'confirmed') RETURNING * INTO r;
    UPDATE sessions SET confirmed_count = confirmed_count + 1 WHERE id = p_session;
  ELSE
    INSERT INTO registrations(..., status) VALUES (..., 'waitlisted') RETURNING * INTO r;
    UPDATE sessions SET waitlist_count = waitlist_count + 1 WHERE id = p_session;
  END IF;
  RETURN r;
END $$ LANGUAGE plpgsql;
```

```sql
-- cancel_registration(p_registration): same lock first, then
--   mark cancelled; if it was 'confirmed': confirmed_count - 1, then PROMOTE:
--   loop: pick the oldest 'waitlisted' row for this session (ORDER BY created_at, id)
--         if that user now has a confirmed overlapping session -> skip (leave waitlisted)
--         else set status='confirmed', promoted_at=now(), confirmed_count + 1,
--              INSERT notifications_outbox('promoted', ...) ; exit loop
-- set_session_capacity(p_session, n): same lock; if raised -> promote up to (n - confirmed_count)
--   waitlisters; if lowered below confirmed_count -> refuse, or require explicit organizer choice
--   (never silently bump confirmed people)
```

**Why this pattern over the alternatives:**

| Approach | Verdict |
|----------|---------|
| Read count in app code, then insert | **Never.** This is the race above. |
| Single conditional `UPDATE sessions SET confirmed_count = confirmed_count + 1 WHERE id=$1 AND confirmed_count < capacity RETURNING` | Correct for "grab a seat", and slightly faster. But waitlist placement, FIFO promotion, conflict checks and idempotency need several statements. Once you need those, the explicit row lock is clearer and just as safe. Fine to use *inside* the function. |
| **`SELECT ... FOR NO KEY UPDATE` on the session row, then logic, in one DB function** | **Recommended.** It serializes per session only, handles signup, cancel, promote and capacity change the same way, and is easy to reason about and test. `NO KEY UPDATE` is the lighter lock Cybertec recommends when you are not changing key columns. |
| `SERIALIZABLE` isolation plus retry | Works, but needs retry loops in every caller and fails in confusing ways under burst load. Unnecessary here. |
| Redis counters / queue / "virtual waiting room" | Built for 100k+ concurrent ticket drops. It adds a second source of truth that can drift. Skip it. |
| Counting `SELECT count(*)` instead of keeping a `confirmed_count` column | Acceptable *only* under the same session lock. The stored counter plus the CHECK constraint gives a DB-level guarantee and cheap reads for seat badges. Keep the counter. Add a nightly or test-time reconciliation query (`counter = count(*)`). |

**Rules that come with this pattern:**

1. **Every seat-changing path goes through these functions.** That includes organizer force-enroll, removing someone, deleting a session and cancelling a session. One side door that updates `registrations` directly breaks the counters.
2. **No HTTP calls or email sends inside the transaction.** Insert into `notifications_outbox`. A worker sends after commit, so a slow email provider can never hold a seat lock.
3. **Idempotency.** The client sends an idempotency key, or relies on the partial unique index. A double-tap or an iOS retry after a timeout must return the same registration, not a duplicate or an error.
4. **The server clock decides "registration is open".** Clients may show a countdown, but the function checks `now() >= events.registration_opens_at`.
5. **Waitlist order is `created_at, id`** (a deterministic tiebreak). Show the user their position as the count of waitlisted rows ahead of them. Do not store a mutable position number that needs renumbering.
6. **Promotion is automatic and immediate** (the user chose this). Optionally add a later "claim within N hours" variant. It needs a scheduled job, so defer it.
7. **Event-wide limits** (e.g. max N sessions per attendee) need a per-user lock as well. Lock in a fixed order (user row, then session row) to avoid deadlocks. Defer unless the academy asks for it.

### Concurrency test (make it a phase deliverable, not an afterthought)

Write an automated test that fires 200 or more parallel signups at a 30-seat session and asserts: exactly 30 confirmed, the rest waitlisted, `confirmed_count = 30`, no duplicates. Then fire 10 parallel cancels and assert that exactly 10 promotions happened in FIFO order. This one test is the main evidence that "no overbooking" holds.

---

## Recommended Project Structure

Assumes a monorepo with a Postgres-backed backend. Folder names change with the stack chosen in STACK.md. The boundaries do not.

```
academy-app/
├── db/                         # Source of truth for business rules
│   ├── migrations/             # Versioned SQL: tables, constraints, RLS, functions
│   ├── functions/              # register_for_session, cancel_registration,
│   │                           #   set_session_capacity, check_in, publish_schedule
│   └── seed/                   # FAKE demo data only (public repo: never real attendees)
├── api/                        # Thin HTTP layer (or edge functions / RPC wrappers)
│   ├── auth/                   # session handling, role checks
│   ├── events/  venue/  proposals/  schedule/  registrations/  checkin/
│   └── workers/                # outbox -> email / APNs push
├── apps/
│   ├── web/                    # Mobile-first web app (attendee, speaker, organizer, staff routes)
│   │   ├── features/           # one folder per domain area, mirrors api/
│   │   └── theme/              # academy branding tokens -> CSS variables
│   └── ios/                    # Swift/SwiftUI app, consumes the same API
├── packages/
│   └── api-contract/           # OpenAPI spec or shared types; iOS models generated from it
└── tests/
    ├── db/                     # constraint + function tests
    └── concurrency/            # parallel signup / cancel / promote tests
```

### Structure Rationale

- **db/ owns the rules.** Two clients (web and iOS) plus organizer tools all hit the same data. If rules live in the database or a single API, every client is correct by construction. Rules duplicated in Swift and TypeScript will drift.
- **api-contract/ is shared.** iOS cannot import TypeScript types. An OpenAPI spec (or a generated schema) keeps the Swift models honest and makes API versioning visible.
- **One feature folder per domain on both sides** keeps the phase boundaries in the roadmap matching the code boundaries.
- **seed/ uses fake data.** The repo is public, and real attendee data must never be committed.

---

## Architectural Patterns

### Pattern 1: Event-scoped multi-tenancy ("tenant = event, inside one org")

**What:** Every domain row carries `event_id`, and every query and authorization check filters by it. Roles are granted per event, not globally.
**When to use:** Always, from the first migration. Adding `event_id` later means a rewrite.
**Trade-offs:** Slightly more verbose queries. In return you get "clone last year's event" (copy rooms, tracks, settings), clean archiving, and the ability to host a second organization later.

### Pattern 2: Database-enforced invariants plus transactional functions

**What:** Hard rules (no room overlap, no overbooking, one registration per person) are DB constraints. Multi-step state changes (signup, cancel, promote, check-in) are single DB functions or transactions.
**When to use:** Whenever a rule must hold under concurrency or across multiple clients.
**Trade-offs:** Logic lives in SQL, which a beginner finds less familiar. Claude writes it well, and it is the most testable layer. The alternative (app-level locks, distributed mutexes) is harder and less safe.

### Pattern 3: Transactional outbox for side effects

**What:** State changes insert a `notifications_outbox` row in the same transaction. A separate worker (cron every 30 to 60 s, or a DB-triggered queue) sends emails and push notifications and marks them sent.
**When to use:** Waitlist promotion, proposal decisions, schedule-change alerts.
**Trade-offs:** Notifications arrive seconds later instead of instantly, which is fine. You never send "You're in!" for a transaction that rolled back, and a dead email provider never blocks signups.

### Pattern 4: Read-optimized published schedule

**What:** Attendees mostly *read* the schedule. Serve one "event bundle" (sessions, rooms, tracks, speakers) as a single cacheable response. Seat counts ride along with a short cache, or come from a separate light endpoint.
**When to use:** From the first attendee-facing phase. It is what keeps the registration-opens burst cheap.
**Trade-offs:** Organizer edits show up after the cache TTL (or purge on publish). The iOS app can store the bundle for offline use at the venue, where Wi-Fi is often poor.

### Pattern 5: Idempotent, offline-tolerant check-in

**What:** The staff device generates a UUID per scan. Check-in is an upsert on `(session_id, user_id)`. Scans queue locally if the network drops and sync later.
**When to use:** The check-in phase. Venue connectivity is unreliable.
**Trade-offs:** Live counts lag while a device is offline. Duplicates are impossible.

### Pattern 6: Poll first, realtime later, for the live dashboard

**What:** The organizer dashboard polls one aggregate endpoint (`per-session: capacity, confirmed, waitlisted, checked_in`) every 5 to 10 s.
**When to use:** v1. Only a handful of organizers watch it, so polling costs almost nothing.
**Trade-offs:** Up to 10 s of lag. If push-style updates are wanted later, Supabase's docs recommend **Broadcast** (trigger plus `realtime.broadcast_changes`) over `postgres_changes` for scale. Plain Postgres Changes has documented limits (a small default connection pool, plus RLS checks per subscriber).

---

## Data Flow

### Request Flow (signup)

```
Attendee taps "Sign up" (web or iOS)
    ↓  POST /sessions/{id}/registrations  {idempotency_key}
API: authenticate → verify attendee role for event
    ↓
DB function register_for_session (ONE transaction)
    lock session row → gates → idempotency → conflict check → confirm OR waitlist → counters
    ↓ commit
API returns {status: confirmed | waitlisted, position?}
    ↓
Client updates My Schedule; seat badge refreshes on next schedule poll / cache expiry
```

### Key Data Flows

1. **Proposal to published session (organizer-driven, one direction):**
   Speaker submits `proposal` → organizer accepts → a draft `session` is created (copies title, abstract and speakers; `room_id` empty) → organizer places it in room + time in the builder (exclusion constraint checks; speaker-overlap warnings shown) → organizer **publishes** → session becomes visible in the Schedule Read API → outbox notifies the speaker. Data flows **proposals → sessions → public schedule**, never backwards. Editing a session does not change the proposal.

2. **Signup and waitlist (attendee-driven):**
   Attendee → Registration Engine → `registrations` plus `sessions` counters → (optional) outbox. Cancel → same engine → promotion of the head of the waitlist → outbox "you're in" → email/push worker → promoted attendee.

3. **Check-in (staff-driven):**
   Staff scans the attendee's QR code (a signed token of user_id + event_id, shown in the attendee's app) or searches by name → `check_in` function → `check_ins` row (idempotent) → the live dashboard aggregate picks it up on the next poll.

4. **Organizer changes after publishing (the dangerous flow):**
   Moving or cancelling a published session, or lowering capacity, goes through functions that (a) take the session lock, (b) re-check room overlap, (c) handle affected registrations explicitly (cancelling a session cancels its registrations and notifies those people; moving it may create attendee conflicts, which are flagged and not silently dropped), and (d) write `audit_log` and outbox rows.

5. **Branding:**
   Org/event theme record → web: CSS variables at load; iOS: theme fetched at launch and cached. A one-way read.

### State ownership

| State | Owner (only writer) | Readers |
|-------|---------------------|---------|
| Seats / registrations / waitlist | Registration Engine functions | Read API, Check-in, Dashboard |
| Session placement (room/time) | Schedule Builder | Read API, Registration Engine (for conflict checks) |
| Proposal status | Proposals module | Schedule Builder |
| Attendance | Check-in function | Dashboard, post-event exports |
| Roles | Organizer admin (Auth & Roles) | Everyone |

---

## Suggested Build Order (dependencies)

```
1 Foundation ──► 2 Event & Venue ──► 3 Sessions + Schedule Builder ──► 4 Browse + Agenda
                                          │                                  │
                                          │                                  ▼
                                          │                       5 Registration Engine (signup/WL)
                                          │                                  │
                                          ▼                                  ▼
                                   6 Proposals (CFP)               7 Check-in + Live counts
                                   (can move earlier if                      │
                                    next event's CFP is soon)                ▼
                                                                 8 Notifications hardening / polish
                                                                             │
                                                                             ▼
                                                                 9 iOS app (same API) → App Store
```

1. **Foundation:** auth, users/profiles, organization, events with status and timezone, `event_roles`, the authorization layer (RLS or middleware), branding tokens, audit log. *Everything depends on identity and event scoping.*
2. **Event & Venue:** rooms, tracks, optional time-slot grid, "clone event".
3. **Sessions + Schedule Builder:** organizers create sessions directly (`proposal_id` nullable), place them in rooms and times, see the room exclusion constraint and speaker warnings, and publish. *This is the core organizer value, and Registration needs placed sessions with capacity.*
4. **Schedule browsing + Personal Agenda:** the cached event bundle, track/room/day filters, and bookmarks. *Low risk. It gives attendees value before signup exists.*
5. **Registration Engine:** signup, cancel, waitlist, auto-promote, capacity changes, the attendee conflict rule, the outbox, **and the concurrency test suite**. *The highest-risk component. Build it on a stable session model and test it hard before the first real registration opening.*
6. **Proposals / CFP:** submission, co-speakers, review, accept → draft session. *Not on the critical path for signup, because sessions do not need proposals. Chronologically, though, the CFP happens months before an event. If the academy's next CFP opens before registration, move this to just after phase 3.*
7. **Check-in + Live Attendance:** attendee QR, staff scan/search, walk-ins, offline queue, polling dashboard. *Depends on registrations (expected list) and runs only during the event, so it comes last among the web features.*
8. **Notifications hardening:** email templates, reminders, schedule-change alerts, exports (CSV of attendance).
9. **iOS app:** consumes the same versioned API and the same `api-contract`. Needs APNs push for promotions, Sign in with Apple if any third-party social login is offered, in-app account deletion, and offline schedule caching. *It comes last because a stable API contract is what prevents rework in Swift. Web phases 1 to 8 harden that contract.*

**Ordering principle:** the data model and constraints (phases 1 to 3) must be right before any client depends on them. Registration is the riskiest logic and gets its own phase with load and concurrency tests. iOS follows the web because both share one backend, and the web is faster to iterate while the API settles.

---

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|--------------------------|
| 200 to 1,000 attendees per event (target) | Single Postgres instance plus the API. No queue, no Redis. Use a **connection pooler** if the API runs on serverless or edge functions. The per-session row lock handles the burst easily. |
| Bursts at registration open (~1,000 users in 1 to 5 min) | Cache the schedule bundle (reads are 10 to 100 times more common than writes). Keep signup transactions short (no external calls). Load-test once with a script before the real opening. |
| Many events / a second organization (future) | Already supported by `event_id` and `org_id` scoping. Add indexes on `(event_id, ...)`. Still a single database. |

### Scaling Priorities

1. **First bottleneck: database connections, not CPU.** Serverless functions opening a connection per request will exhaust Postgres's connection limit during the burst long before locks matter. Use the provider's pooler (transaction mode).
2. **Second bottleneck: uncached schedule reads.** Hundreds of clients refreshing the full schedule to watch seat counts. Fix with the cached bundle plus a light seat-count endpoint.

---

## Anti-Patterns

### Anti-Pattern 1: Capacity check in the client or as a separate read

**What people do:** `if (session.seats_left > 0) insertRegistration()` in app code or a frontend.
**Why it's wrong:** Under concurrency it overbooks, and with two clients (web and iOS) the rule exists twice.
**Do this instead:** One DB function with a session row lock, plus the `CHECK (confirmed_count <= capacity)` safety net.

### Anti-Pattern 2: Treating agenda bookmarks and registrations as the same thing

**What people do:** A single "add to my schedule" table that sometimes means "interested" and sometimes "holds a seat".
**Why it's wrong:** Capacity counts become wrong, and open sessions (no signup needed) get capped by accident.
**Do this instead:** Separate `agenda_items` (no capacity) and `registrations` (capacity, waitlist), merged in the UI. `sessions.registration_required` decides which button a session shows.

### Anti-Pattern 3: Global roles

**What people do:** `users.role = 'speaker'`.
**Why it's wrong:** The same person is a speaker at one event, an attendee at the next and check-in staff at a third. Archived events lose meaning.
**Do this instead:** `event_roles(event_id, user_id, role)`.

### Anti-Pattern 4: Sending email/push inside the signup transaction

**What people do:** Call the email API right after inserting the registration, inside the same request or transaction.
**Why it's wrong:** It holds the session lock for hundreds of milliseconds, queues every other signup behind it, and sends "you're in" for rolled-back transactions.
**Do this instead:** Use the outbox table and an async worker.

### Anti-Pattern 5: Storing local times without a timezone

**What people do:** Store "10:00" or naive timestamps and render them in the device's timezone.
**Why it's wrong:** A traveling attendee's phone shows the wrong session times, and overlap math breaks across DST.
**Do this instead:** `timestamptz` everywhere, plus `events.timezone`. Always render in the **event's** timezone.

### Anti-Pattern 6: Hard-deleting sessions, users or events

**What people do:** `DELETE FROM sessions` when cancelled. Delete accounts outright.
**Why it's wrong:** It breaks registrations, check-in history and archived events. Cancelled sessions vanish without notice to registrants.
**Do this instead:** Use status `cancelled` (through the cancel function, which notifies registrants). For account deletion (required in-app by App Store rules for apps with account creation), anonymize the profile and keep aggregate attendance rows.

### Anti-Pattern 7: Separate backends or diverging logic for web and iOS

**What people do:** Build the web app with server-side data access baked into page code, then invent a separate API for iOS.
**Why it's wrong:** Two implementations of the signup rules means overbooking in one of them.
**Do this instead:** From day one, the web app calls the same API (or the same DB functions) that iOS will call. Version the API (`/v1`), because old iOS builds stay installed for months.

---

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| Auth provider | Managed auth with JWT. The API verifies the token, then looks up `event_roles`. | Must support **Sign in with Apple** on iOS if Google or other social login is offered (App Store guideline 4.8). Email magic link is the lowest-friction option for attendees. |
| Email (transactional) | Outbox worker → provider API (Resend, Postmark, SES, etc.) | Promotion emails are time-sensitive. Monitor failed sends. |
| APNs (iOS push) | Outbox worker → APNs (directly or through a push service) | A device token table `(user_id, token, platform)`. Phase 9 only. |
| Object storage | Signed upload URLs for headshots and logos | Public-read for published speaker photos only. |
| Calendar export | `.ics` per user (personal agenda) or per event | Cheap differentiator. Generated on read. No integration needed. |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| Clients ↔ API | HTTPS JSON, versioned, idempotency keys on writes | The same contract for web and iOS. |
| API ↔ Registration Engine | Direct DB function call (RPC) | The only path that changes seats. |
| Proposals → Sessions | Direct call on accept (creates a draft session) | One direction. Sessions never write back to proposals. |
| Schedule Builder ↔ Registration Engine | The builder's move/cancel/capacity actions call engine functions | Prevents the builder from bypassing seat logic. |
| Any module → Notifications | Insert into the outbox table inside the caller's transaction | An async worker consumes it. |
| Check-in → Dashboard | Shared tables. The dashboard reads an aggregate query or view. | Polling in v1. |

### If the stack is not Postgres

- **Cloudflare D1 / SQLite:** There are no row locks or exclusion constraints. Writes are serialized per database, so one batch or transaction doing a conditional `UPDATE ... WHERE confirmed_count < capacity` plus the insert is still safe. The room-overlap check becomes an explicit query inside the same write, and live updates would need Durable Objects. Workable, but you hand-build more. (LOW confidence: verify against current D1 transaction semantics if that stack is chosen.)
- **Firebase / Firestore:** Needs Firestore transactions for every seat change. There are no relational constraints, and conflict queries across sessions are awkward. Not recommended for this domain.

---

## Open Questions / Product Decisions for the Roadmap

1. **Attendee overlap rule:** block confirmed overlaps (recommended) or only warn?
2. **Promotion when the waitlister now has a conflict:** skip them (recommended), or auto-swap and drop their other session (surprising, so avoid)?
3. **Walk-ins at full sessions:** allow check-in with `was_registered=false` (recommended, since the room is physical), or block?
4. **No-show release:** free seats from people not checked in N minutes after start? This needs a scheduled job. Defer.
5. **Per-attendee session limit across the event:** needed for fairness at registration open? It needs per-user locking. Defer unless requested.

---

## Sources

- PostgreSQL docs: btree_gist / GiST exclusion constraints. https://www.postgresql.org/docs/current/btree-gist.html (HIGH)
- PostgreSQL docs: application-level consistency and explicit locking. https://www.postgresql.org/docs/11/applevel-consistency.html (HIGH)
- Cybertec on using `FOR NO KEY UPDATE` instead of `FOR UPDATE`. https://www.cybertec-postgresql.com/en/?p=128447 (MEDIUM)
- EnterpriseDB: PostgreSQL anti-patterns, read-modify-write cycles. https://enterprisedb.com/blog/postgresql-anti-patterns-read-modify-write-cycles (MEDIUM)
- Prisma: race conditions in serverless apps. https://www.prisma.io/blog/race-conditions-in-serverless-apps (MEDIUM)
- Preventing double bookings with exclusion constraints, including half-open ranges and SQLSTATE 23P01. https://dev.to/ripazocom/preventing-double-bookings-with-postgresql-exclusion-constraints-5efn (MEDIUM)
- Better Stack: temporal constraints in PostgreSQL 18 (`WITHOUT OVERLAPS`). https://betterstack.com/community/guides/databases/postgres-temporal-constraints/ (MEDIUM)
- Supabase Realtime: benchmarks, migrating from Postgres Changes to Broadcast, and architecture. https://supabase.com/docs/guides/realtime/benchmarks, https://supabase.com/docs/guides/realtime/migrate-from-postgres-changes, https://supabase.com/docs/guides/realtime/architecture (HIGH for Supabase behavior)
- Sched: session registration, capacity labels, waitlists, force enroll, freeze/pin. https://support.sched.com/knowledge/session-registration, https://sched.com/guide/session-registration/, https://www.sched.co/insightful-attendance-management (MEDIUM, used for the reference-product feature model)
- App Store Review Guidelines 4.8 (Sign in with Apple) and 5.1.1(v) (in-app account deletion): training knowledge, not re-fetched this session (MEDIUM; verify before the iOS phase)

---
*Architecture research for: multi-track conference/symposium organizer (web + iOS, shared backend)*
*Researched: 2026-12-29*
