# Requirements: Academy App

**Defined:** 2026-12-29
**Core Value:** Attendees can sign up for the sessions they want and show up knowing where to go, and organizers can run the whole event from one place without paying for Sched.

## v1 Requirements

### Foundation & Accounts

- [x] **PLAT-01**: Developer can run the web app, API and shared code from one monorepo with a documented dev setup
- [x] **PLAT-02**: Repo blocks secrets and attendee data from being committed (gitignore rules, push protection, secret scan), and seed data is fake only
- [x] **PLAT-03**: The data layer (D1 or Postgres) is chosen by a spike that proves exactly-N-confirmed signup under 200 parallel requests, FIFO promotion with conflict-skip, and room-overlap rejection; the decision is recorded in PROJECT.md
- [ ] **AUTH-01**: User can create an account with their email and sign in with a one-time email code
- [ ] **AUTH-02**: User stays signed in across browser and app restarts
- [ ] **AUTH-03**: User can sign out from any screen
- [ ] **AUTH-04**: User can delete their account from inside the app; their seats are freed, waitlists promote, and attendance history is anonymized
- [ ] **AUTH-05**: Roles are assigned per event (attendee, speaker, organizer, check-in staff), and the server rejects actions outside a user's role
- [ ] **AUTH-06**: Organizer can look up an attendee and resend their sign-in code

### Events & Venue

- [ ] **EVENT-01**: Organizer can create an event with name, dates, IANA timezone, registration open/close times, and academy branding
- [ ] **EVENT-02**: All times display in the event's timezone regardless of the viewer's device timezone
- [ ] **EVENT-03**: Organizer can create new events over time; past events stay archived and viewable
- [ ] **VENUE-01**: Organizer can define rooms with a name and seat capacity
- [ ] **VENUE-02**: Organizer can define tracks and time slots for the event

### Sessions & Speakers

- [ ] **SESS-01**: Organizer can create a session with title, description, track, room, start/end time and capacity
- [ ] **SESS-02**: Organizer can mark a session as all-attendee (e.g. keynote, lunch) so it appears on every agenda with no signup
- [ ] **SESS-03**: Organizer can invite a speaker by email and assign them to one or more sessions
- [ ] **SESS-04**: Speaker can see their assigned sessions with room and time, and edit their own bio
- [ ] **SESS-05**: Organizer can edit or cancel a session after publishing, and the change flows to registrants (see NOTIF-02)

### Schedule Builder

- [ ] **SCHED-01**: Organizer can place sessions into rooms and time slots from a schedule-builder screen
- [ ] **SCHED-02**: The system rejects two sessions in the same room at overlapping times
- [ ] **SCHED-03**: The builder warns when a speaker is double-booked or a room's capacity is below its signup count
- [ ] **SCHED-04**: Organizer can keep the schedule in draft and publish it; attendees see only published sessions
- [ ] **SCHED-05**: Organizer cannot lower a session's capacity below its confirmed count without choosing who moves to the waitlist

### Attendee Schedule & Agenda

- [ ] **AGENDA-01**: Attendee can browse the schedule as a list grouped by time slot
- [ ] **AGENDA-02**: Attendee can filter the schedule by track and search by title or speaker
- [ ] **AGENDA-03**: Attendee can open a session page showing description, speakers, room, time, and seats left / Full / Waitlist
- [ ] **AGENDA-04**: Attendee has a personal agenda of their sessions with a now/next view
- [ ] **AGENDA-05**: Attendee can read their agenda with no connection after it has loaded once

### Registration & Waitlist

