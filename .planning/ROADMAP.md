# Roadmap: Academy App

## Overview

The build starts by settling the riskiest technical question: whether Cloudflare D1 can guarantee correct seat counts under a signup burst, or whether the project needs Postgres. It does this inside a clean, secret-safe monorepo. From there it moves along the dependency chain one usable slice at a time. Organizers sign in and create a branded event. They add rooms, sessions and speakers, then place and publish a conflict-free schedule. Attendees browse it and build an agenda. Attendees sign up with exact capacity. Waitlists promote automatically. Schedule changes reach the people affected. Staff check people in while organizers watch live counts. A load test and a full dry run then prove the system is ready for a real event, and the same Expo codebase finally ships to the App Store as a native iOS app. Speaker proposals (CFP) are v2. Organizers create sessions directly in v1.

## Phases

**Phase Numbering:**

- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [ ] **Phase 1: Foundation and Data-Layer Spike** - Secret-safe monorepo, plus a concurrency spike that settles D1 vs Postgres
- [ ] **Phase 2: Accounts, Roles and Events** - Email-code sign-in, per-event roles, and branded events with timezones and archives
- [ ] **Phase 3: Venue, Sessions and Speakers** - Rooms, tracks, time slots, organizer-created sessions, and invited speakers
- [ ] **Phase 4: Schedule Builder and Publishing** - Place sessions into rooms and slots with conflict checks, then publish
- [ ] **Phase 5: Attendee Schedule and Agenda** - Browse, filter and search the published schedule, and keep an offline personal agenda
- [ ] **Phase 6: Session Signup** - Atomic, idempotent, conflict-aware signup that opens on the server clock
- [ ] **Phase 7: Waitlist and Auto-Promotion** - FIFO waitlist that promotes on every freed seat, plus account deletion and organizer overrides
- [ ] **Phase 8: Schedule Changes and Email Delivery** - Post-publish edits and cancellations reach registrants by email from the academy's domain
- [ ] **Phase 9: Check-in and Live Attendance** - QR tickets, staff scanning and roster check-in, offline sync, live counts, and CSV export
- [ ] **Phase 10: Event Readiness** - Production load test, full dry run, staff runbook and paper fallback
- [ ] **Phase 11: iOS App and App Store** - Native iOS build with offline agenda, QR, scanner and push, approved on the App Store

## Phase Details

### Phase 1: Foundation and Data-Layer Spike

**Goal**: The project has a safe, runnable codebase and a proven data layer that can guarantee exact seat counts, FIFO promotion and room-conflict rejection
**Mode:** mvp
**Depends on**: Nothing (first phase)
**Requirements**: PLAT-01, PLAT-02, PLAT-03
**Success Criteria** (what must be TRUE):

  1. Developer can clone the repo, follow the documented setup, and run the web app, API and shared package locally from one monorepo, with the Worker serving the web build
  2. Trying to commit a `.env`, `.dev.vars`, `*.p8` or CSV/SQL dump is blocked by gitignore rules and secret scanning, GitHub push protection is on, and the only seed data is clearly fake
  3. A concurrency test that fires 200 parallel signups at a 30-seat session confirms exactly 30 and waitlists the rest, then 10 parallel cancels produce 10 FIFO promotions that skip a waitlister with a time conflict
  4. Inserting two sessions into the same room at overlapping times is rejected by the data layer
  5. The D1-vs-Postgres decision, with test evidence, is recorded in PROJECT.md Key Decisions (fallbacks in order: per-event Durable Object on D1, then Postgres via Hyperdrive)

**Plans**: 8 plans

Plans:
**Wave 1**

- [x] 01-01-PLAN.md (wave 1) — Cloudflare login, then the walking skeleton: monorepo, page, API and D1 signup running locally

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 01-02-PLAN.md (wave 2) — Secret guard: commit hook, CI scan, push protection, fake-seed test

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 01-03-PLAN.md (wave 3) — Apply migrations to deployed D1 and deploy the skeleton

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 01-04-PLAN.md (wave 4) — 200-person signup burst, waitlist view and room-overlap rejection

**Wave 5** *(blocked on Wave 4 completion)*

