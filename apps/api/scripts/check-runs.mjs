// Works out the verdict of the deployed database test from the saved run files,
// and checks that the results file says the same.
//   node scripts/check-runs.mjs                 exits 0 when the written verdict is right
//   node scripts/check-runs.mjs --require-pass  also needs that verdict to be PASS
//   --dir <folder>                              another folder with spike-runs/ and the results file
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PHASE_DIR = fileURLToPath(
  new URL("../../../.planning/phases/01-foundation-and-data-layer-spike", import.meta.url),
);
const CLEAN_RUNS_NEEDED = 3;
const COMMIT = /^[0-9a-f]{40}$/;

// The control is supposed to overbook. If it does not, the run proves nothing
// (INVALID), but the database did nothing wrong.
const CONTROL_STEP = "naive-control";

// Every PASS run must contain all of these.
export const EXPECTED_ASSERTIONS = {
  [CONTROL_STEP]: ["overbooked"],
  "signup-burst": ["confirmed", "waitlisted", "no-duplicates", "counter"],
  "repeat-signups": ["rows-unchanged"],
  "cancel-and-promote": [
    "conflicted-has-other-seat",
    "confirmed",
    "waitlisted",
    "cancelled",
    "counter",
    "outbox-rows",
    "promotion-order",
    "conflicted-still-waiting",
  ],
  "mixed-race": ["counters", "within-capacity", "no-duplicates", "nobody-in-both", "seats-filled"],
  "room-overlap": ["sequential", "parallel"],
  cleanup: ["no-rows-left"],
};

// A change here is a change to the thing being tested, not to the test.
const TESTED_CODE = [
  "apps/api/src/registration",
  "apps/api/src/sessions",
  "apps/api/migrations",
].map((path) => `:(top)${path}`);

/** Reads run-1.json, run-2.json and so on, in number order. */
function readRuns(dir, problems) {
  const folder = join(dir, "spike-runs");
  const names = existsSync(folder) ? readdirSync(folder).filter((n) => !n.startsWith(".")) : [];
  const runs = [];
  for (const name of names) {
    const number = Number(name.match(/^run-([1-9]\d*)\.json$/)?.[1]);
    if (!number) {
      problems.push(`unexpected file in spike-runs: ${name}`);
      continue;
    }
    try {
      runs.push({ ...JSON.parse(readFileSync(join(folder, name), "utf8")), number, name });
    } catch {
      problems.push(`${name} is not valid JSON`);
    }
  }
  runs.sort((a, b) => a.number - b.number);

  const last = Math.max(0, ...names.map((n) => Number(n.match(/^run-(\d+)\.json$/)?.[1] ?? 0)));
  for (let n = 1; n <= last; n++) {
    if (!names.includes(`run-${n}.json`)) problems.push(`run-${n}.json is missing`);
  }
  const ids = runs.map((run) => run.runId);
  if (new Set(ids).size !== ids.length) problems.push("two run files have the same runId");
  return runs;
}

function missingAssertions(run) {
  const present = new Set((run.assertions ?? []).map((a) => `${a.step}/${a.name}`));
  return Object.entries(EXPECTED_ASSERTIONS)
    .flatMap(([step, names]) => names.map((name) => `${step}/${name}`))
    .filter((key) => !present.has(key));
}

/** The run's own verdict, unless its details say it really failed. */
function verdictOf(run) {
  const failed = (run.assertions ?? []).filter((a) => a.ok !== true);
  if (run.verdict === "PASS" && failed.length > 0) return "FAIL";
  if (failed.some((a) => a.step !== CONTROL_STEP) || run.lostSignups > 0) return "FAIL";
  return run.verdict;
}