- [ ] **REG-01**: Attendee can sign up for a session, and the seat count never exceeds capacity even with many simultaneous signups
- [ ] **REG-02**: Signup is blocked when it overlaps a session the attendee is confirmed in (organizer can enable double-booking per event)
- [ ] **REG-03**: Signup opens at the event's registration-open time, enforced by the server clock
- [ ] **REG-04**: When a session is full, attendee joins a waitlist and sees their position
- [ ] **REG-05**: Attendee can cancel their signup, and the next eligible waitlisted person is promoted in the same step, first come first served
- [ ] **REG-06**: Promotion skips waitlisted people who now have a time conflict
- [ ] **REG-07**: Promotion also runs when capacity is raised, an attendee deletes their account, or an organizer removes someone
- [ ] **REG-08**: Automatic promotion stops a configurable number of minutes before a session starts
- [ ] **REG-09**: Repeating a signup request (double tap, retry) never creates a second registration
- [ ] **REG-10**: Organizer can add or remove an attendee from a session manually

### Check-in & Live Attendance

- [ ] **CHK-01**: Attendee has a personal QR ticket for each session they are registered in
- [ ] **CHK-02**: Check-in staff can scan an attendee's QR code with the device camera to check them in to a session
- [ ] **CHK-03**: Check-in staff can search a session roster by name, tap to check in, and undo
- [ ] **CHK-04**: Check-in staff can add a walk-up attendee who was not registered, flagged as such
- [ ] **CHK-05**: Checking in the same person twice never double-counts
- [ ] **CHK-06**: Check-ins made without a connection are saved and sync later without duplicates
- [ ] **CHK-07**: Organizer sees live attendance per session (checked in vs registered vs capacity), refreshed every few seconds
- [ ] **CHK-08**: Organizer can export registrations and attendance as CSV

### Notifications

- [ ] **NOTIF-01**: Attendee gets an email when they are promoted off a waitlist
- [ ] **NOTIF-02**: Registrants get an email when a session's room, time or status changes after publishing, and the organizer sees how many attendees are affected
- [ ] **NOTIF-03**: Speaker gets an email invitation and a confirmation when assigned to a session
- [ ] **NOTIF-04**: Emails send from the academy's own domain with SPF/DKIM set up and work at registration-day volume

### Event Readiness

- [ ] **READY-01**: A load test of about 1,000 users signing up within a minute passes against production with no oversold session
- [ ] **READY-02**: A full dry run with fake data covers signup, waitlist, schedule change, and check-in, and a staff runbook plus paper-roster fallback exist

### iOS App

- [ ] **IOS-01**: The app is installable on iPhone from the App Store using the same accounts and data as the web app
- [ ] **IOS-02**: iOS app offers native value beyond the website: offline agenda, QR ticket, camera scanner, and push notifications
- [ ] **IOS-03**: Attendee gets a push notification on waitlist promotion and session changes
- [ ] **IOS-04**: App meets App Store requirements: in-app account deletion, a reviewer demo account with a sample event, privacy policy and labels

## v2 Requirements

### Speaker Proposals

- **PROP-01**: Speaker can submit a session proposal during an open call for proposals
- **PROP-02**: Organizer can review proposals with a score and comment, and accept, reject or hold them
- **PROP-03**: Organizer can release held decisions to speakers in bulk, and speakers confirm with an email link
- **PROP-04**: Accepting a proposal creates a draft session

### Later Improvements

- **LATER-01**: Attendee can add their agenda to a phone calendar
- **LATER-02**: Organizer can clone a past event as a template
- **LATER-03**: Door-release of no-show seats, and a claim-within-N-minutes waitlist mode near start time
- **LATER-04**: Per-attendee limit on the number of sessions
- **LATER-05**: Drag-and-drop schedule grid
- **LATER-06**: Attendance certificates or credit tracking, if the academy needs them
- **LATER-07**: Live organizer dashboard over WebSockets instead of polling

## Out of Scope

| Feature | Reason |
|---------|--------|
| Payments and paid tickets | Registration is free |
| Attendee chat, networking, social feed | Minors may attend; adds moderation and privacy risk |
| Public attendee directory | Privacy |
| Social login (Google, etc.) | Would force Sign in with Apple; email codes are enough |
| Android native app | iOS app plus the web app covers Android |
| Overbooking sessions | Classroom fire-code capacity |
| Automatic schedule generation | Organizers place sessions themselves |
| Streaming, polls, sponsors, gamification | Not part of the academy's need |
| Multi-tenant SaaS for other organizations | One academy; keep it simple |

