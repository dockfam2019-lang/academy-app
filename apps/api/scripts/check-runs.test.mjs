// node --test scripts/check-runs.test.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { EXPECTED_ASSERTIONS } from "./check-runs.mjs";

const script = fileURLToPath(new URL("./check-runs.mjs", import.meta.url));
let repo;
let folders = 0;
// first -> testFix -> engineFix, plus "side", which is not a descendant of testFix
const commits = {};

function git(...args) {
  return execFileSync(
    "git",
    ["-C", repo, "-c", "user.name=Test", "-c", "user.email=test@example.com",
      "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args],
    { encoding: "utf8" },
  ).trim();
}
function commitFile(path, text) {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
  git("add", path);
  git("commit", "-q", "-m", path);
  return git("rev-parse", "HEAD");
}

before(() => {
  repo = mkdtempSync(join(tmpdir(), "check-runs-"));
  git("init", "-q", "-b", "main");
  commitFile("apps/api/src/registration/engine.ts", "one");
  commits.first = commitFile("apps/api/scripts/spike.mjs", "one");
  commits.testFix = commitFile("apps/api/scripts/spike.mjs", "two");
  commits.engineFix = commitFile("apps/api/src/registration/engine.ts", "two");
  git("checkout", "-q", "-b", "side", commits.first);
  commits.side = commitFile("apps/api/scripts/other.mjs", "one");
});
after(() => rmSync(repo, { recursive: true, force: true }));

function run(overrides = {}) {
  return {
    runId: `run${Math.random().toString(36).slice(2, 10)}`,
    target: "deployed",
    commit: commits.testFix,
    lostSignups: 0,
    verdict: "PASS",
    assertions: Object.entries(EXPECTED_ASSERTIONS).flatMap(([step, names]) =>
      names.map((name) => ({ step, name, ok: true })),
    ),
    ...overrides,
  };
}
function failedRun(commit, overrides = {}) {
  const r = run({ commit, verdict: "FAIL", ...overrides });
  r.assertions.find((a) => a.step === "signup-burst").ok = false;
  return r;
}

/** Writes the files and runs the script. runs: a list, or { fileNumber: run }. */
function check(runs, results, ...flags) {
  const dir = join(repo, `case-${++folders}`);
  mkdirSync(join(dir, "spike-runs"), { recursive: true });
  const entries = Array.isArray(runs) ? runs.map((r, i) => [i + 1, r]) : Object.entries(runs);
  for (const [n, r] of entries) {
    writeFileSync(join(dir, "spike-runs", `run-${n}.json`), JSON.stringify(r));
  }
  writeFileSync(join(dir, "01-SPIKE-RESULTS.md"), results);
  const result = spawnSync(process.execPath, [script, "--dir", dir, ...flags], {
    encoding: "utf8",
  });
  return { status: result.status, output: result.stdout + result.stderr };
}
function expectVerdict(runs, results, verdict) {
  const { status, output } = check(runs, results);
  assert.match(output, new RegExp(`Verdict from the run files: ${verdict}\\n`));
  return { status, output };
}
const PASS = "Verdict: PASS\n";
const FAIL = "Reason: seats were wrong\nVerdict: FAIL\n";
const INCONCLUSIVE = "Reason: not enough clean runs\nVerdict: INCONCLUSIVE\n";
const earlier = (line, rest = PASS) => `## Earlier runs\n\n${line}\n\n## Not tested\n\n${rest}`;

test("three clean runs give PASS", () => {
  const { status } = expectVerdict([run(), run(), run()], PASS, "PASS");
  assert.equal(status, 0);
  assert.equal(check([run(), run(), run()], PASS, "--require-pass").status, 0);
});

test("a written verdict that differs from the computed one exits 1", () => {
  assert.equal(check([run(), run(), run()], FAIL).status, 1);
  assert.equal(check([run(), run()], PASS).status, 1);
  assert.equal(check([run(), run(), run()], `${PASS}${PASS}`).status, 1);
  assert.equal(check([run(), run(), run()], "no verdict").status, 1);
});

test("FAIL and INCONCLUSIVE are accepted when true, but not with --require-pass", () => {
  const failed = [failedRun(commits.testFix)];
  assert.equal(check(failed, FAIL).status, 0);
  assert.equal(check(failed, FAIL, "--require-pass").status, 1);
  assert.equal(check([run()], INCONCLUSIVE).status, 0);
  assert.equal(check([run()], INCONCLUSIVE, "--require-pass").status, 1);
  assert.equal(check([run()], "Verdict: INCONCLUSIVE\n").status, 1, "needs a reason");
});

test("later clean runs do not cancel an unexplained FAIL", () => {
  const runs = [failedRun(commits.testFix), run(), run(), run()];
  expectVerdict(runs, PASS, "FAIL");
  expectVerdict(runs, earlier("- run-1.json: bad luck"), "FAIL");
});

test("a FAIL caused by the test itself, with a real fix, allows PASS", () => {
  const runs = [failedRun(commits.first), run(), run(), run()];
  const note = `- run-1.json: the runner compared the wrong list. Fix: ${commits.testFix}`;
  assert.equal(expectVerdict(runs, earlier(note), "PASS").status, 0);
});

test("a fix must come after the failed run and be part of the tested code", () => {
  const clean = [run(), run(), run()];
  const note = (commit) => earlier(`- run-1.json: test bug. Fix: ${commit}`);
  expectVerdict([failedRun(commits.testFix), ...clean], note(commits.first), "FAIL"); // older
  expectVerdict([failedRun(commits.testFix), ...clean], note(commits.testFix), "FAIL"); // same
  expectVerdict([failedRun(commits.first), ...clean], note(commits.side), "FAIL"); // not tested
  expectVerdict([failedRun(commits.first), ...clean], note("0".repeat(40)), "FAIL"); // unknown
});

test("a change to the engine is not a test fix", () => {
  const commit = commits.engineFix;
  const runs = [failedRun(commits.first), run({ commit }), run({ commit }), run({ commit })];
  for (const fix of [commits.testFix, commits.engineFix]) {
    expectVerdict(runs, earlier(`- run-1.json: test bug. Fix: ${fix}`), "FAIL");
  }
});

test("mixed commits, a local target or too few runs are not PASS", () => {
  expectVerdict([run({ commit: commits.first }), run(), run()], INCONCLUSIVE, "INCONCLUSIVE");
  expectVerdict([run(), run({ target: "local" }), run()], INCONCLUSIVE, "INCONCLUSIVE");
  expectVerdict([run(), run()], INCONCLUSIVE, "INCONCLUSIVE");
  expectVerdict([run(), run(), run({ verdict: "SLOW" })], INCONCLUSIVE, "INCONCLUSIVE");
});

test("an INVALID run needs an explanation", () => {
  const invalid = run({ verdict: "INVALID" });
  invalid.assertions = [{ step: "naive-control", name: "overbooked", ok: false }];
  const runs = [invalid, run(), run(), run()];
  expectVerdict(runs, PASS, "INCONCLUSIVE");
  expectVerdict(runs, earlier("- run-1.json"), "INCONCLUSIVE");
  expectVerdict(runs, earlier("- run-1.json: the control did not overbook"), "PASS");
});

test("a run marked PASS with a failed assertion or a lost signup counts as FAIL", () => {
  const lying = failedRun(commits.testFix, { verdict: "PASS" });
  expectVerdict([run(), run(), lying], FAIL, "FAIL");
  expectVerdict([run(), run(), run({ lostSignups: 1 })], FAIL, "FAIL");
});

test("a missing run number exits 1 and names it", () => {
  const { status, output } = check({ 1: run(), 3: run(), 4: run(), 5: run() }, PASS);
  assert.equal(status, 1);
  assert.match(output, /run-2\.json is missing/);
});

test("a PASS run without an expected step or assertion exits 1 and names it", () => {
  const noStep = run();
  noStep.assertions = noStep.assertions.filter((a) => a.step !== "mixed-race");
  const first = check([run(), noStep, run()], PASS);
  assert.equal(first.status, 1);
  assert.match(first.output, /run-2\.json is missing: mixed-race\/counters/);

  const noAssertion = run();
  noAssertion.assertions = noAssertion.assertions.filter((a) => a.name !== "promotion-order");
  const second = check([run(), run(), noAssertion], PASS);
  assert.equal(second.status, 1);
  assert.match(second.output, /cancel-and-promote\/promotion-order/);
});