- [x] 01-05-PLAN.md (wave 5) — Cancel, FIFO promotion with conflict-skip, mixed-race proof

**Wave 6** *(blocked on Wave 5 completion)*

- [x] 01-06-PLAN.md (wave 6) — Repeated runs against deployed D1, a computed verdict (PASS, FAIL or INCONCLUSIVE), spike routes closed

**Wave 7** *(blocked on Wave 6 completion)*

- [x] 01-07-PLAN.md (wave 7) — Record the decision, remove spike routes, correct outdated notes

**Wave 8** *(blocked on Wave 7 completion)*

- [x] 01-08-PLAN.md (wave 8) — README, fresh-clone proof, user review, approved push and CI

**Research flag**: yes (D1 batch atomicity, triggers, CHECK enforcement, read-after-write consistency; Better Auth on D1 via Drizzle; Expo web from Worker assets)

### Phase 2: Accounts, Roles and Events

**Goal**: People can create accounts and sign in with an email code, and organizers can create branded, timezone-correct events that are archived when they end
**Mode:** mvp
**Depends on**: Phase 1
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-05, EVENT-01, EVENT-02, EVENT-03
**Success Criteria** (what must be TRUE):

  1. A new user can enter their email, receive a one-time code, sign in, stay signed in after closing and reopening the browser, and sign out from any screen
  2. An organizer can create an event with name, dates, IANA timezone, registration open/close times and academy branding, and the app shows the academy's look rather than a generic theme
  3. Event times show in the event's timezone even when the viewer's device is set to another zone (including Arizona, and on a DST-change day)
  4. An organizer can create a second event while the first moves to an archive that is still viewable
  5. A user with the attendee role who tries an organizer or check-in action is refused by the server, and roles assigned in one event do not carry over to another

**Plans**: TBD
**UI hint**: yes

### Phase 3: Venue, Sessions and Speakers

**Goal**: Organizers can set up an event's rooms, tracks and time slots and create sessions with assigned speakers, without any proposal process
**Mode:** mvp
**Depends on**: Phase 2
**Requirements**: VENUE-01, VENUE-02, SESS-01, SESS-02, SESS-03, SESS-04, NOTIF-03
**Success Criteria** (what must be TRUE):

  1. Organizer can define rooms with seat capacity, and tracks and time slots for the event
  2. Organizer can create a session with title, description, track, room, start/end time and capacity, and can mark sessions like a keynote or lunch as all-attendee with no signup
  3. Organizer can invite a speaker by email and assign them to one or more sessions, and the speaker receives an invitation email and an assignment confirmation
  4. A signed-in speaker sees their assigned sessions with room and time and can edit their own bio

**Plans**: TBD
**UI hint**: yes

### Phase 4: Schedule Builder and Publishing

**Goal**: Organizers can build a conflict-free room-by-time schedule as a draft and publish it when ready
**Mode:** mvp
**Depends on**: Phase 3
**Requirements**: SCHED-01, SCHED-02, SCHED-03, SCHED-04
**Planning note** (Phase 1 review, WR-02): The user must decide what happens when changing a session would give one person two seats at the same time. Do this before building session editing; it also applies to Phase 8. The database rechecks the room, but not the people. Two ways it happens:

  - Move: a person has seats in back-to-back sessions A and B, and A's end time moves into B. They are confirmed in both
  - Restore: a person has a seat in A, A is cancelled, they sign up for B at the same time, and A is published again. They are confirmed in both

  Options: refuse the change, or allow it and tell the affected people. Then put every session change in one engine function that finds the affected people in the same batch, never a plain `UPDATE sessions`. Until then `publishSession` refuses a cancelled session. Publish drafts only through `publishSession`, which gives free seats to the waitlist first

**Success Criteria** (what must be TRUE):

  1. Organizer can place sessions into rooms and time slots from a schedule-builder screen
  2. Placing a session in a room that already has a session at an overlapping time is refused with a clear message
  3. The builder warns when a speaker is double-booked, or when a room's capacity is below a session's signup count
  4. Sessions stay hidden from attendees while the schedule is in draft, and appear once the organizer publishes

**Plans**: TBD
**UI hint**: yes
**Research flag**: light (only if a drag-and-drop grid is attempted; form-based placement is the v1 default)