## Open Policy Questions (defaults applied until the academy answers)

- **Minors under 13:** assumed 13 and up. Confirm with the academy before accounts ship (PLAT / AUTH).
- **Walk-ins at full sessions:** allowed, flagged, staff's call.
- **Deleted speaker with an accepted session:** session stays, speaker name becomes organizer-editable text.
- **Account ownership:** Cloudflare and Apple accounts should be the academy's, not personal.

## Traceability

Which phases cover which requirements. Updated by the roadmapper.

| Requirement | Phase | Status |
|-------------|-------|--------|
| PLAT-01 | Phase 1 | Complete |
| PLAT-02 | Phase 1 | Complete |
| PLAT-03 | Phase 1 | Complete |
| AUTH-01 | Phase 2 | Pending |
| AUTH-02 | Phase 2 | Pending |
| AUTH-03 | Phase 2 | Pending |
| AUTH-04 | Phase 7 | Pending |
| AUTH-05 | Phase 2 | Pending |
| AUTH-06 | Phase 9 | Pending |
| EVENT-01 | Phase 2 | Pending |
| EVENT-02 | Phase 2 | Pending |
| EVENT-03 | Phase 2 | Pending |
| VENUE-01 | Phase 3 | Pending |
| VENUE-02 | Phase 3 | Pending |
| SESS-01 | Phase 3 | Pending |
| SESS-02 | Phase 3 | Pending |
| SESS-03 | Phase 3 | Pending |
| SESS-04 | Phase 3 | Pending |
| SESS-05 | Phase 8 | Pending |
| SCHED-01 | Phase 4 | Pending |
| SCHED-02 | Phase 4 | Pending |
| SCHED-03 | Phase 4 | Pending |
| SCHED-04 | Phase 4 | Pending |
| SCHED-05 | Phase 7 | Pending |
| AGENDA-01 | Phase 5 | Pending |
| AGENDA-02 | Phase 5 | Pending |
| AGENDA-03 | Phase 5 | Pending |
| AGENDA-04 | Phase 5 | Pending |
| AGENDA-05 | Phase 5 | Pending |
| REG-01 | Phase 6 | Pending |
| REG-02 | Phase 6 | Pending |
| REG-03 | Phase 6 | Pending |
| REG-04 | Phase 7 | Pending |
| REG-05 | Phase 7 | Pending |
| REG-06 | Phase 7 | Pending |
| REG-07 | Phase 7 | Pending |
| REG-08 | Phase 7 | Pending |
| REG-09 | Phase 6 | Pending |
| REG-10 | Phase 7 | Pending |
| CHK-01 | Phase 9 | Pending |
| CHK-02 | Phase 9 | Pending |
| CHK-03 | Phase 9 | Pending |
| CHK-04 | Phase 9 | Pending |
| CHK-05 | Phase 9 | Pending |
| CHK-06 | Phase 9 | Pending |
| CHK-07 | Phase 9 | Pending |
| CHK-08 | Phase 9 | Pending |
| NOTIF-01 | Phase 7 | Pending |
| NOTIF-02 | Phase 8 | Pending |
| NOTIF-03 | Phase 3 | Pending |
| NOTIF-04 | Phase 8 | Pending |
| READY-01 | Phase 10 | Pending |
| READY-02 | Phase 10 | Pending |
| IOS-01 | Phase 11 | Pending |
| IOS-02 | Phase 11 | Pending |
| IOS-03 | Phase 11 | Pending |
| IOS-04 | Phase 11 | Pending |

**Coverage:**
- v1 requirements: 57 total
- Mapped to phases: 57
- Unmapped: 0 ✓

---
*Requirements defined: 2026-12-29*
*Last updated: 2026-12-29 after roadmap creation (traceability filled)*
