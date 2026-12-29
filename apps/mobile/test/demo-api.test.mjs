// Tests what the page says after a request, above all when no answer arrives.
//   node --test apps/mobile/test/demo-api.test.mjs
import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { change, loadPage } from "../src/lib/demo-api.ts";

const SEAT = { status: "confirmed", waitlistPosition: null };
const json = (status, body) => () => new Response(JSON.stringify(body), { status });
const lost = () => Promise.reject(new TypeError("Failed to fetch"));

const view = (me, status = "published") => ({
  session: {
    id: "s", title: "Demo", status, roomId: null, startsAt: 1, endsAt: 2,
    capacity: 5, confirmedCount: me ? 1 : 0, waitlistCount: 0,
  },
  me,
});
const ready = (me, status) => ({ kind: "ready", view: view(me, status), writesOpen: true });

// A pretend server. "saved" is what a reload finds.
let server;
let calls;
beforeEach(() => {
  server = { post: json(200, {}), saved: json(200, view(null)), health: json(200, { demoWrites: true }) };
  calls = { posts: 0, loads: 0 };
  mock.method(globalThis, "fetch", async (url, init = {}) => {
    if (init.method === "POST") {
      calls.posts += 1;
      return server.post(url, init);
    }
    if (String(url).endsWith("/api/health")) return server.health(url, init);
    calls.loads += 1;
    return server.saved(url, init);
  });
});
afterEach(() => {
  mock.restoreAll();
  mock.timers.reset();
});

test("a signup that worked shows the saved state", async () => {
  server.saved = json(200, view(SEAT));
  assert.deepEqual(await change("signup", "s", ready(null)), { state: ready(SEAT), problem: null });
});

for (const [name, post] of [["no answer", lost], ["a 500", json(500, { error: "INTERNAL" })]]) {
  test(`signup, ${name}, but the seat was saved: shows the seat and no error`, async () => {
    server.post = post;
    server.saved = json(200, view(SEAT));
    assert.deepEqual(await change("signup", "s", ready(null)), { state: ready(SEAT), problem: null });
    assert.equal(calls.posts, 1); // reads the state again, does not send again
  });

  test(`cancel, ${name}, but the seat was given away: shows no seat and no error`, async () => {
    server.post = post;
    assert.deepEqual(await change("cancel", "s", ready(SEAT)), { state: ready(null), problem: null });
  });

  test(`signup, ${name}, and nothing was saved: says so`, async () => {
    server.post = post;
    const result = await change("signup", "s", ready(null));
    assert.deepEqual(result.state, ready(null));
    assert.match(result.problem, /not signed up right now/);
  });

  test(`cancel, ${name}, and the seat is still there: says so`, async () => {
    server.post = post;
    server.saved = json(200, view(SEAT));
    const result = await change("cancel", "s", ready(SEAT));
    assert.deepEqual(result.state, ready(SEAT));
    assert.match(result.problem, /still have your spot right now/);
  });

  test(`${name}, and the reload fails too: admits that it does not know`, async () => {
    server.post = post;
    server.saved = lost;
    const signup = await change("signup", "s", ready(null));
    assert.equal(signup.state.kind, "failed"); // this state has a "Try again" button
    assert.equal(signup.state.message, "We could not check whether your sign-up was saved.");
    const cancel = await change("cancel", "s", ready(SEAT));
    assert.equal(cancel.state.kind, "failed");
    assert.equal(cancel.state.message, "We could not check whether your spot was cancelled.");
  });
}

test("saved, but the reload fails: does not hide that it was saved", async () => {
  server.saved = lost;
  const signup = await change("signup", "s", ready(null));
  assert.match(signup.state.message, /^Your sign-up was saved/);
  const cancel = await change("cancel", "s", ready(SEAT));
  assert.match(cancel.state.message, /^Your spot was cancelled/);
});

for (const [error, message] of [
  ["SCHEDULE_CONFLICT", /already have a session at that time/],
  ["NOT_OPEN", /not open for sign-ups/],
]) {
  test(`the server refuses with ${error}: gives the reason`, async () => {
    server.post = json(409, { error });
    const result = await change("signup", "s", ready(null));
    assert.deepEqual(result.state, ready(null));
    assert.match(result.problem, message);
  });
}

test("the session was cancelled in the meantime: shows that", async () => {
  server.post = json(409, { error: "CANCELLED" });
  server.saved = json(200, view(SEAT, "cancelled"));
  const result = await change("signup", "s", ready(null));
  assert.deepEqual(result, { state: ready(SEAT, "cancelled"), problem: null });
});

// A server that accepts the connection and then never answers.
const stuck = (_url, init) =>
  new Promise((_resolve, reject) => {
    init.signal?.addEventListener("abort", () => reject(init.signal.reason));
  });

async function settles(promise) {
  let done = false;
  promise.finally(() => (done = true));
  for (let i = 0; i < 60 && !done; i++) {
    mock.timers.tick(1000);
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.ok(done, "still waiting after 60 seconds");
  return promise;
}

test("a stuck signup stops waiting and checks what was saved", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  server.post = stuck;
  server.saved = json(200, view(SEAT));
  const result = await settles(change("signup", "s", ready(null)));
  assert.deepEqual(result, { state: ready(SEAT), problem: null });
});

test("a stuck page load stops waiting", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  server.saved = stuck;
  assert.equal((await settles(loadPage("s"))).kind, "failed");
});

test("an unknown session is not reported as a failure", async () => {
  server.saved = json(404, { error: "NOT_FOUND" });
  assert.deepEqual(await loadPage("s"), { kind: "unknown" });
});
