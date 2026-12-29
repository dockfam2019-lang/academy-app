# Stack Research

**Domain:** Multi-track conference/symposium organizer (Sched-style): attendee accounts, session signup with capacity + waitlist, speaker proposals, schedule builder, per-session check-in. Ships as mobile-first web app AND a real iOS App Store app.
**Researched:** 2026-12-29
**Confidence:** MEDIUM-HIGH (versions verified against npm registry on 2026-12-29 and official docs; a few integration details are MEDIUM and flagged inline)

---

## TL;DR (the opinionated answer)

**One TypeScript codebase, two halves, all on Cloudflare + Expo:**

1. **Client = one Expo (React Native) app using Expo Router**, built for **iOS (native, via EAS Build)** and **web (react-native-web, exported as a static SPA)**. Same screens, same components, same API client for both. Organizer-only, desktop-heavy screens (schedule builder grid) are **web-only routes** (`*.web.tsx` / Expo DOM components) that the iOS app simply does not show.
2. **Server = one Cloudflare Worker** running **Hono** (API) + **Better Auth** (accounts/sessions) + **Drizzle ORM** on **Cloudflare D1** (SQLite). The same Worker also serves the web build as static assets, so web is same-origin with the API (no CORS, simple cookies).
3. **Realtime = polling first** (TanStack Query refetch intervals), with an optional **Durable Object + hibernatable WebSockets** "live room" per event for the organizer dashboard once v1 works.
4. **Push = expo-notifications + Expo Push Service** (free) to APNs. Email (login codes, waitlist promotion for web users) via **Cloudflare Email Service** (Resend as fallback).
5. **Run cost: about $5/month (Workers Paid) + $99/year (Apple Developer)**, versus Sched's per-event plans (third-party listings show roughly $600-$3,900/yr tiers, and Sched's own marketing says "from $2.50 per attendee", which is about $2,500 for a 1,000-person event).

The owner already runs a Cloudflare Workers app, so this reuses known tooling (wrangler, dashboard, deploy flow) and keeps everything in one account.

---

## The big decision: how to ship web + iOS from one codebase

| Option | Code sharing | App Store 4.2 risk | Beginner fit | Verdict |
|---|---|---|---|---|
| **Expo (React Native) + Expo Router, web via react-native-web** | ~90% UI + 100% logic/API client shared | **Low** - it is a genuinely native app (native navigation, native camera, native push) | High - best-documented RN path, Claude knows it well, EAS handles signing/builds from the cloud | **RECOMMENDED** |
| Capacitor wrapping a web app (React/Vite) | ~100% shared | **Medium-High** - Apple forum threads from 2025-2026 show Capacitor/WebView apps rejected under 4.2 "not sufficiently different from a mobile browsing experience", *even after adding* Core Location, push, sharing | High for web devs | Avoid as primary. Viable only if 4.2 is consciously accepted as a risk. |
| Native SwiftUI app + shared HTTP API, separate web frontend | 0% UI shared (two frontends to build) | Lowest | **Low** - two languages, two UIs, Xcode-only builds; doubles work for a beginner | Avoid |
| PWA only | 100% | N/A (not in the App Store) | High | Fails the hard requirement of a real App Store app. Fine as a bonus (the Expo web build can be installable). |

**Why Expo wins here specifically:**
- The App Store requirement is a hard constraint, and a thin web wrapper for an app whose entire content is "a website schedule" is the textbook 4.2.2 rejection case ("web clippings... not sufficiently different from a mobile browsing experience"). An event app that is literally the same thing as the public website is the riskiest possible wrapper. An Expo app uses native UI components, native tab bar/navigation, native camera QR scanning for check-in, native push, and offline agenda cache - which reviewers recognize as a real app.
- Expo Router gives file-based routing that works on iOS and web from the same `app/` folder, with platform-specific file overrides (`schedule-builder.web.tsx`) when a screen should only exist on web.
- EAS Build compiles and signs iOS builds in the cloud. The owner never has to fight Xcode provisioning profiles manually; EAS Submit uploads to App Store Connect.
- Expo SDK 58 (stable, released 2026-10-15) supports iOS 27, targets React Native 0.88, React 19.3.0.

**Confidence:** HIGH on Expo capabilities (official docs). MEDIUM on 4.2 risk magnitude (Apple does not publish rejection statistics; evidence is Apple Developer Forum threads + guideline text).