### Phase 5: Attendee Schedule and Agenda

**Goal**: Attendees can find sessions across parallel tracks and keep a personal agenda they can read even without a connection
**Mode:** mvp
**Depends on**: Phase 4
**Requirements**: AGENDA-01, AGENDA-02, AGENDA-03, AGENDA-04, AGENDA-05
**Success Criteria** (what must be TRUE):

  1. Attendee can browse the published schedule on a phone as a list grouped by time slot, filter by track, and search by title or speaker
  2. Attendee can open a session page showing description, speakers, room, time, and a seat label of "X left", "Full" or "Waitlist"
  3. Attendee has a personal agenda with a now/next view that shows where to go next, including all-attendee sessions
  4. After loading their agenda once, an attendee in airplane mode can still open and read it

**Plans**: TBD
**UI hint**: yes

### Phase 6: Session Signup

**Goal**: Attendees can sign up for sessions with seat counts that are always exact, even when registration opens and everyone taps at once
**Mode:** mvp
**Depends on**: Phase 5
**Requirements**: REG-01, REG-02, REG-03, REG-09
**Planning note** (Phase 1 review, IN-04): The demo page loads its state once, so someone promoted while it is open keeps seeing their old waitlist number. Refetch on focus and on a timer, with react-query as the stack notes plan
**Success Criteria** (what must be TRUE):

  1. Attendee can sign up for a session from its page, see it added to their agenda, and the confirmed count never exceeds capacity under many simultaneous signups
  2. Signing up for a session that overlaps one the attendee is already confirmed in is blocked with an explanation, unless the organizer has turned on double-booking for the event
  3. Signup buttons stay closed until the event's registration-open time as judged by the server clock, even if a device clock is set ahead
  4. Double-tapping signup or retrying after a dropped connection never creates a second registration

**Plans**: TBD
**UI hint**: yes
**Research flag**: yes (single-statement SQLite signup vs Durable Object engine, per the Phase 1 decision)

### Phase 7: Waitlist and Auto-Promotion

**Goal**: Full sessions have a fair, automatic waitlist, and every freed seat goes to the next eligible person, who is told by email
**Mode:** mvp
**Depends on**: Phase 6
**Requirements**: REG-04, REG-05, REG-06, REG-07, REG-08, REG-10, SCHED-05, AUTH-04, NOTIF-01
**Planning note**: Fix the stranded-seat gap: a skipped waitlister is not offered the free seat after their conflict clears. See Blockers/Concerns in STATE.md. From the Phase 1 review:

  - IN-02: cancel names the person and session, not the registration. In the order sign up, cancel, sign up again, a late copy of the first cancel removes the new signup. Accept an optional `registrationId` in `cancel`, match on it, and return that id in the session view
  - IN-03: a waitlisted person with a seat elsewhere at the same time sees "You are number 1 on the waitlist" but will be skipped. Return a `hasConflict` value with the position and explain it on the page
  - WR-01: deleting a registration gives the seat back but promotes nobody. Account deletion must cancel through the engine first

**Success Criteria** (what must be TRUE):

  1. When a session is full, an attendee joins the waitlist and sees their position. When someone cancels, the first eligible waitlister is promoted in the same step and receives an email
  2. Promotion skips a waitlisted person who now has a time conflict, and stops a configurable number of minutes before the session starts
  3. Promotion also happens when an organizer raises capacity, removes an attendee, or an attendee deletes their account. An organizer cannot lower capacity below the confirmed count without choosing who moves to the waitlist
  4. Organizer can manually add or remove an attendee from a session
  5. An attendee can delete their account from inside the app. Their seats are freed, waitlists promote, and their attendance history is anonymized

**Plans**: TBD
**UI hint**: yes

### Phase 8: Schedule Changes and Email Delivery

