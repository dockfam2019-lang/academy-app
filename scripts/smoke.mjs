// End-to-end smoke test.
//   node scripts/smoke.mjs               starts a throwaway local copy and tests everything
//   node scripts/smoke.mjs --url <base>  read-only checks against a running site
//   node scripts/smoke.mjs --deployed    same, using ACADEMY_DEV_URL from apps/api/.env
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const apiDir = join(root, "apps/api");
const wrangler = join(root, "node_modules/wrangler/bin/wrangler.js");
const PORT = 8799;
const env = { ...process.env, WRANGLER_HIDE_BANNER: "true" };
const VISITOR = "demo-visitor";
const SESSION_URL = `/api/demo/sessions/demo-session?userId=${VISITOR}`;

let failures = 0;
async function check(name, run) {
  try {
    await run();
    console.log(`PASS  ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL  ${name}: ${error.message}`);
  }
}

function expectEqual(actual, expected, what) {
  if (actual !== expected) throw new Error(`${what}: expected ${expected}, got ${actual}`);
}

// Every request has a time limit so a stuck server cannot hang the test.
function request(base, path, init = {}) {
  return fetch(new URL(path, base), { signal: AbortSignal.timeout(15_000), ...init });
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    throw new Error(`status ${response.status}, but the body is not JSON`);
  }
}

function postSignup(base) {
  return request(base, "/api/demo/signup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sessionId: "demo-session", userId: VISITOR }),
  });
}

async function expectSeats(base, confirmed) {
  const response = await request(base, SESSION_URL);
  expectEqual(response.status, 200, "status");
  const { session } = await readJson(response);
  expectEqual(session?.status, "published", "session status");
  expectEqual(session?.confirmedCount, confirmed, "confirmed seats");
  expectEqual(session?.capacity, 30, "capacity");
}

async function readChecks(base) {
  for (const path of ["/", "/sessions/demo-session"]) {
    await check(`${path} returns the web app`, async () => {
      // These headers are what a browser sends when someone opens a page.
      const response = await request(base, path, {
        headers: { accept: "text/html", "sec-fetch-mode": "navigate" },
      });
      expectEqual(response.status, 200, "status");
      if (!(await response.text()).includes('id="root"')) {
        throw new Error("the page does not contain the app root");
      }
    });
  }
  await check("/api/health answers ok", async () => {
    const response = await request(base, "/api/health");
    expectEqual(response.status, 200, "status");
    expectEqual((await readJson(response)).ok, true, "ok");
  });
  await check("unknown /api path returns a JSON 404", async () => {
    const response = await request(base, "/api/nope");
    expectEqual(response.status, 404, "status");
    expectEqual((await readJson(response)).error, "NOT_FOUND", "error");
  });
  await check("demo-session shows 12 of 30 seats", () => expectSeats(base, 12));
}

async function writeChecks(base) {
  await check("signup returns 201 confirmed", async () => {
    const response = await postSignup(base);
    expectEqual(response.status, 201, "status");
    expectEqual((await readJson(response)).status, "confirmed", "signup status");
  });
  await check("demo-session now shows 13 of 30 seats", () => expectSeats(base, 13));
  await check("signing up again returns 200", async () => {
    expectEqual((await postSignup(base)).status, 200, "status");
  });
  await check("demo-session still shows 13 of 30 seats", () => expectSeats(base, 13));
}

async function testRemote(base) {
  await readChecks(base);
  await check("signup is closed and returns 404", async () => {
    expectEqual((await postSignup(base)).status, 404, "status");
  });
}

function portIsFree(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen(port, "127.0.0.1", () => server.close(() => resolve(true)));
  });
}

async function waitForHealth(base, child) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("wrangler dev stopped early");
    try {
      const response = await fetch(new URL("/api/health", base), {
        signal: AbortSignal.timeout(2_000),
      });
      if (response.ok) return;
    } catch {
      // Not up yet; try again.
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error("the local server did not start within 60 seconds");
}

async function testLocal() {
  if (!existsSync(join(root, "apps/mobile/dist/index.html"))) {
    throw new Error("no web build found. Run: npm run build:web");
  }
  if (!(await portIsFree(PORT))) throw new Error(`port ${PORT} is already in use`);

  // A throwaway database folder, so the test never touches your dev data.
  const dataDir = mkdtempSync(join(tmpdir(), "academy-smoke-"));
  const base = `http://127.0.0.1:${PORT}`;
  let child;
  let log = "";

  const stopServer = () => {
    if (!child?.pid) return;
    try {
      process.kill(-child.pid, "SIGKILL"); // the whole group: wrangler and its helpers
    } catch {
      // Already stopped.
    }
  };
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      stopServer();
      rmSync(dataDir, { recursive: true, force: true });
      process.exit(1);
    });
  }

  const setup = (name, args) =>
    check(name, () => {
      const result = spawnSync(process.execPath, args, { cwd: apiDir, env, encoding: "utf8" });
      if (result.status !== 0) {
        throw new Error((result.stderr || result.stdout || "failed").trim().slice(-500));
      }
    });

  try {
    await setup("local migrations apply", [
      wrangler, "d1", "migrations", "apply", "academy-dev", "--local", "--persist-to", dataDir,
    ]);
    await setup("fake data loads", [join(apiDir, "scripts/seed.mjs"), "--persist-to", dataDir]);

    child = spawn(
      process.execPath,
      [wrangler, "dev", "--port", String(PORT), "--ip", "127.0.0.1",
        "--persist-to", dataDir, "--var", "DEMO_WRITES:on"],
      { cwd: apiDir, env, detached: true, stdio: ["ignore", "pipe", "pipe"] },
    );
    child.stdout.on("data", (chunk) => (log += chunk));
    child.stderr.on("data", (chunk) => (log += chunk));

    try {
      await waitForHealth(base, child);
    } catch (error) {
      console.error(log.slice(-2000));
      throw error;
    }
    await readChecks(base);
    await writeChecks(base);
  } finally {
    stopServer();
    rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

function deployedUrl() {
  const file = join(apiDir, ".env");
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  const url = text.match(/^ACADEMY_DEV_URL=(.*)$/m)?.[1].trim().replace(/^["']|["']$/g, "");
  if (!url) throw new Error("ACADEMY_DEV_URL is missing from apps/api/.env");
  return url;
}

try {
  const args = process.argv.slice(2);
  if (args[0] === "--url") {
    if (!args[1]) throw new Error("usage: node scripts/smoke.mjs --url <base>");
    await testRemote(args[1]);
  } else if (args[0] === "--deployed") {
    await testRemote(deployedUrl());
  } else if (args.length === 0) {
    await testLocal();
  } else {
    throw new Error(`unknown option ${args[0]}`);
  }
} catch (error) {
  failures += 1;
  console.log(`FAIL  ${error.message}`);
}
console.log(failures === 0 ? "Smoke test passed" : `Smoke test failed (${failures})`);
process.exit(failures === 0 ? 0 : 1);
