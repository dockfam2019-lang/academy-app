# Pitfalls Research

**Domain:** Multi-track conference/symposium organizer (proposals -> schedule -> signups with capacity + waitlist -> check-in), web app first, then iOS App Store app
**Researched:** 2026-12-29
**Confidence:** MEDIUM-HIGH (App Store rules verified against Apple's current guideline pages; concurrency patterns verified across multiple sources; venue/UX pitfalls are domain experience, MEDIUM)

Context that shapes these pitfalls: 200-1,000 attendees, signup bursts at open, free registration, public GitHub repo, beginner builder working with Claude, main motivation is "cheaper than Sched."

---

## Critical Pitfalls

### Pitfall 1: Oversold sessions from check-then-insert signup logic

**What goes wrong:**
Signup code reads "how many are registered?", sees 29 of 30, then inserts. When registration opens, 5 people do this in the same 50 ms and the session ends up with 34 people in a 30-seat room. The reverse also happens: a cancellation and a signup interleave so the count is off and a seat sits empty forever.

**Why it happens:**
The obvious code (`count()` then `insert()`) is correct for one user at a time and passes every manual test. It only breaks under concurrency, which a solo builder never reproduces by clicking around. Serverless/edge runtimes make it worse because there is no single process to serialize requests in memory.

**How to avoid:**
- Enforce capacity *in the database*, inside one transaction. Two proven options:
  1. Keep a `seats_taken` counter on the session row and claim with a conditional update: `UPDATE sessions SET seats_taken = seats_taken + 1 WHERE id = $1 AND seats_taken < capacity RETURNING id`. Zero rows returned = full -> put them on the waitlist. Insert the registration in the same transaction.
  2. Or `SELECT ... FROM sessions WHERE id = $1 FOR UPDATE`, count, insert, commit.
- Add a `UNIQUE(session_id, user_id)` constraint so double-taps and retries can never create duplicate registrations.
- Write the logic as a single Postgres function (RPC) if using Supabase, so the client cannot split it into two round trips.
- Never trust a capacity number computed in the browser.

**Warning signs:**
- Signup code that does a read, then an `if`, then a separate write.
- No unique constraint on registrations.
- No concurrency test in the test suite.

**Phase to address:** Session signup phase. Ship with a test that fires 50 concurrent signups at a 10-seat session and asserts exactly 10 succeed and 40 land on the waitlist.

---

### Pitfall 2: Waitlist promotion bugs (lost spots, double promotion, silent promotion)

**What goes wrong:**
- Someone cancels, two background jobs both promote the same waitlisted person (or promote two people into one seat).
- Promotion happens but the person is never told, so they don't show up and the seat is wasted.
- Promotion puts someone into a session that now *time-conflicts* with another session they already registered for.
- Organizer raises capacity from 30 to 40 and nobody gets promoted because promotion only runs on cancellation.
- Promotion runs 10 minutes before the session starts, the person is already in another room.

**Why it happens:**
Waitlist is treated as a UI feature ("show position #3") instead of a state machine. Promotion is triggered from one code path (cancel) instead of from every event that frees capacity.

**How to avoid:**
- Model registration as one table with a `status` (`confirmed`, `waitlisted`, `cancelled`, `checked_in`) and a `waitlist_position`/`created_at` for ordering. Do not use a separate waitlist table that can drift.
- Run promotion inside the *same transaction* as the cancellation (cancel row -> pick oldest waitlisted with `FOR UPDATE SKIP LOCKED` -> flip to confirmed). Also call the same promotion function whenever capacity increases.
- Decide and document the conflict rule: if the promoted person now has an overlapping confirmed session, either skip them or promote and flag. Pick one before building.
- Define a promotion cutoff (e.g., stop auto-promoting N minutes before start; switch to "walk-ins welcome at the door").
- Notify on promotion (email at minimum; push later) and show it prominently in the agenda.
- Keep an audit log of status changes so "I was on the waitlist and got skipped" complaints can be answered.

**Warning signs:**
- Promotion lives in a client-side handler or a separate cron with no locking.
- No answer to "what happens when the organizer edits capacity?"
- No notification design for promotion.

**Phase to address:** Waitlist phase (directly after or merged with signup). Must be designed with the signup data model, not bolted on.

---

### Pitfall 3: Timezone and DST errors in the schedule

**What goes wrong:**
Sessions show an hour off for some users, or the whole schedule shifts by the viewer's timezone (a remote speaker in Arizona sees different times than attendees in Michigan). Arizona doesn't observe DST, which makes it a classic trap. Calendar exports (.ics) land at the wrong hour. Events near the March/November DST switch break.

**Why it happens:**
Storing naive local times ("2027-03-14 09:00") with no zone, or storing UTC but rendering in the *device* timezone instead of the *event* timezone. JavaScript `Date` silently uses the device zone.

**How to avoid:**
- Every event has an IANA timezone field (e.g., `America/Detroit`, `America/Phoenix`). Store session start/end as `timestamptz` (UTC instant).
- Render schedule times in the *event's* timezone, always, labeled ("All times Eastern"). An in-person symposium attendee thinks in venue time.
- Use a timezone-aware library (Temporal API where available, or `date-fns-tz` / Luxon) for formatting; never hand-roll offsets.
- Schedule builder input is in event-local time and converted once on save.
- Include `TZID` in .ics exports.
- Test with an event dated on a DST transition day and a viewer device set to a different zone.

**Warning signs:**
- `new Date(...).toLocaleString()` without a `timeZone` option anywhere in schedule code.
- Session times stored as `timestamp without time zone` or as strings.
- Events table has no timezone column.

**Phase to address:** Data model / event setup phase (the very first schema). Retrofitting time handling after data exists is painful.

---

### Pitfall 4: Registration-open traffic spike takes the app down (or makes it feel down)

**What goes wrong:**
Organizer announces "signups open at 9:00." 600 people hit refresh at 9:00:00. Cold-start functions, a free-tier database connection limit, or an N+1 schedule query cause timeouts. People double-submit, get errors, and conclude the app is broken. This is the moment the academy decides whether the custom app was a mistake.

**Why it happens:**
Free/hobby tiers have low connection limits and pause on inactivity (Supabase free projects pause after inactivity; serverless Postgres connections are limited without a pooler). Nobody load-tests a 1,000-person app because "it's small." But 1,000 people in 60 seconds is a burst, not small.

**How to avoid:**
- Serve the schedule (read-heavy, identical for everyone) from cache/CDN or static JSON regenerated when the organizer publishes. Only signups hit the database.
- Use the database's connection pooler (e.g., Supavisor/PgBouncer) from serverless code.
- Make the signup endpoint idempotent (unique constraint + "already registered" returns success) so retries are harmless.
- Disable the signup button after tap and show optimistic "Reserving..." state.
- Ensure the database is not paused / on a paid tier during registration windows; upgrade for the event month only if cost matters.
- Load-test with a simple script (k6 or autocannon) at ~1,000 virtual users over 60 seconds before the first real event.
- Consider staggered open (open signups by time block or let attendees "favorite" sessions in advance, then open) only if load tests fail. Don't build a queue system preemptively.

**Warning signs:**
- Schedule page makes one query per session or per room.
- No idea what the database's max connections are.
- No load test planned before go-live.

**Phase to address:** Signup phase (idempotency, pooling) plus a dedicated "event readiness / hardening" phase before the first live event (load test, tier check).

---

### Pitfall 5: Secrets or attendee data committed to the public repo

**What goes wrong:**
`.env` with the Supabase service-role key, Apple .p8 push key, or a SQL dump/CSV of attendee names and emails gets committed to `github.com/dockfam2019-lang/academy-app`. Bots scrape public GitHub for keys within minutes. A service-role key bypasses all row-level security: full read/write on every attendee record. Deleting the file in a later commit does not remove it from history.

**Why it happens:**
Beginners commit everything with `git add .`; seed files get built from last year's real Sched export "for realistic testing"; Claude or the builder pastes a key into a config file to "just get it working."

**How to avoid:**
- First commit: `.gitignore` covering `.env*`, `*.p8`, `*.p12`, `*.mobileprovision`, `GoogleService-Info.plist`, `*.csv`, `*.sql` dumps, `supabase/.temp`. Commit a `.env.example` with placeholder names only.
- Enable GitHub secret scanning and push protection on the repo (free for public repos).
- Add a pre-commit secret scanner (gitleaks) locally.
- Seed data is synthetic only (faker). Real Sched exports never enter the repo folder.
- Understand which keys are public by design (Supabase anon/publishable key is fine in the client *only if RLS is enabled on every table*) vs. secret (service-role key, Apple keys, email API keys: server-only).
- If a secret leaks: rotate it immediately; history rewrite is secondary.

**Warning signs:**
- Any key string in a `.ts`/`.js`/`.swift` file.
- `git status` showing `.env` as untracked-but-not-ignored.
- A `data/` folder with real names.

**Phase to address:** Phase 1 (project setup), before any code that talks to a backend.

---

### Pitfall 6: Missing or broken authorization between the four roles (RLS gaps)

**What goes wrong:**
Attendee can call the API to read the full registrant list with emails, edit a session, accept their own speaker proposal, or mark themselves checked in. Speakers can see other speakers' rejected proposals. Organizers of one event can edit an archived event. With a BaaS like Supabase, a table created without RLS is fully readable with the public anon key.

**Why it happens:**
Role checks are done only in the UI (hiding buttons) and not enforced server-side. Four roles x many tables x multiple events is more policy surface than beginners expect.

**How to avoid:**
- Enforce roles in the database (RLS policies) or a server layer, never only in the UI.
- Roles are per-event where it matters (check-in staff for *this* event, not all events). Model `event_staff(event_id, user_id, role)` rather than a single global `role` column.
- RLS enabled on every table by default; write a test per role that tries forbidden reads/writes.
- Attendee lists exposed to check-in staff show name only (and maybe a QR/ID), not email/phone.

**Warning signs:**
- A single `users.role` text column checked in React components.
- Tables in the database dashboard flagged "RLS disabled."
- No tests that log in as an attendee and attempt an organizer action.

**Phase to address:** Auth/roles phase (early, before proposals and signups). Revisit in every phase that adds a table.

---

### Pitfall 7: App Store rejection under Guideline 4.2 (Minimum Functionality) for a web wrapper

**What goes wrong:**
The iOS app is the web app inside a WKWebView/Capacitor shell. Apple rejects it: "Your app should include features, content, and UI that elevate it beyond a repackaged website" (4.2) and apps shouldn't be "web clippings ... or a collection of links" (4.2.2). Forum reports show even Capacitor apps with a few native plugins get rejected; reviewers judge the experience, not the framework.

**Why it happens:**
Wrapping is the fastest path from web app to App Store, and it is the exact pattern 4.2 targets. A single-organization event app is also a weaker "lasting utility" case than a general product.

**How to avoid:**
- Bundle the UI in the app (Capacitor with local assets, or React Native/Expo), not `server.url` pointing to the live website.
- Ship genuinely native value that the website lacks: native push notifications for session reminders and waitlist promotions, offline personal agenda, QR check-in pass (and staff camera scanner), add-to-Calendar via native APIs, native tab bar navigation, Face ID re-login.
- Make sure the app is useful outside event week (past events archive, upcoming event info, speaker bios), because App Review may happen when no event is live.
- Provide App Review with a demo attendee account *and* a populated sample event, plus notes explaining the check-in and waitlist flows (Guideline 2.1 requires working demo access for login-gated apps).
- Fallback if rejected: Apple's unlisted app distribution (still reviewed, but not public in search) or simply keep the PWA. Do not plan the first live event around App Store approval.

**Warning signs:**
- iOS project's main config points at the production URL.
- No native-only features on the iOS roadmap.
- Planning the App Store submission for the week before the event.

**Phase to address:** iOS phase (late). The decision to keep the web UI responsive and component-based so it can be bundled should be made in the web phases. Submit at least 4-6 weeks before the event it needs to serve.

---

### Pitfall 8: Missing in-app account deletion (Guideline 5.1.1(v))

**What goes wrong:**
App supports account creation but has no in-app delete, or "delete" only deactivates, or says "email us to delete." Apple rejects. Apple's account deletion page is explicit: deletion must be initiable in-app, must delete the account record and associated personal data (deactivation alone is insufficient), and email/support-flow deletion is not acceptable for non-regulated apps.

**Why it happens:**
Builders design accounts for creation and forget deletion. Deletion is also genuinely tricky here: what happens to a deleted attendee's confirmed seats (should free the seat and promote the waitlist) and to a deleted speaker's accepted session (can't silently vanish from a published schedule)?

**How to avoid:**
- Build "Delete my account" in web settings from the start; the iOS app reuses it.
- Deletion cascades: cancel future registrations (triggering waitlist promotion), remove personal data, and anonymize historical attendance rows ("Deleted user") so organizer stats stay intact.
- For speakers with accepted sessions: delete the account but keep the session listing with speaker name as organizer-editable text, or require organizer handoff. Decide explicitly.
- If Sign in with Apple is ever used, revoke tokens via Apple's REST API on deletion.
- Tell the user how long deletion takes and confirm completion.

**Warning signs:**
- Registrations have `ON DELETE CASCADE` with no promotion trigger (seat freed silently, nobody promoted) or `ON DELETE RESTRICT` (deletion fails).
- No settings screen on the roadmap.

**Phase to address:** Accounts/auth phase (design), verified again in the iOS submission phase.

---

### Pitfall 9: Misreading the Sign in with Apple requirement (Guideline 4.8)

**What goes wrong:**
Two opposite mistakes: (a) adding "Sign in with Google" for convenience and getting rejected because no equivalent privacy-focused login is offered; (b) spending a week building Sign in with Apple when it wasn't required.

**Facts (verified, current guideline 4.8 "Login Services"):** If the app uses a third-party/social login (Google, Facebook, etc.) for the primary account, it must also offer an equivalent login that limits data to name/email, allows hiding the email, and doesn't track for ads. Sign in with Apple satisfies this. It is *not* required if the app "exclusively uses your company's own account setup and sign-in systems" (e.g., email + password or email magic link).

**How to avoid:**
- v1: own accounts only (email magic link or email+password). No social login -> no 4.8 obligation.
- If Google login is added later, add Sign in with Apple at the same time, plus handling for Apple "Hide My Email" relay addresses (you must configure your email sender domain with Apple's private relay service or those users never receive emails), plus token revocation on account deletion.

**Warning signs:**
- "Let's add Google login" appearing in a phase without "and Apple login" next to it.

**Phase to address:** Auth phase (decide), iOS phase (verify).

---

### Pitfall 10: Account and password friction at the venue

**What goes wrong:**
At 8:45 am on event day, dozens of attendees can't remember the password they set 6 weeks ago, reset emails go to spam or are delayed by free-tier email rate limits (Supabase's built-in SMTP is heavily rate limited and meant for development), venue Wi-Fi is slow, and the check-in line backs up. Staff can't help because they can't see or fix accounts.

**Why it happens:**
Auth is tested by the builder on home Wi-Fi with one account. The event-day pattern (hundreds of resets in 30 minutes, on cellular, in a basement room) is never simulated.

**How to avoid:**
- Prefer passwordless email login (magic link or 6-digit code). A code is better than a link at events because links can open in the wrong browser/in-app browser and break the session.
- Use a real transactional email provider (Resend, Postmark, SES) with SPF/DKIM/DMARC configured on the academy's domain before the first signup opens. Do not ship on the BaaS default SMTP.
- Long-lived sessions on mobile (stay logged in for the event's duration).
- Attendee check-in should not *require* the attendee to log in: a QR code on their confirmation email / wallet-style pass, or staff lookup by name.
- Give check-in staff/organizers a "resend login code" and "look up attendee" tool.

**Warning signs:**
- Auth emails sent from a generic sender domain.
- Check-in flow begins with "attendee opens app and logs in."
- No organizer tool to help a locked-out attendee.

**Phase to address:** Auth phase (passwordless + email provider), check-in phase (no-login check-in path), event readiness phase (email deliverability test to Gmail/Outlook/iCloud addresses).

---

### Pitfall 11: Schedule builder conflict detection that's too narrow

**What goes wrong:**
Conflict detection only checks "two sessions in the same room at the same time." It misses: the same speaker in two rooms at once, a session overlapping a plenary/keynote that everyone attends, room capacity smaller than session capacity, sessions that touch (10:00-11:00 and 11:00-12:00) being flagged as overlaps or (worse) partial overlaps not flagged. After publish, the organizer moves a session and attendees who signed up for it now have a personal agenda conflict nobody told them about.

**Why it happens:**
Room-time collision is the obvious case; people-time collisions and post-publish edits are not.

**How to avoid:**
- Use half-open intervals `[start, end)` consistently; overlap = `a.start < b.end AND b.start < a.end`.
- Check conflicts for room, speaker(s), and room capacity. Consider a Postgres exclusion constraint (`EXCLUDE USING gist (room_id WITH =, tstzrange(start,end) WITH &&)`) so double-booked rooms are impossible at the DB level.
- Attendee side: block or warn when signing up for overlapping sessions (decide which; blocking is simpler and fairer when seats are scarce, otherwise people hoard seats).
- Post-publish changes: when a session's time/room changes, notify registered attendees and flag any new personal conflicts. Distinguish "draft" vs "published" schedule states.
- Capacity edits below current registrations: decide the rule (block, or move overflow to the top of the waitlist).

**Warning signs:**
- No `published` flag; organizer edits go live instantly.
- Speakers linked to sessions only as free text (can't check speaker conflicts).

**Phase to address:** Schedule builder phase; attendee conflict rule in signup phase; change-notification in notifications phase.

---

### Pitfall 12: Over-scoping and going native too early (beginner-builder pitfall)

**What goes wrong:**
The project tries to be Sched + Sessionize + Eventbrite + a native app before the first event. Months pass, the next symposium date arrives, and nothing is production-ready, so the academy pays for Sched again. Or the native iOS app is started in parallel with the web app, doubling every bug.

**Why it happens:**
The requirements list is long (4 roles, proposals, review, schedule builder, signups, waitlist, check-in, live counts, branding, reusable events, iOS). Each looks small. Native feels like "the real app." Building with an AI assistant makes code cheap but does not make testing, App Review, or event-day operations cheaper.

**How to avoid:**
- Anchor the roadmap to a real event date. Everything is "must work by event day" or "after."
- Strict order: data model -> auth/roles -> event + schedule (organizer can enter sessions manually) -> attendee browse + agenda -> signup + waitlist -> check-in -> hardening/dry run. Proposals/review can come after a manual-entry schedule works, since organizers can type sessions in for event #1 if needed.
- iOS app only after the web app has survived one real event (or a full dry run). The PWA (add to home screen) covers event #1 on iPhones.
- Avoid building: custom form builders, ticketing/payments, sponsor booths, chat/social feeds, matchmaking, AI recommendations, multi-tenant SaaS for other schools.
- Keep a single codebase approach for iOS (Capacitor bundling the same web UI, or Expo if starting fresh) rather than a separate Swift app.

**Warning signs:**
- Two frontends being built simultaneously.
- No date for the first real event on the roadmap.
- Phases that add features while earlier phases have no tests or real users.

**Phase to address:** Roadmap structure itself. Revisit at every milestone boundary.

---

### Pitfall 13: Poor/no Wi-Fi at the venue breaks the core value ("show up knowing where to go")

**What goes wrong:**
Conference venues (school buildings, church halls, basements) have overloaded Wi-Fi and weak cellular. The app shows a spinner or a blank page exactly when attendees need their room number. Check-in staff can't record attendance, the line stops.

**Why it happens:**
Everything is fetched live; nothing is cached. Testing happens on home fiber.

**How to avoid:**
- Attendee side: cache the published schedule and personal agenda on the device (service worker for the PWA; local storage in iOS app). Show "last updated 8:12 am" rather than failing. Read-only offline is enough; offline signup is not needed.
- Keep the schedule payload small (one JSON for the whole event; 1,000 attendees x ~100 sessions is tiny).
- Check-in side: queue check-ins locally when offline and sync later; check-ins are idempotent (`UNIQUE(session_id, user_id)` on attendance) so replays are safe. Or have a paper fallback / CSV export of each session's roster printed before the event.
- Tell organizers to print room signage with a QR to the schedule, and a printed schedule fallback.
- Test on a throttled connection ("Slow 3G" in DevTools) and in airplane mode.

**Warning signs:**
- Agenda page renders nothing in airplane mode.
- Check-in button errors without a retry queue.

**Phase to address:** Attendee agenda phase (caching), check-in phase (offline queue), event readiness phase (throttled testing, paper fallback).

---

### Pitfall 14: Push notification pitfalls

**What goes wrong:**
- Expecting web push to reach iPhone users who use the website in Safari. iOS Web Push (iOS 16.4+) only works for web apps added to the Home Screen, after a user-gesture permission prompt. Most attendees won't do that.
- Asking for notification permission on first launch -> users decline, and on iOS you effectively can't ask again.
- Over-notifying (every schedule tweak) -> people disable notifications before the one that matters (waitlist promotion, room change).
- Sending reminders at the wrong time because of timezone bugs (see Pitfall 3).
- Apple push key (.p8) committed or lost; sandbox vs production APNs environment mismatch means TestFlight works but App Store builds don't (or vice versa).
- Stale device tokens after reinstall/logout still receiving another user's notifications on a shared device.

**How to avoid:**
- Email is the guaranteed channel for v1 (confirmation, waitlist promotion, schedule change). Push is an enhancement in the iOS phase.
- Ask for push permission in context ("Get notified if you're promoted from the waitlist?") after a user joins a waitlist or builds an agenda.
- Only notify for: waitlist promotion, your session moved/cancelled, optional 10-minute reminder.
- Store device tokens per user+device; delete on logout; handle APNs "unregistered" responses.
- Use a managed push service (Expo Push, Firebase Cloud Messaging, or OneSignal) to avoid APNs environment mistakes.

**Warning signs:**
- Plan says "web push for iPhone users."
- Permission prompt in the app's first screen.

**Phase to address:** Notifications phase (email first, early); push within iOS phase.

---

### Pitfall 15: Privacy labels, privacy policy, and data ownership gaps

**What goes wrong:**
App Store submission blocked or rejected because there's no privacy policy URL, App Privacy "nutrition label" answers don't match what the app actually collects (including what analytics/crash SDKs collect), or a third-party SDK lacks a required privacy manifest. Separately, the academy discovers attendee data is trapped in a vendor's database (the exact Sched problem they're escaping) or that last year's attendee emails are retained forever with no policy.

**Why it happens:**
Privacy is treated as App Store paperwork at the end. SDKs (analytics, crash reporting) are added casually and collect more than the builder realizes.

**How to avoid:**
- Write a short privacy policy early (what's collected: name, email, session registrations, attendance; who sees it; retention; deletion). Host it on the web app.
- Minimize collection: no phone numbers, birthdates, or addresses unless the academy truly needs them.
- Inventory every SDK before submission and fill App Privacy labels from that inventory. Avoid ad/tracking SDKs entirely so no App Tracking Transparency prompt is needed.
- Data ownership: database lives in an account owned by the academy (not Bryan's personal account), with organizer-facing CSV export of registrations/attendance per event, and documented backups.
- Retention policy for archived events (e.g., keep aggregates forever, personal data for N years).
- If minors attend academy events (it's a school), confirm with the academy whether under-13 users could sign up; if so, COPPA considerations apply and require a deeper look.

**Warning signs:**
- Production database in a personal account.
- No export button for organizers.
- Analytics SDK added without listing what it collects.

**Phase to address:** Phase 1 (account ownership), auth phase (data minimization), organizer reporting phase (export), iOS phase (labels/manifest/policy).

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Capacity check in app code (read then write) | Simple to write | Oversold sessions under burst | Never |
| Single global `role` column | Quick auth | Can't scope staff/organizer to an event; re-model later | Only if you will never run two events' staff at once (unlikely; reusable events is a requirement) |
| Naive local timestamps | Easy to display | Wrong times across zones/DST; painful migration | Never |
| Separate `waitlist` table | Feels intuitive | Drifts from registrations; promotion bugs | Never; use status column |
| Hard-delete everything | Simple | Breaks attendance history/analytics | Acceptable for personal data if attendance is anonymized |
| BaaS default SMTP for auth email | Zero setup | Rate-limited, spam folder on event day | Development only |
| No draft/published schedule state | Fewer screens | Attendees see half-built schedules; changes go live silently | Never for a real event |
| Manual session entry instead of proposals workflow | Gets event #1 running | Organizer retyping | Acceptable for first event if proposals phase slips |
| iOS app = remote URL in a WebView | Fast to ship | 4.2 rejection; no offline | Never for App Store submission |
| Hardcoded academy branding values throughout | Fast | Hard to restyle | Acceptable if centralized in one theme file |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| Supabase (or any BaaS) | Table created without RLS; service-role key in client | RLS on every table; service key only in server functions / env vars |
| Serverless Postgres | Direct connections from each function exhaust limits during burst | Use the transaction-mode pooler connection string |
| Transactional email | Sending from unauthenticated domain | SPF/DKIM/DMARC on academy domain; test to Gmail, Outlook, iCloud |
| Sign in with Apple (if ever) | Ignoring "Hide My Email" relay addresses | Register sender domain with Apple private relay; revoke tokens on deletion |
| APNs / push service | Sandbox vs production mismatch; .p8 key in repo | Managed push service; key in secret store only |
| Calendar export (.ics) | Missing TZID / UTC confusion | Emit TZID for event zone; test import in Apple + Google Calendar |
| Sched data import | Importing real attendee CSV into repo/seed | Import directly into production DB via admin tool; never commit |
| Capacitor/Expo build | Configuring `server.url` to production site | Bundle assets; use live API only for data |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Per-session/per-room queries on schedule page (N+1) | Schedule slow under load | One query or prebuilt JSON per published event; CDN cache | ~200+ simultaneous viewers at registration open |
| Live per-request seat counts via `COUNT(*)` | Slow signup, lock contention | Counter column updated in same transaction | Popular sessions with 100+ concurrent attempts |
| Realtime subscriptions for every attendee (seat counts) | Connection limits hit on free tier | Realtime only for organizer dashboard; attendees poll or refresh | Several hundred concurrent clients on free-tier realtime limits |
| Database paused/cold on free tier | First requests at open time out | Paid tier or keep-alive during event windows | Any project idle for days before signup opens |
| Unindexed `registrations(session_id, status)` / `(user_id)` | Agenda and waitlist queries slow | Index FKs and status lookups | Low thousands of rows; cheap to prevent |

At 200-1,000 attendees, none of this needs exotic infrastructure. A single Postgres with a pooler and a cached schedule is enough. Do not build queues, Redis, or microservices.

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Attendee list (names+emails) readable by any logged-in user | Privacy breach, spam to attendees | RLS; only organizers see emails; staff see names |
| Check-in endpoint lets any user mark attendance | Fake attendance data | Restrict to event staff role for that event |
| Speaker proposal review visible to submitters | Leaks reviewer comments/other proposals | Proposals readable by owner + organizers only |
| Predictable check-in QR (e.g., user ID) | Anyone can check in anyone | Signed/random token per registration |
| Bot/script signups hoarding seats | Real attendees locked out | Require verified email before signup; per-user cap on simultaneous confirmed sessions per time slot |
| Archived events still editable | Historical data tampering | Read-only status for archived events enforced in DB |
| Secrets in public repo | Full database compromise | See Pitfall 5 |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Parallel tracks shown as one long list | Can't see "what's on at 10:00" | Time-slot grid / "Now and Next" view, filter by track/room |
| Agenda doesn't show room prominently | Core value fails ("knowing where to go") | Room name + building/floor big on every agenda item |
| Waitlist position hidden or vague | Anxiety, duplicate support requests | Show "You're #3 on the waitlist"; explain auto-promotion |
| Silent schedule changes | People go to the wrong room | Change banner in agenda + email to affected registrants |
| Allowing overlapping signups | Seat hoarding, empty seats | Block or warn on time conflict |
| Generic look | Academy loses the "it's ours" feeling that motivated the project | Theme tokens (colors, logo, fonts) set early and used everywhere |
| Organizer tools only usable on desktop | Organizers run the event from their phones | Live attendance and check-in views must work on phone |
| No "cancel my spot" button | Seats wasted, waitlist never moves | One-tap cancel, with nudge emails day before |

## "Looks Done But Isn't" Checklist

- [ ] **Signup:** Works for one user, but verify 50 concurrent signups on a 10-seat session yield exactly 10 confirmed.
- [ ] **Waitlist:** Promotion on cancel works, but verify promotion on capacity increase, on account deletion, and that the promoted user is notified.
- [ ] **Schedule:** Displays correctly, but verify with device timezone set to another zone and an event on a DST transition date.
- [ ] **Schedule builder:** Catches room conflicts, but verify speaker double-booking and capacity-larger-than-room.
- [ ] **Auth:** Login works, but verify password/magic-link email arrives in Gmail, Outlook, and iCloud inboxes (not spam) within 1 minute.
- [ ] **Roles:** UI hides admin buttons, but verify an attendee's API token cannot read emails or edit sessions.
- [ ] **Check-in:** Works on Wi-Fi, but verify in airplane mode and that re-sync doesn't duplicate.
- [ ] **Agenda:** Loads, but verify it still shows after going offline.
- [ ] **Account deletion:** Button exists, but verify seats are freed, waitlist promoted, personal data removed, history anonymized.
- [ ] **Reusable events:** New event created, but verify last event's data is archived (read-only) and not mixed into the new event's lists.
- [ ] **Repo:** Code pushed, but verify no `.env`, keys, or real attendee data in git history (run gitleaks on full history).
- [ ] **iOS:** TestFlight build works, but verify bundled (not remote URL), demo account + sample event exist for reviewer, privacy policy URL live, App Privacy labels match SDKs, account deletion reachable.
- [ ] **Data ownership:** Organizer can export registrations and attendance as CSV per event.

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Oversold session discovered | MEDIUM | Freeze signups for that session; move latest registrants to top of waitlist with apology email; fix constraint; or find a bigger room |
| Leaked secret in public repo | MEDIUM | Rotate key immediately; audit access logs; then purge from history (git filter-repo) |
| Leaked attendee data | HIGH | Remove, notify academy leadership, notify affected attendees, check legal obligations |
| Wrong timezones in production | MEDIUM-HIGH | Add event TZ column; migrate stored values with a known-offset script; re-notify attendees |
| App Store 4.2 rejection | MEDIUM | Add native features (push, offline agenda, QR pass), bundle UI, resubmit with reviewer notes; meanwhile PWA serves attendees |
| Account deletion rejection | LOW | Add in-app delete flow; resubmit |
| Event-day login failures | LOW (if prepared) | Staff lookup by name; resend code; paper roster fallback |
| Registration-open outage | MEDIUM | Announce new open time; upgrade DB tier; add caching; reopen |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Secrets/data in public repo (5) | Phase 1: Project setup | `.gitignore`, `.env.example`, GitHub push protection on; gitleaks passes on history |
| Data ownership / account in academy's name (15) | Phase 1: Project setup | Backend and domain accounts owned by academy |
| Timezone/DST (3) | Phase 1-2: Data model / events | Schema has event IANA TZ + timestamptz; DST test passes |
| Role authorization / RLS (6) | Auth & roles phase | Per-role negative tests pass |
| Sign in with Apple scope (9) | Auth & roles phase | Decision recorded: own accounts only in v1 |
| Account deletion (8) | Auth & roles phase (design), iOS phase (verify) | Deletion test frees seats and promotes waitlist |
| Venue login friction (10) | Auth phase + check-in phase | Passwordless code login; real email provider; staff lookup tool |
| Schedule conflicts (11) | Schedule builder phase | Room, speaker, capacity conflicts detected; draft/published states |
| Oversell race (1) | Signup phase | Concurrency test: exactly N of M succeed |
| Waitlist bugs (2) | Signup/waitlist phase | Promotion on cancel, capacity change, deletion; notification sent |
| Traffic burst (4) | Signup phase + Event readiness phase | Load test ~1,000 users/60s passes; pooler configured |
| Offline/poor Wi-Fi (13) | Agenda phase + Check-in phase | Airplane-mode tests pass; paper fallback documented |
| Notifications (14) | Notifications phase (email), iOS phase (push) | Email for promotion/changes; contextual push permission |
| Privacy labels/policy (15) | iOS phase (labels), earlier for policy | Privacy policy live; SDK inventory matches labels |
| 4.2 Minimum functionality (7) | iOS phase | Bundled assets; native push, offline agenda, QR pass; reviewer demo account + sample event |
| Over-scoping / native too early (12) | Roadmap structure | iOS phase only after web survives a real event or full dry run |

## Sources

- Apple App Review Guidelines (4.2, 4.2.2, 4.8 Login Services, 5.1.1(v)) — https://developer.apple.com/app-store/review/guidelines/ (HIGH, fetched 2026-12-29)
- Apple, Offering account deletion in your app — https://developer.apple.com/support/offering-account-deletion-in-your-app/ (HIGH)
- Apple Developer Forums, 4.2 rejection threads for wrapped/Capacitor apps — https://developer.apple.com/forums/thread/812889, https://developer.apple.com/forums/thread/835422, https://developer.apple.com/forums/thread/126359 (MEDIUM, anecdotal)
- Ionic Forum, "Apple 4.2 Minimum Functionality" — https://forum.ionicframework.com/t/apple-4-2-minimum-functionality/189688 (MEDIUM, anecdotal)
- Prisma, Race conditions in serverless apps — https://www.prisma.io/blog/race-conditions-in-serverless-apps (MEDIUM)
- "The bug behind double bookings" — https://dev.to/vjrngn/the-bug-behind-double-bookings-3g20 (MEDIUM)
- "Race-condition-proof booking system with Drizzle and PostgreSQL" — https://dev.to/slotkdev/how-to-build-a-race-condition-proof-booking-system-with-drizzle-orm-and-postgresql-550n (MEDIUM)
- "FOR UPDATE SKIP LOCKED" — https://dev.to/philippesj/for-update-skip-locked-the-postgres-feature-that-saved-my-digital-cloakroom-3dm (MEDIUM)
- iOS Web Push limited to Home Screen web apps (iOS 16.4+): WebKit announcement, training-data knowledge, not re-fetched this session (MEDIUM)
- Supabase free-tier pausing and default SMTP rate limits: training-data knowledge, should be confirmed against current Supabase docs in the stack phase (MEDIUM-LOW)
- Venue Wi-Fi, check-in line, and event-day operational pitfalls: domain experience (MEDIUM)

---
*Pitfalls research for: multi-track conference/symposium organizer (web + iOS)*
*Researched: 2026-12-29*