/** What "## Earlier runs" says about each file: { "run-2.json": { cause, fix } }. */
function readEarlierRuns(text) {
  const section = text.split(/^## Earlier runs[ \t]*$/m)[1]?.split(/^## /m)[0] ?? "";
  const notes = {};
  let current;
  for (const line of section.split("\n")) {
    const name = line.match(/\brun-[1-9]\d*\.json\b/)?.[0];
    if (name) current = notes[name] ??= { cause: "", fix: undefined };
    if (!current) continue;
    current.fix ??= line.match(/\bFix: `?([0-9a-f]{7,40})\b/)?.[1];
    current.cause += line
      .replace(/\brun-\d+\.json\b/g, "")
      .replace(/\bFix:.*$/, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ");
  }
  return notes;
}

/** Is this FAIL explained by a mistake in the test, fixed before the tested commit? */
function hasTestFix(dir, run, fix, tested) {
  if (!fix || !COMMIT.test(run.commit) || !COMMIT.test(tested)) return false;
  const git = (...args) => spawnSync("git", ["-C", dir, ...args], { encoding: "utf8" });
  const resolved = git("rev-parse", "--verify", "--quiet", `${fix}^{commit}`);
  const fixCommit = resolved.stdout.trim();
  if (resolved.status !== 0 || fixCommit === run.commit) return false;
  return (
    git("merge-base", "--is-ancestor", run.commit, fixCommit).status === 0 &&
    git("merge-base", "--is-ancestor", fixCommit, tested).status === 0 &&
    git("diff", "--quiet", run.commit, tested, "--", ...TESTED_CODE).status === 0
  );
}

function computeVerdict(dir, runs, notes) {
  const tested = runs.at(-1)?.commit;
  const failures = runs.filter((run) => run.target === "deployed" && verdictOf(run) === "FAIL");
  if (failures.some((run) => !hasTestFix(dir, run, notes[run.name]?.fix, tested))) return "FAIL";

  const clean = (run) => run.target === "deployed" && verdictOf(run) === "PASS";
  const lastRuns = runs.slice(-CLEAN_RUNS_NEEDED);
  const earlier = runs.slice(0, -CLEAN_RUNS_NEEDED);
  const pass =
    lastRuns.length === CLEAN_RUNS_NEEDED &&
    lastRuns.every((run) => clean(run) && COMMIT.test(run.commit) && run.commit === tested) &&
    earlier.every((run) => clean(run) || notes[run.name]?.cause.trim());
  return pass ? "PASS" : "INCONCLUSIVE";
}

/** Returns the computed verdict, the written one, and anything that is wrong. */
export function checkRuns(dir, { requirePass = false } = {}) {
  const problems = [];
  const runs = readRuns(dir, problems);
  for (const run of runs) {
    if (!["PASS", "FAIL", "INVALID", "SLOW"].includes(run.verdict)) {
      problems.push(`${run.name} has no valid verdict`);
    }
    const missing = run.verdict === "PASS" ? missingAssertions(run) : [];
    if (missing.length > 0) problems.push(`${run.name} is missing: ${missing.join(", ")}`);
  }

  const file = join(dir, "01-SPIKE-RESULTS.md");
  const text = existsSync(file) ? readFileSync(file, "utf8").replaceAll("\r\n", "\n") : "";
  if (!text) problems.push("01-SPIKE-RESULTS.md is missing");
  const lines = text.match(/^Verdict:.*$/gm) ?? [];
  const written = lines[0]?.match(/^Verdict: (PASS|FAIL|INCONCLUSIVE)$/)?.[1];
  if (text && (lines.length !== 1 || !written)) {
    problems.push("the results file needs exactly one line: Verdict: PASS, FAIL or INCONCLUSIVE");
  }

  const computed = computeVerdict(dir, runs, readEarlierRuns(text));
  if (written && written !== computed) {
    problems.push(`the results file says ${written}, but the run files give ${computed}`);
  }
  if (computed === "INCONCLUSIVE" && !/^Reason: \S/m.test(text)) {
    problems.push('an INCONCLUSIVE verdict needs a "Reason:" line');
  }
  if (requirePass && computed !== "PASS") problems.push(`PASS is required, got ${computed}`);
  return { runs, computed, written, problems };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--dir");
  const dir = at === -1 ? PHASE_DIR : args[at + 1];
  const { runs, computed, problems } = checkRuns(dir, {
    requirePass: args.includes("--require-pass"),
  });
  for (const run of runs) console.log(`${run.name}: ${verdictOf(run)}`);
  for (const problem of problems) console.error(`Problem: ${problem}`);
  console.log(`Verdict from the run files: ${computed}`);
  process.exit(problems.length === 0 ? 0 : 1);
}