**Goal**: When a published session moves, changes or is cancelled, every registrant finds out, and emails arrive reliably from the academy's own domain
**Mode:** mvp
**Depends on**: Phase 7
**Requirements**: SESS-05, NOTIF-02, NOTIF-04
**Success Criteria** (what must be TRUE):

  1. Organizer can edit a published session's room, time or details, or cancel it, and sees how many attendees are affected before saving
  2. Every registrant of a changed or cancelled session gets an email describing the change, and cancelling a session frees its seats through the registration engine
  3. Sign-in codes and notification emails send from the academy's domain with SPF/DKIM (and DMARC) passing, and land in the inbox at Gmail, Outlook and iCloud
  4. A burst of emails at registration-day volume sends without hitting provider limits or dropping messages

**Plans**: TBD
**UI hint**: yes

### Phase 9: Check-in and Live Attendance

**Goal**: Check-in staff can record who actually came to each session, even with bad venue Wi-Fi, and organizers can watch attendance live and export it
**Mode:** mvp
**Depends on**: Phase 7
**Requirements**: CHK-01, CHK-02, CHK-03, CHK-04, CHK-05, CHK-06, CHK-07, CHK-08, AUTH-06
**Success Criteria** (what must be TRUE):

  1. Attendee can show a personal QR ticket for each registered session, and check-in staff can scan it with the device camera to check them in
  2. Check-in staff can search a session roster by name, tap to check someone in, undo it, and add a flagged walk-up attendee. Checking the same person in twice counts once
  3. Check-ins made with no connection are saved on the device and sync later without duplicates
  4. Organizer sees checked-in vs registered vs capacity for every session, refreshing every few seconds, and can download registrations and attendance as CSV
  5. Organizer can look up an attendee who cannot sign in and resend their sign-in code

**Plans**: TBD
**UI hint**: yes
**Research flag**: light (offline check-in queue on Expo web vs native)

### Phase 10: Event Readiness

**Goal**: The academy can trust the system on registration day and event day, with proof under real load and a fallback if anything fails
**Mode:** mvp
**Depends on**: Phase 8, Phase 9
**Requirements**: READY-01, READY-02
**Success Criteria** (what must be TRUE):

  1. A load test of about 1,000 users signing up within one minute against production finishes with no oversold session, and a counter reconciliation query shows seat counts match registrations
  2. A full dry run with fake data walks through signup, waitlist promotion, a schedule change and check-in, including throttled-network and airplane-mode checks, with no blocking defects
  3. Staff have a written runbook and a printable paper roster for each session as a fallback
  4. Workers Paid is confirmed active and a full-history secret scan of the public repo comes back clean

**Plans**: TBD

### Phase 11: iOS App and App Store

**Goal**: Attendees and staff can install a real iOS app from the App Store that uses the same accounts and data and offers native value beyond the website
**Mode:** mvp
**Depends on**: Phase 10
**Requirements**: IOS-01, IOS-02, IOS-03, IOS-04
**Success Criteria** (what must be TRUE):

  1. A user can install the app from the App Store and sign in with the same account to see the same events, agenda and registrations as on the web
  2. The iOS app works with no connection for the agenda and QR ticket, and staff can scan QR codes with the native camera
  3. After granting permission in context, an attendee receives a push notification when promoted off a waitlist or when a registered session changes
  4. The app passes App Store review: in-app account deletion works, a reviewer demo account opens a populated sample event, and the privacy policy and labels are published

**Plans**: TBD
**UI hint**: yes
**Research flag**: yes (current App Store guideline wording, privacy manifests, EAS Submit, Expo push credentials)

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11
(Phases 8 and 9 both depend only on Phase 7 and could run in either order.)

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation and Data-Layer Spike | 8/8 | Awaiting verification | - |
| 2. Accounts, Roles and Events | 0/TBD | Not started | - |
| 3. Venue, Sessions and Speakers | 0/TBD | Not started | - |
| 4. Schedule Builder and Publishing | 0/TBD | Not started | - |
| 5. Attendee Schedule and Agenda | 0/TBD | Not started | - |
| 6. Session Signup | 0/TBD | Not started | - |
| 7. Waitlist and Auto-Promotion | 0/TBD | Not started | - |
| 8. Schedule Changes and Email Delivery | 0/TBD | Not started | - |
| 9. Check-in and Live Attendance | 0/TBD | Not started | - |
| 10. Event Readiness | 0/TBD | Not started | - |
| 11. iOS App and App Store | 0/TBD | Not started | - |
