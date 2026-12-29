# Feature Research

**Domain:** Multi-track conference / symposium organizer (free registration, session-level signup, proposal intake, room scheduling, per-session check-in) for a single institution (the academy)
**Researched:** 2026-12-29
**Confidence:** MEDIUM overall. Sched, Whova and pretalx mechanics were checked against their own help pages (HIGH for what they state). Sched's exact waitlist promotion and notification behavior is NOT documented publicly (LOW). Sched pricing comes from third-party listings that disagree (MEDIUM/LOW).

---

## How the Reference Products Actually Work

This section explains the mechanics the requirements need to copy or improve on. The feature tables come after it.

### Session signup and capacity (Sched, Whova)

- **Sched**: an organizer sets a per-session `Capacity` field. Attendees see capacity labels at three points: when a capacity is set, at 75% full, and when full. A setting controls whether those labels show to logged-out visitors. On Sched these features need the Boost or Ultra paid tiers. [HIGH: support.sched.com/knowledge/session-registration]
- **Sched "Allow double booking in the same time slot"** is an event-level toggle. It decides whether an attendee can register for two overlapping sessions. Conflict prevention is a setting that defaults to on, not something to bolt on later. [HIGH]
- **Sched "Freeze"**: an organizer can freeze the whole event's attendee schedules or single sessions. Attendees then can't join or leave, but admins can still enroll people. This is how organizers lock rosters close to the event. [HIGH]
- **Sched "Pin"**: puts a session (for example a keynote or lunch) on every attendee's agenda without registering anyone. Pinned and frozen are mutually exclusive. [HIGH]
- **Whova Session Cap**: a per-session limit with an optional waitlist. An admin table shows session, room, capacity, waitlist on/off, RSVP count and waitlist count. Capacity can be bulk-removed by track or room. [HIGH: whova.zendesk.com Attendance Management Tools]
- **Gating**: on Sched, session signup only opens after event registration is complete. With Eventbrite sync, ticket type limits which sessions a person can join. [HIGH]

### Waitlists in practice

- **Whova**: when a spot opens, the next waitlisted person is enrolled automatically and notified. [HIGH: Whova docs]
- **Sched** says the waitlist is managed "automatically as people change their schedules" but does not publicly document promotion order, notifications, or confirmation. [LOW]
- **Industry pattern** (Eventbrite, Dynamics 365, Stitch, Almabase, SpotMe): auto-promote first-in-first-out and notify. Many add a cutoff window: no auto-promotion inside about 24 hours, or a switch to manual mode near start time, because people promoted at the last minute don't see the message and leave an empty seat. Some products offer an "offer a spot, claim within N hours" mode instead of a direct enroll. [MEDIUM: multiple vendor docs agree]
- **No-show handling**: some products open a short window at session start (about 10 minutes before and after) when unused seats go to walk-ups or standby. NeurIPS skipped waitlists entirely and overbooked based on predicted cancellations. No published benchmark no-show rate was found. [LOW/MEDIUM]
- **Implication for us**: auto-promote FIFO with a notification. Before promoting, check that the person has no time conflict with a session they're already confirmed in. Have a cutoff (for example, stop auto-promotion X minutes before start). At the door, staff can admit walk-ups into seats freed by no-shows.

### Proposal intake and review (pretalx, Sessionize)