---

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended | Confidence |
|---|---|---|---|---|
| **Expo SDK** | 58.x (`expo@58.1.5`, `latest` tag) | iOS + web client runtime and tooling | One codebase -> native iOS + web; EAS cloud builds; most-documented RN path. SDK 59 is in beta (`next` = 59.0.7) - do **not** start on a beta. | HIGH |
| **React Native** | 0.88.2 (pinned by SDK 58) | Native UI layer | Do not install RN 0.89 manually (npm `latest`); Expo pins 0.88.2. Always use `npx expo install` so versions match the SDK. | HIGH |
| **React / React DOM** | 19.3.0 (pinned by SDK 58) | UI library | Pinned by Expo's bundledNativeModules. | HIGH |
| **Expo Router** | ~58.1.2 | File-based routing for iOS + web, deep links | Same routes on both platforms; web URLs like `/events/spring-2027/sessions/abc` work and deep-link into the app. | HIGH |
| **react-native-web** | ~0.21.4 (Expo-pinned; npm latest is 0.22.0 - don't override) | Renders RN components to DOM for the web build | Required for Expo web. | HIGH |
| **Cloudflare Workers** | wrangler 4.177.x | Hosts API + serves web static build | Owner already uses it; $5/mo paid plan includes 10M requests + 30M CPU-ms; **static asset requests are free and unlimited**; scales to signup bursts with zero ops. | HIGH |
| **Hono** | **4.13.x** (latest 4.13.28) | HTTP router/middleware for the Worker API | Tiny, Workers-native, typed routes, the framework Cloudflare and Better Auth both document. **Pin to v4**: Hono 5.0.0 shipped 2026-12-08 (3 weeks ago) with breaking changes (e.g. signed-cookie format); tutorials, Better Auth examples, and Claude's knowledge are all v4. Upgrade later. | HIGH (v4) / MEDIUM (v5 reasoning) |
| **Cloudflare D1** | (managed) | Primary relational database (SQLite) | Relational data (events, rooms, slots, sessions, signups, waitlist, check-ins) fits SQL perfectly. Writes are serialized per database, which makes capacity enforcement race-safe with a single conditional statement. Paid plan includes 25B row reads + 50M row writes/month - a 1,000-person event uses a rounding error of that. Backups via Time Travel (point-in-time restore). | HIGH |
| **Drizzle ORM** | 0.45.4 (stable `latest`) | Typed schema, queries, migrations for D1 | First-class `drizzle-orm/d1` driver; Better Auth's Drizzle adapter accepts `^0.45.2`. **Do not use the 1.0 RC** (`1.0.0-rc.6`) yet. | HIGH |
| **drizzle-kit** | 0.31.11 | Generates SQL migration files | Workflow: `drizzle-kit generate` -> `wrangler d1 migrations apply`. | HIGH |
| **Better Auth** | 1.7.32 | Accounts, sessions, roles | Self-hosted (academy owns the user data - a stated constraint), free, runs on Workers, has an official Expo plugin, Drizzle adapter, email OTP, and admin/role features. No per-MAU fees. | HIGH (core) / MEDIUM (D1 wiring - via Drizzle adapter, there is no native `d1Adapter`) |
| **@better-auth/expo** | 1.7.32 | Native session storage + deep-link auth for Expo | Stores session in `expo-secure-store`, attaches cookie header on native requests. Official docs show SDK 55+ support. | HIGH |
| **TypeScript** | Whatever `create-expo-app` (SDK 58 template) installs | Types across client + server | Do not hand-upgrade to TS 7.x (npm `latest` 7.1.2, the Go-native compiler) until Expo's template adopts it. | MEDIUM |

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---|---|---|---|
| **@tanstack/react-query** | 5.109.x | Server-state cache, polling (`refetchInterval`), optimistic signup UI, refetch-on-focus | Always. This is the "realtime v1": attendees see seat counts refresh on focus + every ~15s; organizer dashboard polls every ~5s. |
| **@tanstack/react-query-persist-client** + `expo-sqlite` kv store (or AsyncStorage) | 5.109.x / ~58.0.20 | Offline cache of "My Agenda" | Phase where personal agenda ships. Conference Wi-Fi is notoriously bad; agenda must open offline. Also strengthens the App Store "real app" case. |
| **zod** | 4.x (4.6.7) | Request validation on the Worker, shared form schemas | Always. Put schemas in a shared package used by both the Worker and the Expo app. |
| **@hono/zod-validator** | latest compatible with Hono 4 | Validate Hono route inputs with zod | Always on API routes. |
| **hono/client (`hc`)** | (ships with hono) | Type-safe API client generated from Hono route types | Use in the Expo app so client calls are typed end-to-end without a codegen step. |
| **expo-notifications** | ~58.1.12 | Register device for push, receive notifications | Waitlist promotion ("You got a seat in X"), session-starting reminders, organizer announcements. |
| **Expo Push Service** (HTTP API; optional `expo-server-sdk` 6.x) | — | Send pushes from the Worker to APNs | Free; 600 notifications/sec/project limit. On Workers, call the HTTP endpoint with `fetch` directly (simpler than the Node SDK). |
| **expo-camera** | ~58.0.15 | QR barcode scanning for check-in | Check-in staff scan attendee QR codes per session. Native camera = strong native feature for review. |
| **react-native-qrcode-svg** (+ `react-native-svg`) | 6.3.x | Render each attendee's personal QR ticket | Attendee "My Ticket" screen; works on web too. |
| **expo-secure-store** | ~58.0.4 | Secure token storage on iOS | Required by Better Auth Expo plugin. |
| **expo-apple-authentication** | ~58.0.3 | Sign in with Apple | **Only if** you add any third-party social login (Google etc.) - App Store Guideline 4.8 then requires offering Sign in with Apple too. Email OTP/password alone does not trigger 4.8. |
| **NativeWind** + **tailwindcss 3.4.x** | nativewind 4.2.7 + tailwindcss 3.4.19 | Tailwind-style styling on iOS + web, academy brand tokens in one config | Recommended for speed with Claude. NativeWind 4 requires Tailwind **v3** (peer `>3.3.0`); do not install Tailwind 4 with it. NativeWind 5 is RC only. Alternative: Uniwind 1.14 (Tailwind 4) - newer, less documented. |
| **@dnd-kit/core** | 6.3.1 | Drag-and-drop for the schedule builder grid | Web-only organizer screen (inside a `.web.tsx` route or an Expo DOM component). Not used in the iOS bundle. |
| **Cloudflare Email Service** (`send_email` binding) | — | Transactional email: login codes, signup confirmation, waitlist promotion for web-only users | Included on Workers Paid: first 3,000 emails/month, then $0.35/1,000. Stays inside Cloudflare (no extra vendor/secret). MEDIUM confidence - one Cloudflare FAQ still labels sending as beta; verify at implementation time. |
| **Resend** (fallback) | resend 6.x | Transactional email if Cloudflare Email Service is unsuitable | **Watch the free-tier trap**: 100 emails/day cap. Registration-day bursts for 1,000 attendees blow through it. Use Pro ($20/mo, 50k, no daily cap) during registration month, or prefer Cloudflare Email Service. |
| **Durable Objects** (SQLite-backed) via `partyserver` 0.5.x / `partysocket` 1.3.x, or raw DO WebSocket Hibernation API | — | Optional: true push-style realtime for organizer live attendance dashboard | Phase after core works. One DO per event; Worker notifies it after each check-in/signup; it broadcasts counts over hibernatable WebSockets (idle connections cost no duration). Available on Free and Paid plans. |
| **Cron Triggers** (Workers) | — | Scheduled jobs: session reminders, waitlist offer expiry, nightly cleanup | When waitlist "offer expires in N minutes" or reminders are built. |

### Development Tools

| Tool | Purpose | Notes |
|---|---|---|
| **EAS CLI** (`eas-cli` 28.x) | Cloud iOS builds, App Store submission, OTA updates | Free plan: 15 iOS builds (low-priority queue), EAS Update to 1,000 MAU, Submit included. Enough for this project; Starter is $19/mo only if queue waits become painful near launch. |
| **expo-dev-client** (~58.0.x) | Custom dev build on a real iPhone | Needed once native modules (camera, push) are added; Expo Go store build may lag SDK 58. |
| **wrangler** 4.177.x | Local dev (`wrangler dev` with local D1), migrations, deploy, secrets | Secrets via `wrangler secret put` - **never in git** (public repo). |
| **Vitest** 5.x + **@cloudflare/vitest-plugin** 1.13.x | Test Worker logic against real D1/DO bindings locally | Critical for the signup/waitlist logic - test concurrency and promotion rules here, not in production. Corrected 2026-12 in Phase 1: this replaces @cloudflare/vitest-pool-workers, which only accepts Vitest 4. |
| **Drizzle Studio** (`drizzle-kit studio`) | Browse/edit DB data | Handy for a beginner to see what's in D1. |
| **GitHub Actions** | Deploy Worker on push to main | Optional; `wrangler deploy` from laptop is fine early on. |
| **pnpm or npm workspaces** | Monorepo: `apps/mobile` (Expo), `apps/api` (Worker), `packages/shared` (zod schemas, types) | Keep it to these three; no Turborepo/Nx needed at this size. |

---

## Installation

```bash
# Monorepo root (npm workspaces): apps/mobile, apps/api, packages/shared

# --- Client (Expo, iOS + web) ---
npx create-expo-app@latest apps/mobile          # SDK 58 template, includes expo-router + TS
rm -rf apps/mobile/.git                         # Corrected 2026-12 in Phase 1: delete the nested repo before the first git add
# Corrected 2026-12 in Phase 1: in apps/mobile/app.json change web.output from "server" to "single"
cd apps/mobile
npx expo install react-dom react-native-web @expo/metro-runtime
npx expo install expo-secure-store expo-notifications expo-camera expo-device expo-constants expo-linking expo-web-browser expo-network expo-sqlite
npx expo install react-native-svg
npm install react-native-qrcode-svg @tanstack/react-query @tanstack/react-query-persist-client zod better-auth @better-auth/expo
npx expo install nativewind react-native-reanimated react-native-safe-area-context
npm install -D tailwindcss@^3.4.19
npm install @dnd-kit/core                         # used only in .web.tsx organizer screens
npm install -D expo-dev-client eas-cli

# --- Server (Cloudflare Worker) ---
cd ../../apps/api
npm install hono@^4.13 @hono/zod-validator zod better-auth @better-auth/expo drizzle-orm@^0.45.4
npm install -D wrangler drizzle-kit@^0.31 @cloudflare/workers-types vitest @cloudflare/vitest-plugin typescript  # Corrected 2026-12 in Phase 1: the Vitest package name
```

Rule of thumb for the beginner: **inside the Expo app, always `npx expo install <pkg>`**, never plain `npm install`, for anything with native code. It picks the version that matches SDK 58.

---

## How the pieces fit (stack-level, see ARCHITECTURE.md for detail)

```
iPhone (Expo native app) ──┐
                           ├── HTTPS ──> Cloudflare Worker (Hono)
Browser (Expo web SPA) ────┘                ├── /api/auth/*  -> Better Auth (sessions in D1)
  (served as static assets                  ├── /api/*       -> business logic -> Drizzle -> D1
   by the same Worker)                      ├── Cron         -> reminders, waitlist expiry
                                            ├── Expo Push API -> APNs -> iPhones
                                            ├── Email Service -> attendee inboxes
                                            └── (later) Durable Object per event -> WebSocket live counts
```

- **Web deploy:** `npx expo export -p web` -> `dist/` -> Worker `assets.directory`, with `not_found_handling = "single-page-application"` and `run_worker_first = ["/api/*"]`. One Worker, one domain, one deploy. Corrected 2026-12 in Phase 1: the SDK 58 template sets `web.output` to `"server"` in `app.json`; it must be `"single"`.
- **Capacity + waitlist correctness (the stack implication):** D1 has no interactive transactions, but it serializes writes and `db.batch([...])` runs statements atomically. Enforce capacity with a single conditional statement (e.g. `INSERT ... SELECT ... WHERE (SELECT COUNT(*) FROM signups WHERE session_id=? AND status='confirmed') < capacity`) and do cancel+promote in one `batch`. This handles 1,000 people hitting "Sign up" in the same minute without overbooking and without a separate queue/lock service. Escalate to a per-event Durable Object (Corrected 2026-12 in Phase 1: per event, because conflict checks span sessions) only if testing shows contention issues (unlikely at this scale).
- **Roles:** Store per-event role assignments (organizer / check-in staff / speaker) in your own `event_roles` table keyed by user + event, rather than one global role, since the same person may be a speaker at one event and staff at another. Better Auth's `admin` plugin can cover the global "academy admin" flag.

---

## Cost Model (why this beats Sched)

| Item | Cost | Notes |
|---|---|---|
| Cloudflare Workers Paid | **$5/month** | Covers Workers, D1, Durable Objects, static assets, email (3,000/mo). A 1,000-attendee event is far below every included quota. |
| Apple Developer Program | **$99/year** | Required for App Store. |
| Expo EAS | **$0** (Free plan) | 15 iOS builds; upgrade to Starter $19/mo for a month only if needed. |
| Expo Push Service | **$0** | Free per Expo docs. |
| Email overage | ~$0.35 per extra 1,000 | Only above 3,000/month. |
| Domain | ~$10-15/year | Optional; can use workers.dev subdomain initially. |
| **Total** | **~$170/year** | vs Sched: third-party listings show ~$600-$3,900/yr plan tiers; Sched markets "from $2.50/attendee" (~$2,500 for 1,000 attendees). Exact Sched quote is LOW confidence - verify with the academy's actual invoice. |

Could it run on the Workers **Free** plan? Technically D1 and SQLite Durable Objects are available on Free, but Free has **daily** hard limits (100k requests/day, 100k D1 row writes/day) where exceeding means requests fail - exactly what a registration-opening burst could hit, and outbound email to arbitrary recipients needs Paid. **Pay the $5.** It is cheap insurance against the one day that matters.

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|---|---|---|
| Expo (RN) for iOS + web | Capacitor + React/Vite web app | If the team decides to accept App Store 4.2 rejection risk in exchange for writing plain web React only. Must then add substantial native-only features and still may need appeals. |
| Expo web build for the public/attendee web app | Separate web app (React Router 8 / Vite) sharing only the API + zod schemas | If the web experience needs SEO-heavy public pages or a very desktop-centric organizer UI that fights react-native-web. Doubles UI work - not for v1. |
| Cloudflare D1 + Drizzle | **Supabase** (Postgres + Auth + Realtime + Edge Functions) | If the owner preferred a hosted dashboard with built-in realtime and row-level security. Strong option, but: free tier projects pause after inactivity (bad for an app used a few times a year), Pro is $25/mo (5x the cost), and it adds a second vendor next to the owner's existing Cloudflare setup. |
| Cloudflare D1 + Drizzle | Firebase (Firestore + Auth + FCM) | If the team wanted zero backend code. Avoided because capacity/waitlist logic in a NoSQL document store needs transactions + careful contention handling, pricing is per-read (hard to predict during bursts), and data export/ownership is clumsier. |
| Better Auth (self-hosted) | Clerk | If the owner wanted prebuilt login UI and was fine with a third-party holding attendee identities. Free tier is generous, but it conflicts with "the academy owns attendee data" and adds a vendor. |
| Better Auth | Supabase Auth / Firebase Auth | Only if adopting those platforms wholesale. |
| Polling (TanStack Query) for realtime v1 | Durable Objects + WebSockets | Upgrade for the organizer live attendance dashboard after v1. Polling is simpler, debuggable, and at <20 organizers polling every 5s costs nothing. |
| Cloudflare Email Service | Resend / Postmark | If Cloudflare Email Service is still beta-gated or deliverability is a problem. Resend Pro $20/mo only during registration months. |
| NativeWind 4 (Tailwind 3) | Uniwind (Tailwind 4) or plain `StyleSheet` + theme file | Plain StyleSheet if styling libs cause build friction; it is boring and always works. |
| Hono 4.13 | Hono 5.0 | After Better Auth/Hono middleware docs and examples catch up (re-evaluate ~Q2 2027). |

---

## What NOT to Use

| Avoid | Why | Use Instead |
|---|---|---|
| **Thin WebView wrapper (Capacitor/Cordova/WKWebView) around the website** as the iOS app | High risk of App Store Guideline 4.2 / 4.2.2 rejection ("not sufficiently different from a mobile browsing experience"); developer forum reports show rejections persisting even after adding push/location | Expo native app |
| **Separate native SwiftUI app + separate web frontend** | Two UIs, two languages, Xcode-centric workflow - too much for a beginner building with Claude | Expo single codebase |
| **Expo Go for production testing** | Store build may lag SDK 58, and it can't include custom native config | `expo-dev-client` development builds via EAS |
| **Expo SDK 59 beta / RN 0.89 / NativeWind 5 RC / Drizzle 1.0 RC / Hono 5.0 (for now)** | Pre-release or brand-new majors; fewer docs, more breakage; Claude's training is thinner on them | SDK 58, RN 0.88.2, NativeWind 4.2.7, Drizzle 0.45.4, Hono 4.13.x |
| **Cloudflare Pages** for the web build | Cloudflare's current direction is Workers + static assets; one Worker serving both API and SPA is simpler and same-origin | Workers static assets |
| **Cloudflare KV for signups/seat counts** | Eventually consistent (up to ~60s propagation) - will oversell sessions | D1 (or a Durable Object) for anything capacity-related |
| **Counting seats on the client / "check then insert" in two queries** | Race condition: two people see "1 seat left" and both get in | Single conditional SQL statement or `db.batch` in D1 |
| **Interactive transactions (`BEGIN ... COMMIT` across awaits) on D1** | Not supported by D1 | `db.batch()` / single-statement logic |
| **Firebase Cloud Messaging / raw APNs integration from scratch** | More setup (certs, tokens, HTTP/2 JWT signing) for no benefit at this scale | Expo Push Service (free, handles APNs; EAS manages the push key) |
| **Web push as a primary channel** | On iOS, web push only works for PWAs added to the home screen - most web users won't receive it | Native push for app users, email for web users |
| **Resend free tier on registration day** | 100 emails/day cap; 1,000 signups => failed login codes/confirmations | Cloudflare Email Service or Resend Pro for that month |
| **Workers Free plan in production** | Daily hard caps cause failures exactly during signup bursts | Workers Paid ($5/mo) |
| **Third-party social login without Sign in with Apple** | Violates App Store Guideline 4.8 | Email OTP/password only, or add Sign in with Apple alongside any social provider |
| **Secrets or attendee exports committed to the repo** | Repo is public | `wrangler secret put`, `.dev.vars` in `.gitignore`, EAS secrets/environment variables |

---

## Stack Patterns by Variant

**If the App Store review pushes back (4.2) even with Expo:**
- Lean on native-only value: offline agenda, QR ticket, staff QR scanner, push reminders for sessions in your agenda, "add session to Calendar" (`expo-calendar`), widgets/Live Activities later.
- Because these are things a browser tab cannot do, and they are genuinely useful at a conference.

**If the schedule builder is painful in react-native-web:**
- Build that one screen as an Expo DOM component (`'use dom'`) or a `.web.tsx` route using plain React DOM + @dnd-kit.
- Because organizers use it on laptops only; it never needs to run natively.

**If live attendance needs to feel instant (sub-second):**
- Add one Durable Object per event using the WebSocket Hibernation API (or `partyserver`), and have the check-in endpoint notify it.
- Because polling at 5s is fine for counts, but a projector "live dashboard" looks better with push updates.

**If an event ever exceeds ~5,000 attendees with a single hot session:**
- Move seat allocation into a per-event Durable Object (single-threaded, strongly consistent), writing results to D1. Corrected 2026-12 in Phase 1: per event, not per session, because conflict checks span sessions.
- Because D1's single-writer serialization becomes the bottleneck long before this project's 1,000-attendee ceiling.

---

## App Store Compliance Items That Affect the Stack

| Requirement | Guideline | Stack implication | Confidence |
|---|---|---|---|
| Not a "web clipping" | 4.2 / 4.2.2 | Native Expo app with native features (above) | MEDIUM (forum evidence) |
| In-app account deletion | 5.1.1(v) | Build a "Delete my account" flow (Better Auth supports user deletion) - needed before first submission | HIGH (long-standing rule; verify current text at submission) |
| Sign in with Apple if any third-party login | 4.8 | Skip social login in v1, or add `expo-apple-authentication` | HIGH |
| Demo account for reviewer | App Review info | Seed a demo event + demo attendee and staff login in production | HIGH |
| Privacy policy URL + privacy "nutrition label" | 5.1 | Host a privacy page on the same Worker | HIGH |
| Push permission prompt with clear purpose | 4.5.4 / HIG | Ask after the user signs up for a session, not on first launch | MEDIUM |

---

## Version Compatibility

| Package A | Compatible With | Notes |
|---|---|---|
| expo@58.1.x | react-native 0.88.2, react 19.3.0, react-native-web ~0.21.4, reanimated 4.7.1, expo-router ~58.1.2 | From Expo's `bundledNativeModules.json` (verified in the published package). Min iOS 16.4, Node >= 22.13. |
| nativewind@4.2.7 | tailwindcss **>3.3.0, v3 line** (3.4.19) | Tailwind 4 needs NativeWind 5 (RC) or Uniwind. |
| better-auth@1.7.32 | drizzle-orm ^0.45.2 or 1.0 RC; drizzle-kit >=0.31.4 | Use `drizzleAdapter(drizzle(env.DB, { schema }), { provider: "sqlite" })`. Better Auth's own `migrate` CLI does not apply to D1 - generate schema with its CLI, then `drizzle-kit generate` + `wrangler d1 migrations apply`. Watch camelCase vs snake_case column mapping. |
| @better-auth/expo@1.7.32 | better-auth@1.7.32 (keep identical versions), expo-secure-store, expo-network | Add the app scheme (e.g. `academy://`) to `trustedOrigins` on the server. |
| hono@4.13.x | better-auth (mount handler on `/api/auth/*` passing `c.req.raw`) | Hono 5 changes signed-cookie format; avoid mixing. |
| drizzle-orm@0.45.4 | Cloudflare D1 (`drizzle-orm/d1`) | Use `db.batch()` for atomic multi-statement writes. |
| Durable Objects (SQLite backend) | Workers Free and Paid | KV-backed DOs require Paid; use SQLite-backed (default for new classes). |

---

## Sources

- npm registry (queried 2026-12-29): versions and dist-tags for expo, react-native, expo-router, hono, drizzle-orm, drizzle-kit, better-auth, @better-auth/expo, nativewind, tailwindcss, uniwind, wrangler, zod, @tanstack/react-query, expo-notifications, expo-camera, partyserver, resend, vitest, eas-cli - HIGH
- Expo SDK 58 `bundledNativeModules.json` (inspected from published `expo@58.1.5` tarball) - HIGH
- [Expo SDK reference (versions table)](https://docs.expo.dev/versions/latest/) - SDK 58 -> RN 0.88, React 19.3.0, min iOS 16.4 - HIGH
- [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) / [Expo SDK 58 page](https://expo.dev/sdk/58) - release 2026-10-15, iOS 27 support - HIGH
- [Expo pricing](https://expo.dev/pricing) - Free plan 15 iOS builds, 1,000 Update MAU, Starter $19/mo - HIGH
- [Expo push notifications FAQ](https://docs.expo.dev/push-notifications/faq/) - push service free, 600/sec limit - HIGH
- [Better Auth Expo integration](https://www.better-auth.com/docs/integrations/expo) - packages, secure store, trustedOrigins, SDK 55+ - HIGH
- [Hono: Better Auth on Cloudflare](https://hono.dev/examples/better-auth-on-cloudflare) and community D1 guides (dev.to, flaviocopes.com) - Drizzle adapter pattern for D1 - MEDIUM
- [Hono v5.0.0 release notes](https://newreleases.io/project/github/honojs/hono/release/v5.0.0) - breaking changes incl. signed cookies; release date from npm 2026-12-08 - MEDIUM
- [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) - $5/mo, 10M requests, static assets free and unlimited - HIGH
- [Cloudflare D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) - free daily limits vs paid monthly inclusions - HIGH
- [Cloudflare Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) - SQLite DOs on Free, WebSocket hibernation billing - HIGH
- [Cloudflare Workers static assets](https://developers.cloudflare.com/workers/static-assets/) - SPA fallback, `run_worker_first` - HIGH
- [Cloudflare Email Service pricing](https://developers.cloudflare.com/email-service/platform/pricing/) - 3,000/mo included on Paid, $0.35/1k; beta label still present in one FAQ - MEDIUM
- [Resend pricing](https://resend.com/pricing) - free 3,000/mo with 100/day cap; Pro $20/mo - HIGH
- Apple Developer Forums on 4.2 rejections of WebView/Capacitor apps: [thread 812889](https://developer.apple.com/forums/thread/812889), [thread 835422](https://developer.apple.com/forums/thread/835422), [thread 829592](https://developer.apple.com/forums/thread/829592), [thread 806726](https://developer.apple.com/forums/thread/806726) - MEDIUM
- [App Review Guidelines (PDF)](https://developer.apple.com/support/downloads/terms/app-review-guidelines/App-Review-Guidelines-English-UK.pdf) - 4.2, 4.8, 5.1.1 - HIGH (re-check current wording at submission)
- [Sched pricing guide](https://sched.com/guide/plans-pricing/), [Capterra Sched pricing](https://www.capterra.com/p/125306/Sched-org/pricing/) - comparison figures - LOW/MEDIUM (third-party numbers vary)

---
*Stack research for: multi-track conference/symposium organizer (web + iOS)*
*Researched: 2026-12-29*
