# Academy App

An app for running the academy's symposiums: many sessions in different rooms at the same time. Organizers will build the schedule, and attendees will sign up for sessions and see where to go. It replaces Sched.

**Where it stands:** there is one demo page where you can sign up for a session, join a waitlist and cancel. Everything in it is made-up demo data. Real accounts come in Phase 2.

## What you need

- [Node.js](https://nodejs.org) 22.19 or newer. Check with `node --version`.
- git. Check with `git --version`.
- gitleaks, which looks for passwords before they are committed. On a Mac with [Homebrew](https://brew.sh): `brew install gitleaks`

You do not need a Cloudflare account to run the app on your own computer.

## First-time setup

On GitHub, click the green **Code** button and copy the HTTPS address. Then run these in a terminal, with that address in the first line:

```bash
git clone <the address you copied> academy-app
cd academy-app
npm install
npm run dev
```

`npm install` also switches on the commit check described below. `npm run dev` builds the page, sets up a small database on your computer and starts the app. It is ready when the terminal says `Ready on http://localhost:8787`.

Open http://localhost:8787. You should see "Demo with made-up data" and a session with **12 of 30 seats**. Click **Sign up** and it becomes 13. Click **Cancel my spot** and it goes back to 12.

To see a full session with a waitlist, open http://localhost:8787/sessions/demo-session-full.

Press Ctrl+C in the terminal to stop the app.

## Everyday commands

Run these from the main folder.

| Command | What it does |
|---|---|
| `npm run dev` | Builds the page and runs everything on http://localhost:8787. Run it again to see page changes |
| `npm run dev:api` and `npm run dev:web` | For working on the page: run each in its own terminal, `dev:api` first, and open http://localhost:8081. Page changes show up as you save |
| `npm run check` | Runs every check: secret guard, types, server and page tests, web build and a full test of the running app. Run it before you push; GitHub runs it too |
| `npm run seed` | Adds the demo data to your local database. Safe to run twice |
| `npm run deploy:dev` | Puts the current code on the development site. See "Deploying" |

`dev:api` uses the local database that `npm run dev` sets up, so run `npm run dev` at least once first.

To start over with fresh demo data, stop the app, delete the folder `apps/api/.wrangler/state` and run `npm run dev`.

## Where things live

| Folder | What is in it |
|---|---|
| `apps/mobile` | The pages people see (Expo). The same code will become the iOS app |
| `apps/api` | The server (a Cloudflare Worker) and the database |
| `packages/shared` | The data shapes that both of them use |

`apps/api/src/registration/engine.ts` is the only place that may change who has a seat. Signing up, cancelling and moving people up from the waitlist all go through it. That is what keeps a session from being overbooked, so never write to the `registrations` table from anywhere else. Publishing a session and changing its number of seats go through it too, because both can give seats to people who are waiting.

Plans and decisions are in `.planning`. The reason for choosing the database is in `.planning/PROJECT.md`, under Key Decisions.

## Never commit these

This repo is public. Anyone can read it, including everything that was ever in it.

- Passwords, keys and tokens (`.env`, `.dev.vars`, `.p8` and similar files)
- Attendee lists (`.csv`, Excel and Numbers files), and archives that could hold them (`.zip`, `.gz`, `.bak`)
- Database copies (`.sql`, `.dump`, `.sqlite`)

A check runs on every commit and stops it if it finds one of these files, text that looks like a password, or an email address in a `.json`, `.txt` or `.sql` file. Addresses at `example.com` are fine. The list of file names is in `scripts/check-names.sh`. GitHub runs the same check on everything that was ever committed; `bash scripts/scan-history.sh` runs it on your computer. If it stops you, take the file out with `git restore --staged <file>`. Do not get around it with `--no-verify`.

**If a secret gets out, cancel it at the provider first** (for example, delete the token in the Cloudflare dashboard) and make a new one. Deleting it from the repo is not enough, because copies may already exist.

## Changing the database

1. Edit `apps/api/src/db/schema.ts`.
2. Create the migration, which is the file that makes the change. Use lowercase letters, digits and underscores in the name:

   ```bash
   cd apps/api
   npx drizzle-kit generate --name add_rooms
   cd ../..
   ```

3. Read the new file in `apps/api/migrations`. If it contains `__new_`, it rebuilds a table, and it must not be used as it is:
   - It silently deletes the table's triggers, which keep the seat counts right. They must be created again in the same file.
   - It can fail when other tables point at the rebuilt one, as `registrations` does at `sessions`.

   `0002_session_rules.sql` shows how to do it safely, and `apps/api/test/migration.test.ts` shows how to prove that no row is lost.
4. Apply it to your local database with `npm run db:migrate:local`, then run `npm run check`.
5. When that passes, apply it to the shared development database, `academy-dev`. This needs the setup under "Deploying":

   ```bash
   npm run check:account
   cd apps/api
   npx wrangler d1 migrations apply academy-dev --remote
   cd ../..
   ```

Never edit a migration that has already been applied. Make a new one instead.

## Deploying

Only needed if you look after the development site.

1. Log in: `npx wrangler login`
2. Create the file `apps/api/.env` with this line. The account ID is in the Cloudflare dashboard, and this file must stay out of git:

   ```
   CLOUDFLARE_ACCOUNT_ID=<the account ID>
   ```

3. Run `npm run deploy:dev`. It first checks that you are logged in to the right account.

Sign-ups are switched off on the development site, because nobody can log in yet. Leave them off, and keep real attendee data out of it until accounts exist.

## The real event

The real schedule has real names in it, so it never goes to GitHub. It lives in `apps/api/private/`, which Git ignores.

- `node apps/api/scripts/parse-event.mjs <file.md>` turns the written schedule into `private/event.json`.
- `npm run event` loads it into the database on this computer. `npm run dev` does this for you.
- `npm run event -- --reset` starts over. It deletes every edit and sign-up for that event.

Without that file, the app shows a made-up sample event.

## Teachers

A teacher edits the event at `/organize`, after opening a private link once. There is no password: anyone with the link can edit.

- `npm run teacher -- "Name"` makes a link for this computer. Add `--remote` for the public site.
- `npm run teacher -- --list` shows who has a link.
- `npm run teacher -- --revoke "Name"` turns that person's links off.

A new event is hidden until the teacher presses "Open the site to everyone".