- **pretalx states**: Submitted → Accepted → Confirmed (speaker clicks the confirm link in the acceptance email) or Rejected; plus Withdrawn (only while still editable) and Canceled. Only Confirmed sessions go public. Accepted-but-unconfirmed sessions can already be placed on the schedule draft. [HIGH: docs.pretalx.org/user/sessions]
- **pretalx "pending" states**: an organizer can mark a decision as pending (for example "pending accepted"). It stays invisible to speakers until the organizer applies all pending changes in bulk. This stops speakers from learning their outcome one email at a time while decisions are still in flux. [HIGH]
- **pretalx outbox**: accept/reject emails are generated from templates into an outbox for review before sending. They aren't sent the instant you click accept. [HIGH]
- **pretalx review phases**: one active phase at a time ("Review" then "Selection"). Each phase sets whether reviewers can see speaker names (blind review), whether they can accept or reject, and whether they can see others' reviews. Scores are weighted category scores. [HIGH: docs.pretalx.org/user/review]
- **Sessionize evaluation modes**: Stars (1 to 5 with half stars), Yes/No, and Comparison (Elo, three at a time, can't be redone). Evaluators can be assigned to specific sessions. [HIGH: sessionize.com/playbook]
- **Implication for us**: a small academy committee doesn't need Elo or multi-phase workflows. What they need: a proposal form, a status pipeline (submitted / accepted / rejected / confirmed / withdrawn), an optional 1–5 score with a comment per reviewer, decisions held as pending and released in bulk, and template emails.

### Schedule building

- pretalx and Sessionize use a drag-and-drop grid with rooms as columns and time as rows. They warn when one speaker is in two places at once, when a session overlaps another in the same room, and when a session falls outside a speaker's stated availability. Schedules are released as versions, and attendees see a changelog. [MEDIUM: pretalx docs plus training knowledge]
- **Implication for us**: three hard conflict checks (room double-booked, speaker double-booked, session longer than its slot) plus a soft warning (room capacity smaller than the expected or current signup count).

### Check-in (Sched, Whova)

- **Sched**: admins plus "Check-in Managers" who can be scoped to all sessions or to specific ones. Three modes: scan the attendee's profile QR, search by name and toggle, or add a walk-up. A web browser or the Sched Count app both work. Self check-in is available by scanning a session QR or tapping a button. Export shows check-in status and timestamp. Sched recommends one check-in staffer per 50 attendees and testing devices beforehand. Sync needs Wi-Fi or cellular, and offline behavior isn't documented. [HIGH: support.sched.com/knowledge/check-in-app]
- **Whova**: staffed scanning (badge QR, name search, web dashboard) plus attendee self check-in via a printed session QR. Per-session attendance shows on a dashboard and can feed certificates. [HIGH]
- **Implication for us**: name search with a tap to check in is the primary mode because it needs no hardware and works for everyone. QR scanning is an accelerator. Live counts per session come from the check-in records.

### Cost context (why the academy is building this)

- Third-party listings give Sched as roughly $600/yr (Launch), $1,500/yr (Boost) and $3,900/yr (Ultra). Capacity, waitlists and the check-in app need Boost or higher, and participant-based add-ons apply (about +$50 per 250 participants on the vendor page). [MEDIUM/LOW: listings disagree]
- The features that drive Sched's cost (capacity, waitlists, check-in, branding) are exactly the academy's v1 core.

---

## Feature Landscape

### Table Stakes (Users Expect These)

Missing any of these and attendees or organizers will say "Sched did this better."

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| **Account signup / login (email + password, password reset)** | Attendees create their own accounts (PROJECT.md) | MEDIUM | Email verification and password reset are required. Consider magic-link login as the default: attendees at a school event forget passwords. Must work on web and iOS. |
| **Role-based access: attendee, speaker, organizer/admin, check-in staff** | Four roles are listed in requirements | MEDIUM | Roles are per event: someone can be a speaker at one event and an attendee at the next. Check-in staff can optionally be scoped to specific sessions or rooms (Sched does this). |
| **Event entity, reusable, with archive** | Academy runs these repeatedly | MEDIUM | Event has name, dates, venue, rooms, time slots, signup open/close times, branding overrides. Past events go read-only. Accounts persist across events; registrations don't. "Clone event structure" (rooms, slot grid, form questions) is a big time-saver. |
| **Rooms with capacity** | Classrooms have fixed seats | LOW | Room capacity is the default session capacity, and a session can override it to a lower number. |
| **Public schedule browse: grid by room and time plus a list view, filter by track/room/day, search** | Every reference product has this, and parallel tracks are unreadable without it | MEDIUM | Mobile-first means the list view grouped by time slot is primary. The room×time grid is a desktop nicety. Show "X seats left / Full / Waitlist" labels like Sched's 75%/full labels. |
| **Session detail page** | Title, description, speaker(s), room, time, capacity state | LOW | Includes speaker bio and photo. Needs a stable shareable URL per session. |
| **Session signup with capacity enforcement** | Core value | HIGH | Concurrency-sensitive: 200–1,000 people hit "open" at the same time. The capacity check and the insert must be atomic (a DB transaction or conditional update). Never use read-then-write in app code. See PITFALLS. |
| **Time-conflict prevention on signup** | Sched has "double booking" as a toggle, and attendees can only be in one room at a time | LOW–MEDIUM | Default: block signing up for overlapping sessions with the message "You're already in X at this time. Switch?" Make it an event setting. |
| **Waitlist with auto-promotion (FIFO) and notification** | User chose waitlist over hard caps, and Whova does exactly this | HIGH | Promote inside the same transaction as the cancellation. Skip waitlisted people who now have a conflict. Send an email (and a push on iOS). Waitlist position is visible to the attendee ("You're #3"). Add a cutoff: stop auto-promotion N minutes before start. |
| **Cancel / leave session** | Without this, waitlists never move | LOW | Triggers promotion. Respect the freeze state. |
| **Personal agenda ("My Schedule")** | Core value: "show up knowing where to go" | LOW–MEDIUM | Shows confirmed sessions, waitlisted ones (clearly marked), and pinned all-hands sessions. Has a "now / next" view on event day. |
| **Pinned / all-attendee sessions (keynote, lunch, plenary)** | Sched Pin. Symposiums have shared blocks that need no signup | LOW | These have no capacity and appear on every agenda. |
| **Speaker proposal submission form** | Requirement | MEDIUM | Fields: title, abstract, description, format/length, target audience, co-speakers, speaker bio/photo, availability notes. The CFP has open/close dates. Speakers can edit until the close date and withdraw while still submitted. |
| **Proposal status pipeline: submitted → accepted / rejected → confirmed; withdrawn** | pretalx model, which organizers coming from Sched/Sessionize expect | MEDIUM | Only confirmed (or organizer-forced confirmed) sessions publish. Accepted-but-unconfirmed sessions can go on the draft schedule. |
| **Organizer review screen** | Requirement (accept/reject) | MEDIUM | Sortable, filterable list with a detail view. Optional 1–5 score and private comments per reviewer. Shows the average score. |
| **Decision notifications to speakers (template emails)** | Every CFP tool does this | MEDIUM | Templates for accepted, rejected and reminder emails. Hold decisions as "pending" and release in bulk (pretalx pattern). The acceptance email has a confirm link. |
| **Schedule builder: place sessions into room × slot** | Requirement | HIGH | Drag-and-drop grid on desktop. A form-based "assign room and time" fallback is fine for v1 and much simpler. |
| **Conflict detection in builder** | Requirement | MEDIUM | Hard: room double-booked, speaker double-booked, session runs past slot end. Soft: room capacity is below the session's signup count, or the session falls outside the speaker's availability. |
| **Publish / unpublish schedule** | Attendees must not see half-built drafts | LOW–MEDIUM | A single "published" flag per event is enough for v1. Versioned releases are a differentiator. |
| **Schedule change notifications to signed-up attendees** | If a room or time moves after signup, people go to the wrong classroom | MEDIUM | Room or time change: email and push to everyone registered. Time change: re-check conflicts and flag affected attendees to the organizer. |
| **Check-in staff: per-session roster with name search and tap to check in** | Sched/Whova baseline, and the requirement | MEDIUM | Large tap targets, works on a phone, and an undo button for mis-taps. Shows registered, waitlisted and walk-up attendees. |
| **Walk-up add at the door** | Sched supports it, and no-shows free seats | LOW–MEDIUM | Staff adds an existing account holder or creates a minimal guest record. Respects capacity, with a staff override. |
| **Organizer live attendance dashboard** | Requirement | MEDIUM | Per session: capacity / signed up / waitlisted / checked in. Near-real-time updates (polling every 10–30s is fine, no websockets needed). |
| **Exports (CSV): attendees, per-session rosters, check-ins with timestamps** | Sched exports check-in status and time. The academy "owns its data" | LOW | Also covers continuing-education credit and certificates later. |
| **Academy branding** | Requirement, and a main reason to leave Sched | LOW–MEDIUM | Logo, colors, fonts, custom domain. Per-event banner image. Do theming with CSS variables, not per-event templates. |
| **Mobile-first responsive web** | Requirement. Attendees use phones in hallways | MEDIUM | All attendee and check-in flows designed at 375px first. |
| **Transactional email** | Account, waitlist promotion, decision, and change notices all depend on it | LOW–MEDIUM | Needs a deliverability-safe provider plus SPF/DKIM on the academy's domain. |
| **Admin overrides** | Sched lets admins enroll into frozen or full sessions | LOW | Organizer can add or remove anyone, bypass capacity, and move people between sessions. |

### Differentiators (Competitive Advantage)

These fit the core value ("cheaper than Sched, branded, run everything from one place") and the academy setting.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **Signup opens at a scheduled time with a fair queue** | Avoids the "refresh at 9:00" crash and the first-come chaos at 1,000-attendee scale | MEDIUM | At minimum: server-enforced `signup_opens_at`, a countdown in the UI, and graceful 429/retry. A full virtual waiting room is overkill. |
| **Per-attendee signup limits (max N sessions, or one per time slot)** | Stops hoarders from blocking popular sessions | LOW | Applies when a schedule has rotating workshop blocks. |
| **Waitlist "offer with claim window" mode near event start** | Fixes last-minute promotions that leave empty seats | MEDIUM | Inside the cutoff window, switch from auto-enroll to "spot available, first to claim." Optional v1.x feature. |
| **Door-release of no-show seats** | At session start, staff releases unchecked-in seats to the waitlist or walk-ups | MEDIUM | Builds on check-in data. Sched doesn't advertise this. |
| **Freeze rosters (event-wide or per session)** | Sched feature. Lets the organizer lock rosters before printing or the day-of | LOW | Very cheap to add once signup exists. |
| **Attendee QR code (in app and wallet) plus staff QR scanner** | Faster check-in than name search for big sessions | MEDIUM | Personal QR token per attendee per event. Camera scanning in the PWA (getUserMedia) and native on iOS. Add after name-search check-in works. |
| **Self check-in via printed room/session QR** | Removes staffing needs for small rooms (Whova, Sched both offer it) | LOW–MEDIUM | Attendee scans the room's QR and is checked in if registered and within the time window. Can be gamed: allow only within ±15 min of start. |
| **Offline-tolerant check-in** | Classroom Wi-Fi is unreliable, and Sched only says "connect to sync" | HIGH | Queue check-ins locally and sync when back online. The iOS app makes this easier. Defer unless a dead-zone room is known. |
| **Pending decisions plus bulk release of speaker emails** | Avoids leaking decisions piecemeal (pretalx) | LOW–MEDIUM | Cheap if the status model includes `pending_*` from the start. |
| **Blind review toggle and reviewer assignments** | Fairness for academy committees reviewing colleagues | LOW–MEDIUM | Hide speaker names in reviewer view. Assign proposals to reviewers. |
| **Clone a past event as template** | Reusability. Saves hours each symposium | MEDIUM | Copies rooms, slot grid, CFP form, email templates, and branding. Does not copy people or registrations. |
| **Post-event attendance reports and certificates of attendance** | Schools care about credit and participation. Whova ties attendance to certificates | MEDIUM | PDF certificate per attendee listing checked-in sessions. |
| **Session feedback / rating after the session** | Useful for picking next year's speakers | MEDIUM | Short 1–5 rating plus a comment, only from checked-in attendees. |
| **Calendar export (ICS) for personal agenda** | Attendees want sessions in their phone calendar | LOW | A per-user ICS subscription URL keeps it in sync when times change. |
| **Push notifications (iOS)** | Waitlist promotion and room changes need to reach people fast on event day | MEDIUM | Depends on the iOS app. On the web, email is enough for v1. |
| **Speaker portal** | Speakers see status, confirm, edit bio, and see their room, time and signup count | MEDIUM | Mostly reuses the proposal and session views. |
| **Venue map / room directions** | "Show up knowing where to go" | LOW–MEDIUM | A static image per building/floor with a room pin is enough. |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| **Payments / ticketing / checkout** | Every big platform has it | Out of scope per PROJECT.md. Adds PCI, refunds, tax, and Stripe webhooks for zero current value | Keep the registration model free. Leave a `ticket_type` field so gating by attendee type is possible later. |
| **Attendee networking / social feed / chat / 1:1 messaging (Whova-style)** | Whova markets it heavily | Big moderation, safety and privacy burden (minors may be present at a school). Low use at 1-day academic events | Speaker bios and session Q&A in person. Revisit only with clear demand. |
| **Virtual / hybrid streaming, live polls, in-app Q&A** | Cvent/Whova bundle it | Huge scope. A different product category | Link out to an existing stream URL in the session description if needed. |
| **Sponsor / exhibitor booths, lead retrieval, leaderboards / gamification** | Standard in commercial event apps | Irrelevant for a school symposium | None. |
| **Elo / comparison-based reviewing, multi-round review phases** | Sessionize/pretalx offer it | Built for 500+ proposal tech conferences. An academy committee reviews tens of proposals | Simple 1–5 score plus comment, plus organizer decision. |
| **Fully automatic schedule generation (AI/optimizer places sessions)** | Sounds magical | Hard constraint solving. Organizers distrust it and redo it by hand anyway | Manual placement with strong conflict warnings. Maybe later "suggest a slot" hints from signup interest. |
| **Hard "real-time everything" with websockets** | Live dashboard feels like it needs it | Adds infra cost and complexity. Polling every 15–30s is indistinguishable to organizers | Short-interval polling or SWR revalidation. Add realtime only if the hosting platform gives it for free. |
| **Overbooking sessions by default (NeurIPS style)** | Compensates for no-shows | Classroom fire codes cap capacity, so overbooking puts real people in the hallway | Waitlist plus door-release of no-show seats. Capacity stays a hard ceiling by default, with an organizer override. |
| **Lottery-based allocation as the only mode** | Seems fairer | Confusing UX and delayed certainty. Needs a whole separate allocation phase | FIFO with a scheduled open time and per-attendee limits. Consider a lottery only if FIFO causes complaints. |
| **Android native app** | Completeness | Out of scope. Web covers Android | Make the web app a good PWA (installable, icons). |
| **Generic multi-tenant SaaS (other schools)** | "We could sell it" | Tenant isolation, billing, and onboarding triple scope | Single academy, multiple events. Keep an `organization` concept in mind but don't build tenancy. |
| **Attendee-to-attendee public profiles / attendee directory** | Sched shows "who's going" | Privacy concern for students. The data-ownership goal argues against exposing it | Show only counts ("23 going"), not names, to attendees. |
| **Badge printing hardware integration** | Big conferences do it | Hardware, drivers, on-site ops | Printable PDF name tags if needed. QR on phone is the badge. |

---

## Feature Dependencies

```
Accounts + Roles
    ├──> Event entity (rooms, slots, settings, branding)
    │        ├──> Proposal submission (CFP open/close)
    │        │        └──> Review (scores, comments) ──> Decisions (pending → released) ──> Speaker confirm
    │        │                                                         └──> Accepted sessions
    │        │                                                                  └──> Schedule builder (room × slot)
    │        │                                                                           ├──requires──> Conflict detection
    │        │                                                                           └──> Publish schedule
    │        │                                                                                    └──> Public browse / session pages
    │        │                                                                                             └──> Session signup (capacity, atomic)
    │        │                                                                                                      ├──requires──> Time-conflict check
    │        │                                                                                                      ├──> Personal agenda
    │        │                                                                                                      ├──> Waitlist + auto-promotion
    │        │                                                                                                      │        └──requires──> Transactional email (push later)
    │        │                                                                                                      └──> Check-in (per-session roster)
    │        │                                                                                                               ├──> Live attendance dashboard
    │        │                                                                                                               ├──> Exports / reports / certificates
    │        │                                                                                                               └──> Door-release of no-show seats
    │        └──> Clone event (needs a stable event model first)
    └──> Organizer manual session entry (bypasses CFP) ──> Schedule builder

Schedule change after publish ──requires──> Notification to registered attendees + conflict re-check
Freeze rosters ──enhances──> Session signup
Attendee QR / self check-in ──enhances──> Check-in (name search must exist first)
iOS app ──enables──> Push notifications, more reliable offline check-in
Overbooking ──conflicts──> Hard capacity + waitlist model
Lottery allocation ──conflicts──> FIFO signup + auto-promote waitlist (pick one per event)
```

### Dependency Notes

- **Schedule builder requires accepted sessions, but it must NOT require the CFP.** Organizers often add sessions by hand (invited speakers, keynotes). Provide "create session directly" so the schedule and signup path can be built and tested before the proposal workflow exists. This allows reordering phases: the attendee path can ship before the CFP if time is short.
- **Signup requires a published schedule** (room and time are needed for conflict checks and the agenda).
- **Waitlist requires signup plus email.** Promotion without notification is worse than no waitlist, because people don't know they're in.
- **Check-in requires signup rosters**, and walk-ups require capacity logic. The live dashboard is just an aggregate of check-in plus registration tables, so build it right after check-in.
- **Schedule edits after publish interact with signups.** Moving a session's time can create attendee conflicts. The builder must show "N registered attendees affected" and trigger notifications. This is the most commonly missed dependency.
- **The status model should include `pending` decisions and `confirmed` from day one.** Retrofitting them changes every query that decides what's public.
- **Clone event depends on a settled data model.** Do it after one real event has run.

---

## MVP Definition

### Launch With (v1): enough to run one real symposium instead of Sched

- [ ] Accounts (email login plus reset/magic link) and per-event roles. Needed by everything.
- [ ] Event, rooms (with capacity), time slots, branding basics (logo, colors). Needed by everything.
- [ ] Organizer manual session creation. Unblocks the schedule without the CFP.
- [ ] Proposal submission form, review list with optional score/comment, accept/reject, template decision emails, speaker confirm. Requirement.
- [ ] Schedule builder (form or grid) with room/speaker/time conflict detection, plus publish. Requirement.
- [ ] Public schedule (mobile list grouped by time slot, filters) and session detail with capacity labels. Core value.
- [ ] Atomic session signup with capacity, time-conflict blocking, and a scheduled open time. Core value, and the spike-load risk.
- [ ] Waitlist with FIFO auto-promotion, conflict-skip, email notice, position display, and cutoff before start. Requirement.
- [ ] Personal agenda with a now/next view. Core value.
- [ ] Notify registered attendees when their session's room or time changes. Prevents wrong-room chaos.
- [ ] Check-in staff roster: name search, tap, undo, walk-up. Requirement.
- [ ] Organizer live attendance dashboard (polling) and CSV exports. Requirement plus data ownership.
- [ ] Admin overrides (add/remove/move attendee, bypass capacity). Day-of reality.

### Add After Validation (v1.x)

- [ ] Freeze rosters (event/session). Add when organizers want to lock rosters before the event.
- [ ] Attendee QR plus staff camera scanning. Add when name search lines get long (Sched's guide is 1 staffer per 50 attendees).
- [ ] Self check-in via room QR. Add when there aren't enough staff for every room.
- [ ] Door-release of no-show seats and the claim-window waitlist mode. Add after the first event shows the no-show rate.
- [ ] Per-attendee signup limits. Add if hoarding is observed.
- [ ] ICS calendar export. Low cost, likely requested.
- [ ] Blind review and reviewer assignment. Add if the review committee grows past 2–3 people.
- [ ] Clone past event. Add before the second event.
- [ ] Native iOS app with push notifications (planned, but after the web flows are proven).

### Future Consideration (v2+)

- [ ] Certificates of attendance and post-event reports. Wait until the academy asks for credit tracking.
- [ ] Session feedback ratings. Wait until they want speaker-selection data.
- [ ] Offline-first check-in. Only if Wi-Fi dead zones prove real.
- [ ] Versioned schedule releases with a public changelog. Wait for when large mid-event schedule churn happens.
- [ ] Venue maps.

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Accounts + per-event roles | HIGH | MEDIUM | P1 |
| Event / rooms / slots / branding | HIGH | MEDIUM | P1 |
| Manual session creation | HIGH | LOW | P1 |
| Proposal submit + review + decisions + confirm | HIGH | MEDIUM | P1 |
| Schedule builder + conflict detection + publish | HIGH | HIGH | P1 |
| Public schedule browse + session pages | HIGH | MEDIUM | P1 |
| Atomic signup + capacity + time-conflict | HIGH | HIGH | P1 |
| Waitlist auto-promotion + email | HIGH | HIGH | P1 |
| Personal agenda | HIGH | LOW | P1 |
| Change notifications to registrants | HIGH | MEDIUM | P1 |
| Check-in roster (search/tap/undo/walk-up) | HIGH | MEDIUM | P1 |
| Live attendance dashboard + CSV export | HIGH | LOW–MEDIUM | P1 |
| Admin overrides | MEDIUM | LOW | P1 |
| Freeze rosters | MEDIUM | LOW | P2 |
| QR attendee code + scanner | MEDIUM | MEDIUM | P2 |
| Self check-in via room QR | MEDIUM | LOW–MEDIUM | P2 |
| Door-release / claim-window waitlist | MEDIUM | MEDIUM | P2 |
| Per-attendee signup limits | MEDIUM | LOW | P2 |
| ICS export | MEDIUM | LOW | P2 |
| Clone event | MEDIUM | MEDIUM | P2 |
| Blind review / reviewer assignment | LOW–MEDIUM | LOW–MEDIUM | P2 |
| iOS app + push | MEDIUM–HIGH | HIGH | P2 (planned milestone) |
| Certificates / reports | MEDIUM | MEDIUM | P3 |
| Session feedback | LOW–MEDIUM | MEDIUM | P3 |
| Offline check-in | LOW (unless Wi-Fi is bad) | HIGH | P3 |
| Venue maps | LOW–MEDIUM | LOW | P3 |

---

## Competitor Feature Analysis

| Feature | Sched | Whova | pretalx / Sessionize | Our Approach |
|---------|-------|-------|----------------------|--------------|
| Session capacity | Per-session field. Labels at set / 75% / full. Paid tier (Boost+) | Session Cap, bulk by track/room | Not the focus (CFP + schedule tools) | Room capacity as default, per-session override, labels like Sched's |
| Time-conflict on signup | Event toggle "Allow double booking" | Not documented | N/A | Blocked by default, event setting to allow |
| Waitlist | Toggle, "automatic" management. Promotion and notification details undocumented | Auto-enroll next person plus notify | N/A | FIFO auto-promote in the same transaction, conflict-skip, email/push, cutoff before start |
| Freeze / pin | Freeze event or session (admins can still enroll). Pin to all agendas | — | — | Pin in v1 (cheap), freeze in v1.x |
| Proposal review | Not core (uses integrations) | Basic | pretalx: phases, weighted scores, blind toggle, pending states, outbox. Sessionize: Stars / Yes-No / Elo comparison, assigned evaluators | pretalx-lite: status pipeline with pending + bulk release, 1–5 score + comment, template emails, confirm link |
| Schedule builder | Spreadsheet import + admin editor | Agenda editor | Drag-and-drop grid with speaker/room conflict warnings, versioned releases | Form-based placement first, grid later. Hard and soft conflict checks |
| Check-in | Check-in Managers (all or per-session), QR scan / name search / walk-up, web or Sched Count app, self check-in, CSV export with timestamps | Staff scan / name search / dashboard, printed session QR self check-in, ties to certificates | N/A | Name search + tap + walk-up first. QR and self check-in in v1.x. Live counts via polling |
| Branding | Limited (a main academy complaint) | Limited | pretalx is self-hostable and themeable | Fully academy-branded, own domain |
| Cost | About $600–$3,900+/yr plus participant add-ons. Capacity/waitlist/check-in need Boost+ | Quote-based | pretalx self-host free. Sessionize free for community events, paid otherwise | Hosting cost only |

---

## Sources

- Sched session registration (capacity, labels, waitlist toggle, double-booking toggle, freeze, pin, plan tiers): https://support.sched.com/knowledge/session-registration (HIGH)
- Sched check-in app (managers, scan/search/walk-up, export, 1 staffer per 50): https://support.sched.com/knowledge/check-in-app (HIGH)
- Sched QR check-in: https://support.sched.com/knowledge/check-in-attendee-via-qr-code (MEDIUM, the older guide contradicts the newer one on scanning)
- Sched attendance management overview: https://dev.sched.co/insightful-attendance-management (MEDIUM, marketing)
- Sched pricing (third-party, inconsistent): https://www.capterra.com/p/125306/Sched-org/pricing/ , https://www.g2.com/products/sched/pricing , https://sched.com/pricing (MEDIUM/LOW)
- Whova attendance tools (Session Cap, waitlist auto-enroll, check-in modes): https://whova.zendesk.com/hc/en-us/sections/13060677752859-Attendance-Management-Tools , https://whova.com/blog/session-self-check-in/ (HIGH/MEDIUM)
- pretalx proposal states, pending states, outbox, confirm link: https://docs.pretalx.org/user/sessions/ (HIGH)
- pretalx review phases, blind review, weighted scores: https://docs.pretalx.org/user/review/ (HIGH)
- Sessionize evaluation modes: https://sessionize.com/playbook/evaluation-modes-explained , https://sessionize.com/playbook/assigned-evaluators (HIGH)
- Waitlist industry patterns (auto-promote, cutoff windows, manual offer mode): Eventbrite https://www.eventbrite.com/features/waitlist/ , Stitch https://support.stitch.net/en/articles/4740687-how-waitlists-work-for-stitch-activities , Almabase https://docs.almabase.com/en/articles/16150910-offering-a-spot-to-waitlist-guests , Dynamics 365 https://learn.microsoft.com/en-us/dynamics365/customer-insights/journeys/set-up-and-manage-waitlist (MEDIUM)
- No-show / overbooking patterns: NeurIPS waitlist policy https://nips.cc/Conferences/2017/WaitList ; HeyPeers standby https://heypeers.tawk.help/article/meeting-standby-guide (LOW/MEDIUM)

---
*Feature research for: multi-track academic symposium organizer*
*Researched: 2026-12-29*
