# Academy App

## What This Is

A conference and symposium organizer for the academy: one large event with many sessions running in different rooms at the same time (e.g. an investment planning class in one room, a church history talk in another). Organizers create sessions, invite speakers and build a room-and-time schedule, and attendees create their own accounts, sign up for sessions, and build a personal agenda. Delivered as a web app and a real iOS App Store app.

## Core Value

Attendees can sign up for the sessions they want and show up knowing where to go, and organizers can run the whole event from one place without paying for Sched.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] Accounts and login for four roles: attendees, speakers, organizers/admins, check-in staff
- [ ] Reusable events: organizers create a new event each time, past events stay archived
- [ ] Organizer-created sessions with invited speakers (the academy mostly assigns or invites its speakers)
- [ ] Schedule builder: place accepted sessions into rooms and time slots, with conflict detection
- [ ] Attendee schedule browsing across parallel tracks, with a personal agenda
- [ ] Session signup for attendees with capacity limits
- [ ] Waitlist for full sessions, auto-promoting the next person when a spot opens
- [ ] Check-in staff record attendance per session
- [ ] Organizer view of live attendance counts per session
- [ ] Academy branding (look and feel is the academy's own, not generic)
- [ ] Mobile-first web app, then a native iOS app on the App Store

### Out of Scope

- Open speaker proposals and review in v1 — speakers are mostly invited; deferred to v2
- Paid tickets and checkout — registration is free; revisit if the academy ever charges
- Android native app — iOS first because the Apple developer account is the stated plan; web covers Android

## Context

- The academy is a school that runs large multi-track events (symposiums) with speakers, proposals, and many simultaneous sessions.
- They used Sched at the last event. It was very expensive for the academy and not customized for them (branding, data control).
- Typical event size is 200 to 1,000 attendees, so popular sessions will fill and signup traffic may spike when registration opens.
- Reference products: Sched and similar conference schedulers. Research should cover how these handle proposals, schedules, and signups.
- Built by Bryan with Claude. Repo: github.com/dockfam2019-lang/academy-app (public).

## Constraints

- **Platform**: Web app first, then a real iOS App Store app — user will purchase an Apple developer account; budget exists for it
- **Cost**: Must be cheaper to run than Sched — that is the main reason the academy wants its own app
- **Scale**: 200 to 1,000 attendees per event, bursts when signups open
- **Data**: The academy owns attendee and event data
- **Repo visibility**: Public repo, so no secrets or attendee data in git

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Build custom instead of using Sched | Sched was expensive and not branded for the academy | — Pending |
| Free registration, no payments in v1 | Academy events don't charge attendees | — Pending |
| Waitlist when a session is full | Chosen by user over hard or soft caps | — Pending |
| Reusable across events | Academy runs these repeatedly | — Pending |
| Speaker proposals deferred to v2 | Academy assigns or invites most speakers | — Pending |
| QR check-in in v1 | Chosen by user over name search only | — Pending |
| Web app plus native iOS app | User has budget and plans an Apple developer account | — Pending |
| Database: Cloudflare D1, with seat rules in SQL batches and triggers | Measured on deployed D1, 3 clean runs in a row: 200 parallel signups for 30 seats gave 30 confirmed and 170 waitlisted; 10 parallel cancels gave 10 promotions in queue order, skipping a person with a time conflict; of 20 parallel creates for one room slot, 1 was created. Signup p95 was 480, 376 and 357 ms (limit 3000 ms), with 0 failed requests. The naive control confirmed 40 for 30 seats, so the race was real. Limits: the control overbooked by only 10, so the race at the database was about 10 wide, not 200; all requests came from one Mac through one Cloudflare data center; no request failed, so retries were not exercised; 1,000 users at once was not tested (Phase 10). The runs covered the engine as it was before the Phase 1 review fixes: since then signup reads the session status in the same batch, publishing fills free seats, and migration 0002 rebuilt the sessions table. The new code passes the local burst, promotion, mixed-race and room tests, but the deployed runs were not repeated; the deployed load test is in Phase 10. Evidence: [01-SPIKE-RESULTS.md](phases/01-foundation-and-data-layer-spike/01-SPIKE-RESULTS.md) | Chosen in Phase 1. If it fails later: 1) per-event Durable Object on D1, 2) Postgres via Hyperdrive |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-29 after the Phase 1 database decision*
