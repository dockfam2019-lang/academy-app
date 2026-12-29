// TEMPORARY. The database test over HTTP, removed in plan 01-07.
//   node --env-file=.dev.vars scripts/spike.mjs http://localhost:8787 --out <file>
//   node --env-file=.dev.vars scripts/spike.mjs --deployed --out <file>
//   node --env-file=.dev.vars scripts/spike.mjs --deployed --expect-closed
// The summary never contains the token or the address of the site.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual, parseArgs } from "node:util";

const SEATS = 30;
const PEOPLE = 200;
const SLOW_MS = 3000;
const MAX_RETRIES = 3;
const root = fileURLToPath(new URL("../../..", import.meta.url));

function refuse(reason) {
  console.error(reason);
  process.exit(2);
}

// ---- Options ----

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    deployed: { type: "boolean", default: false },
    "expect-closed": { type: "boolean", default: false },
    out: { type: "string" },
  },
});
const token = process.env.SPIKE_TOKEN ?? "";
if (token.length < 32) refuse("SPIKE_TOKEN is missing. Run with: node --env-file=.dev.vars");

let base = positionals[0];
if (options.deployed) {
  const file = new URL("../.env", import.meta.url);
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  base = text.match(/^ACADEMY_DEV_URL=(.*)$/m)?.[1].trim().replace(/^["']|["']$/g, "");
  if (!base) refuse("ACADEMY_DEV_URL is missing from apps/api/.env");
} else if (!base || !["localhost", "127.0.0.1"].includes(new URL(base).hostname)) {
  refuse("Give a localhost address, or use --deployed.");
}

// ---- Requests ----

const steps = {}; // measurements per step
let halted = false; // set when Cloudflare says a limit was reached
let lostSignups = 0; // real signups without a final answer, not counting those a limit stopped

async function sendOnce(method, path, body) {
  const response = await fetch(new URL(path, base), {
    method,
    headers: { "content-type": "application/json", "x-spike-token": token },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    // Not from our API, for example an error page from Cloudflare.
  }
  return { status: response.status, json };
}

/**
 * Sends one request and measures it. Retries only after a network error or a
 * 5xx answer. Returns { status, json }, or null if there was never an answer.
 */
async function send(step, method, path, body) {
  const stats = (steps[step] ??= {
    requests: 0, firstTryFailures: 0, retries: 0, lost: 0, statuses: {}, errors: {}, times: [],
  });
  stats.requests += 1;
  const started = performance.now();
  let answer = null;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      if (halted) break;
      stats.retries += 1;
      await sleep(200 * 2 ** attempt * (0.5 + Math.random()));
    }
    let failure;
    try {
      const result = await sendOnce(method, path, body);
      if (result.status === 429) halted = true;
      if (result.status < 500) {
        answer = result;
        break;
      }
      failure = `HTTP ${result.status}`;
    } catch (error) {
      // Only the code: the full message can contain the host name.
      failure = String(error.cause?.code ?? error.name);
    }
    stats.errors[failure] = (stats.errors[failure] ?? 0) + 1;
    if (attempt === 0) stats.firstTryFailures += 1;
  }
  stats.times.push(performance.now() - started);
  const status = answer?.status ?? "none";
  stats.statuses[status] = (stats.statuses[status] ?? 0) + 1;
  // Only 200, 201 and 409 are real answers from the engine to a valid request.
  if (![200, 201, 409].includes(answer?.status)) {
    stats.lost += 1;
    if (path === "/api/demo/signup" && !halted) lostSignups += 1;
  }
  return answer;
}

/** Many requests at the same moment. */
async function sendAll(step, requests) {
  const answers = await Promise.all(requests.map((args) => send(step, ...args)));
  if (halted) throw new Error("stopped: Cloudflare answered 429, a limit was reached");
  return answers;
}

async function mustSend(step, ...args) {
  const [answer] = await sendAll(step, [args]);
  if (!answer || answer.status >= 300) {
    throw new Error(`${step}: ${args[0]} got ${answer?.status ?? "no answer"}`);
  }
  return answer.json;
}

const signup = (sessionId, userId) => ["POST", "/api/demo/signup", { sessionId, userId }];
const cancel = (sessionId, userId) => ["POST", "/api/demo/cancel", { sessionId, userId }];

// These change nothing. An open route answers 400, a closed one 404.
const BAD = "BAD-RUN-ID";
const PROBES = [
  ["POST", "/api/spike/runs", {}],
  ["POST", "/api/spike/naive-signup", {}],
  ["POST", "/api/spike/capacity", {}],
  ["GET", `/api/spike/runs/${BAD}/state`],
  ["DELETE", `/api/spike/runs/${BAD}`],
  ["POST", "/api/demo/signup", {}],
  ["POST", "/api/demo/cancel", {}],
  ["POST", "/api/demo/sessions", {}],
];

/** Waits until every probe gives this answer three times in a row. */
async function waitForProbes(status, error, seconds, copies = 1) {
  const deadline = Date.now() + seconds * 1000;
  let good = 0;
  let last;
  while (good < 3) {
    const requests = Array.from({ length: copies }, () => PROBES).flat();
    const answers = await Promise.all([
      // The site itself must be up, or a 404 would prove nothing.
      sendOnce("GET", "/api/health").then((a) => a.status === 200 && a.json?.ok === true),
      ...requests.map((args) =>
        sendOnce(...args).then((a) => a.status === status && a.json?.error === error),
      ),
    ].map((p) => p.catch(() => false)));
    last = `${answers.filter(Boolean).length} of ${answers.length} probes as expected`;
    good = answers.every(Boolean) ? good + 1 : 0;
    if (good < 3 && Date.now() > deadline) return { ok: false, last };
    if (good < 3) await sleep(1000);
  }
  return { ok: true, last };
}

if (options["expect-closed"]) {
  const { ok, last } = await waitForProbes(404, "NOT_FOUND", 60);
  console.log(`${ok ? "Closed" : "NOT CLOSED"}: ${last}`);
  process.exit(ok ? 0 : 1);
}

// ---- The run ----

if (!options.out) refuse("Give a file for the summary: --out <file>");
if (existsSync(options.out)) refuse("The --out file already exists. Runs are never overwritten.");
if (!existsSync(dirname(options.out))) refuse("The folder for the --out file does not exist.");
const git = (...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
if (options.deployed && git("status", "--porcelain", "apps", "packages")) {
  refuse("There are uncommitted changes in apps or packages. Commit and deploy them first.");
}

const summary = {
  runId: randomBytes(6).toString("hex"),
  startedAt: new Date().toISOString(),
  target: options.deployed ? "deployed" : "local",
  commit: git("log", "-1", "--format=%H", "--", "apps", "packages"),
  assertions: [],
};
const runPath = `/api/spike/runs/${summary.runId}`;
const rows = { registrations: 0, seatChanges: 0, outbox: 0, naive: 0, sessions: 0 };

function assertThat(step, name, expected, actual, ok = isDeepStrictEqual(expected, actual)) {
  summary.assertions.push({ step, name, expected, actual, ok });
  console.log(`${ok ? "ok  " : "FAIL"}  ${step}: ${name}`);
}

/** Reads what is really in the database. */
async function snapshot() {
  const state = await mustSend("snapshots", "GET", `${runPath}/state`);
  rows.registrations = Math.max(rows.registrations, state.registrations.length);
  rows.outbox = Math.max(rows.outbox, state.outbox.length);
  rows.naive = Math.max(rows.naive, state.naive.total);
  rows.sessions = Math.max(rows.sessions, state.sessions.length);
  const cancelled = state.registrations.filter((r) => r.status === "cancelled").length;
  rows.seatChanges = Math.max(rows.seatChanges, cancelled + state.outbox.length);

  const users = (id, status) =>
    state.registrations.filter((r) => r.sessionId === id && r.status === status)
      .map((r) => r.userId); // already in signup order
  return {
    ...state,
    users,
    session: (id) => state.sessions.find((s) => s.id === id),
    duplicates(id) {
      const active = [...users(id, "confirmed"), ...users(id, "waitlisted")];
      return active.length - new Set(active).size;
    },
  };
}

function shuffle(items) {
  return items.map((item) => ({ item, key: Math.random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);
}
const people = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix}-${i}`);

async function runSteps() {
  // Right after a deploy, some places still have the old version or no secret.
  const ready = await waitForProbes(400, "INVALID_REQUEST", 120, 5);
  if (!ready.ok) throw new Error(`the site was not ready: ${ready.last}`);

  const ids = await mustSend("setup", "POST", "/api/spike/runs", { runId: summary.runId });

  let step = "naive-control";
  await sendAll(step, people("naive", PEOPLE).map((userId) =>
    ["POST", "/api/spike/naive-signup", { sessionId: ids.naive, userId }]));
  let state = await snapshot();
  const { confirmed: overbooked } = state.naive;
  assertThat(step, "overbooked", `more than ${SEATS}`, overbooked, overbooked > SEATS);

  step = "signup-burst";
  const crowd = people("user", PEOPLE);
  await sendAll(step, crowd.map((userId) => signup(ids.a, userId)));
  state = await snapshot();
  assertThat(step, "confirmed", SEATS, state.users(ids.a, "confirmed").length);
  assertThat(step, "waitlisted", PEOPLE - SEATS, state.users(ids.a, "waitlisted").length);
  assertThat(step, "no-duplicates", 0, state.duplicates(ids.a));
  assertThat(step, "counter", SEATS, state.session(ids.a).confirmedCount);
  const seated = state.users(ids.a, "confirmed");
  const line = state.users(ids.a, "waitlisted");

  step = "repeat-signups";
  const burst = state;
  const repeats = [...seated.slice(0, 10), ...line.slice(0, 10)];
  await sendAll(step, repeats.map((userId) => signup(ids.a, userId)));
  state = await snapshot();
  const known = new Map(burst.registrations.map((r) => [r.id, r]));
  const compare = (s, changed) => ({
    confirmed: s.users(ids.a, "confirmed").length,
    waitlisted: s.users(ids.a, "waitlisted").length,
    counter: s.session(ids.a).confirmedCount,
    changedRows: changed,
  });
  assertThat(step, "rows-unchanged", compare(burst, 0), compare(
    state,
    state.registrations.filter((r) => !isDeepStrictEqual(r, known.get(r.id))).length +
      Math.max(0, known.size - state.registrations.length),
  ));

  step = "cancel-and-promote";
  const conflicted = line[2];
  await sendAll("conflict-setup", [signup(ids.b, conflicted)]);
  state = await snapshot();
  assertThat(step, "conflicted-has-other-seat", [conflicted], state.users(ids.b, "confirmed"));
  const expected = state.users(ids.a, "waitlisted").filter((u) => u !== conflicted).slice(0, 10);
  await sendAll(step, seated.slice(0, 10).map((userId) => cancel(ids.a, userId)));
  state = await snapshot();
  const promotions = state.outbox.filter((o) => o.sessionId === ids.a);
  assertThat(step, "confirmed", SEATS, state.users(ids.a, "confirmed").length);
  assertThat(step, "waitlisted", PEOPLE - SEATS - 10, state.users(ids.a, "waitlisted").length);
  assertThat(step, "cancelled", 10, state.users(ids.a, "cancelled").length);
  assertThat(step, "counter", SEATS, state.session(ids.a).confirmedCount);
  assertThat(step, "outbox-rows", 10, promotions.length);
  assertThat(step, "promotion-order", expected, promotions.map((o) => o.userId));
  assertThat(step, "conflicted-still-waiting", true,
    state.users(ids.a, "waitlisted").includes(conflicted));

  // The same mix as test/invariants.test.ts: M1 starts full with 15 waiting.
  step = "mixed-race";
  await sendAll("mixed-setup", people("mix-first", 45).map((userId) => signup(ids.m1, userId)));
  state = await snapshot();
  const first = state.users(ids.m1, "confirmed");
  const waiting = state.users(ids.m1, "waitlisted");
  const both = [...people("mix-both", 30), ...waiting.slice(0, 5)];
  const onlyOne = people("mix-m1", 30).map((userId) => signup(ids.m1, userId));
  await sendAll(step, shuffle([
    ...onlyOne,
    ...people("mix-m2", 30).map((userId) => signup(ids.m2, userId)),
    ...both.flatMap((userId) => [signup(ids.m1, userId), signup(ids.m2, userId)]),
    ...first.slice(0, 10).map((userId) => cancel(ids.m1, userId)),
    ...both.slice(0, 10).map((userId) => cancel(ids.m2, userId)), // may have nothing yet
    ["POST", "/api/spike/capacity", { sessionId: ids.m1, capacity: 35 }],
  ]));
  state = await snapshot();
  const mixed = [ids.m1, ids.m2].map((id) => ({
    seats: state.users(id, "confirmed").length, ...state.session(id),
  }));
  const inM2 = new Set(state.users(ids.m2, "confirmed"));
  assertThat(step, "counters", mixed.map((m) => m.seats), mixed.map((m) => m.confirmedCount));
  assertThat(step, "within-capacity", "at most [35, 20]", mixed.map((m) => m.seats),
    mixed[0].seats <= 35 && mixed[1].seats <= 20 && mixed.every((m) => m.seats <= m.capacity));
  assertThat(step, "no-duplicates", 0, state.duplicates(ids.m1) + state.duplicates(ids.m2));
  assertThat(step, "nobody-in-both", [],
    state.users(ids.m1, "confirmed").filter((userId) => inM2.has(userId)));
  // Far more people want a seat than there are seats, so none may be left over.
  assertThat(step, "seats-filled", [35, 20], mixed.map((m) => m.seats));

  step = "room-overlap";
  const { room } = ids;
  const hour = room.endsAt - room.startsAt;
  const create = (name, startsAt) => ["POST", "/api/demo/sessions", {
    id: `spike-${summary.runId}-${name}`, title: "Spike room", eventId: room.eventId,
    roomId: room.roomId, startsAt, endsAt: startsAt + hour, capacity: 10,
  }];
  const created = (s, prefix) => s.sessions.map((x) => x.id.replace(`spike-${summary.runId}-`, ""))
    .filter((name) => name.startsWith(prefix));
  await sendAll(step, [create("seq-first", room.startsAt)]);
  await sendAll(step, [create("seq-overlap", room.startsAt + hour / 2)]);
  await sendAll(step, [create("seq-next", room.startsAt + hour)]);
  state = await snapshot();
  assertThat(step, "sequential", ["seq-first", "seq-next"], created(state, "seq-"));
  await sendAll(step, people("par", 20).map((name) => create(name, room.startsAt + 3 * hour)));
  state = await snapshot();
  assertThat(step, "parallel", 1, created(state, "par-").length);
}

async function cleanUp() {
  await send("cleanup", "DELETE", runPath);
  const state = await snapshot();
  assertThat("cleanup", "no-rows-left",
    { sessions: 0, registrations: 0, outbox: 0, orphanOutbox: 0, naive: 0 },
    {
      sessions: state.sessions.length, registrations: state.registrations.length,
      outbox: state.outbox.length, orphanOutbox: state.orphanOutbox, naive: state.naive.total,
    });
}

const clean = (text) => String(text).replaceAll(token, "<token>")
  .replaceAll(new URL(base).host, "<host>").replaceAll(new URL(base).hostname, "<host>");

const problems = [];
for (const part of [runSteps, cleanUp]) {
  try {
    await part();
  } catch (error) {
    problems.push(clean(error.message));
  }
}

/** The value that this share of the sorted times is at or below. */
const percentile = (sorted, share) => Math.round(sorted[Math.ceil(sorted.length * share) - 1]);

summary.finishedAt = new Date().toISOString();
summary.steps = Object.fromEntries(Object.entries(steps).map(([name, { times, ...counts }]) => {
  const sorted = times.toSorted((a, b) => a - b);
  return [name, {
    ...counts, p50Ms: percentile(sorted, 0.5), p95Ms: percentile(sorted, 0.95),
    maxMs: percentile(sorted, 1),
  }];
}));
const total = (key) => Object.values(steps).reduce((sum, s) => sum + s[key], 0);
summary.firstTryFailures = total("firstTryFailures");
summary.retries = total("retries");
summary.lostRequests = total("lost");
summary.lostSignups = lostSignups;
// An estimate: each index counts as a written row, on insert and on delete.
summary.estimatedRowsWritten = rows.registrations * 11 + rows.seatChanges * 6 +
  rows.outbox * 4 + rows.naive * 2 + rows.sessions * 6;
if (problems.length > 0) summary.errors = problems;

const wrong = summary.assertions.filter((a) => !a.ok);
const burstP95 = summary.steps["signup-burst"]?.p95Ms;
if (wrong.some((a) => a.step !== "naive-control") || lostSignups > 0) {
  summary.verdict = "FAIL";
} else if (wrong.length > 0 || problems.length > 0) {
  summary.verdict = "INVALID";
} else {
  summary.verdict = burstP95 > SLOW_MS ? "SLOW" : "PASS";
}

const text = clean(`${JSON.stringify(summary, null, 2)}\n`);
writeFileSync(options.out, text, { flag: "wx" }); // wx: fail rather than overwrite
for (const problem of problems) console.log(`error: ${problem}`);
console.log(`signup burst: p50 ${summary.steps["signup-burst"]?.p50Ms} ms, p95 ${burstP95} ms`);
console.log(`first-try failures ${summary.firstTryFailures}, retries ${summary.retries}, ` +
  `lost ${summary.lostRequests}, rows written about ${summary.estimatedRowsWritten}`);
console.log(`Verdict: ${summary.verdict}`);
process.exit(summary.verdict === "PASS" ? 0 : 1);
