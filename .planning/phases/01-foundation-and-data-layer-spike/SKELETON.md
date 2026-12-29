# Walking Skeleton — Academy App

**Phase:** 1
**Generated:** 2026-12-29
**Built in:** plan 01-01 (local), deployed in plan 01-03

## Capability Proven End-to-End

> A visitor opens a page served by the Worker, sees a made-up session with "12 of 30 seats", clicks Sign up, and the new count is saved in D1 through the real registration engine.

## Architectural Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Framework | Expo SDK 58 with Expo Router; web output `single` | One codebase for web now and iOS later. `single` gives a static app the Worker can serve |
| API | One Cloudflare Worker with Hono 4.13 | Serves the web build and `/api/*` from the same address, so no CORS when deployed |
| Data layer | Cloudflare D1 with Drizzle for schema and migrations, and commented raw SQL for seat changes. **Provisional until plan 01-07 records the deployed evidence** | Atomic batches, triggers and a CHECK enforce the seat rules. Fallbacks: per-event Durable Object on D1, then Postgres via Hyperdrive |
| Seat changes | Only `apps/api/src/registration/engine.ts` writes registrations | One place to reason about races. Counter lives in triggers, so no code path can forget it |
| Side effects | `outbox` row in the same batch as the promotion | Nothing sends yet; later phases read it |
| Auth | None in Phase 1. A fake visitor id, labelled as a demo on the page | Phase 2 adds email codes and must take the user from the session, never from the request |
| Public writes | Closed by default: 404 unless `DEMO_WRITES` is on, which only the local dev script and tests set | The dev site is public |
| Deployment target | Worker `academy-app-dev` and D1 `academy-dev` on the user's own Cloudflare account, fake data only | Approved 2026-12-29. Move to an academy account before real emails are stored. The account id and dev URL live only in the ignored file `apps/api/.env`; preview URLs are off |
| Tests | Vitest 5 with `@cloudflare/vitest-plugin` (real local D1), plus an end-to-end smoke script | `vitest-pool-workers` does not accept Vitest 5 |
| Directory layout | `apps/mobile`, `apps/api`, `packages/shared`, npm workspaces | Three folders are enough; no Turborepo or Nx |
| Secret safety | `.gitignore`, `.githooks/pre-commit`, CI scan, GitHub push protection | Public repo |

## Stack Touched in Phase 1

- [ ] Project scaffold (workspaces, TypeScript check, test runner, web build). No separate linter: type checking and tests are the checks in this phase
- [ ] Routing — `/`, `/sessions/[id]`, `/api/*`
- [ ] Database — read the demo session, write a signup
- [ ] UI — Sign up button wired to the API
- [ ] Deployment — `npm run dev` locally, and `academy-app-dev` on workers.dev

## Out of Scope (Deferred to Later Slices)

- Accounts, sign-in, roles, events and timezones (Phase 2)
- Better Auth on D1 through Drizzle: not tested in Phase 1, first thing to confirm in Phase 2
- Rooms, tracks and session editing screens (Phases 3 and 4)
- Academy branding and any design system (Phase 2 onward)
- Signup opening times and idempotency keys (Phase 6)
- Stranded seats after a conflict clears (Phase 7, pinned by a test)
- Sending emails or notifications from the outbox (Phase 8 onward)
- Custom domain, paid Workers plan, staging and production environments
- Load above 200 parallel signups (Phase 10)

## Subsequent Slice Plan

- Phase 2: sign in with an email code; organizers create branded events
- Phase 3: rooms, sessions and speakers
- Phase 4: conflict-free schedule builder and publishing
- Phase 5: browse the schedule and build an agenda
- Phase 6: real session signup on this engine
- Phase 7: waitlist and automatic promotion on this engine
- Phase 8: schedule changes and email
- Phase 9: check-in and live attendance
- Phase 10: load test and dry run
- Phase 11: iOS app
