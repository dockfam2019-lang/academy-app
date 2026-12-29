// Checks that the deployed dev database (academy-dev) really enforces the seat
// and room rules. Safe to run again: it only adds and deletes rows whose ids
// start with "probe-".
//   npm run check:account && node apps/api/scripts/probe-remote.mjs
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const wrangler = fileURLToPath(
  new URL("../../../node_modules/wrangler/bin/wrangler.js", import.meta.url),
);

// Runs one fixed SQL statement remotely. Returns its rows, or throws with the
// database's own message.
async function query(sql) {
  const args = [
    wrangler, "d1", "execute", "academy-dev", "--remote", "--yes", "--json", "--command", sql,
  ];
  try {
    const { stdout } = await run(process.execPath, args, {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      env: { ...process.env, WRANGLER_HIDE_BANNER: "true" },
      timeout: 60_000,
    });
    return JSON.parse(stdout)[0].results;
  } catch (error) {
    // Long hex ids are hidden because wrangler can mention the account id.
    const text = `${error.stdout ?? ""}${error.stderr ?? ""}` || error.message;
    throw new Error(text.replace(/\b[0-9a-f]{32}\b/g, "<id>").trim());
  }
}

let failures = 0;
async function check(name, test) {
  try {
    await test();
    console.log(`PASS  ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL  ${name}: ${error.message}`);
  }
}

// The statement must fail, and for the reason we expect. Any other failure,
// such as a lost connection, does not count as a pass.
async function expectRefused(sql, reason) {
  let message;
  try {
    await query(sql);
  } catch (error) {
    message = error.message;
  }
  if (message === undefined) throw new Error("the database accepted it");
  if (!message.includes(reason)) throw new Error(`expected ${reason}, got: ${message}`);
}

async function expectSeatCount(expected) {
  const [row] = await query(
    `SELECT confirmed_count AS counter,
            (SELECT COUNT(*) FROM registrations
             WHERE session_id = 'probe-small' AND status = 'confirmed') AS actual
     FROM sessions WHERE id = 'probe-small'`,
  );
  if (row?.counter !== expected || row?.actual !== expected) {
    throw new Error(`expected ${expected}, got counter ${row?.counter}, rows ${row?.actual}`);
  }
}

const addSession = (id, room, startsAt, endsAt, capacity) =>
  `INSERT INTO sessions (id, event_id, title, room_id, starts_at, ends_at, capacity)
   VALUES ('${id}', 'probe-event', 'Probe', ${room}, ${startsAt}, ${endsAt}, ${capacity})`;

const addConfirmed = (id) =>
  `INSERT INTO registrations (id, session_id, user_id, status, created_at)
   VALUES ('${id}', 'probe-small', '${id}', 'confirmed', 0)`;

async function cleanUp() {
  await query("DELETE FROM registrations WHERE id LIKE 'probe-%'");
  await query("DELETE FROM sessions WHERE id LIKE 'probe-%'");
}

try {
  await cleanUp(); // in case an earlier run was interrupted

  await check("all six triggers and one_active_reg exist", async () => {
    const wanted = [
      "one_active_reg", "reg_count_insert", "reg_count_update", "reg_count_delete", "reg_session_fixed",
      "room_overlap_insert", "room_overlap_update",
    ];
    const rows = await query(
      "SELECT name FROM sqlite_master WHERE type = 'trigger' OR name = 'one_active_reg'",
    );
    const missing = wanted.filter((name) => !rows.some((row) => row.name === name));
    if (missing.length > 0) throw new Error(`missing: ${missing.join(", ")}`);
  });

  await check("a first session in a room is accepted", () =>
    query(addSession("probe-first", "'probe-room'", 1000, 2000, 10)));
  await check("an overlapping session in that room is refused", () =>
    expectRefused(addSession("probe-overlap", "'probe-room'", 1500, 2500, 10), "ROOM_OVERLAP"));
  await check("a back-to-back session is accepted", () =>
    query(addSession("probe-next", "'probe-room'", 2000, 3000, 10)));
  await check("moving a session onto a taken time is refused", () =>
    expectRefused("UPDATE sessions SET starts_at = 1500 WHERE id = 'probe-next'", "ROOM_OVERLAP"));

  await check("a session with one seat is accepted", () =>
    query(addSession("probe-small", "NULL", 1000, 2000, 1)));
  await check("the first confirmed registration sets the count to 1", async () => {
    await query(addConfirmed("probe-reg-1"));
    await expectSeatCount(1);
  });
  await check("a second confirmed registration fails the CHECK", () =>
    expectRefused(addConfirmed("probe-reg-2"), "CHECK constraint failed: not_overbooked"));
  await check("the count is still 1", () => expectSeatCount(1));

  await check("moving a registration to another session is refused", () =>
    expectRefused(
      "UPDATE registrations SET session_id = 'probe-first' WHERE id = 'probe-reg-1'",
      "SESSION_ID_FIXED",
    ));
  await check("deleting a confirmed registration gives the seat back", async () => {
    await query("DELETE FROM registrations WHERE id = 'probe-reg-1'");
    await expectSeatCount(0);
  });
  await check("a session starts as a draft", async () => {
    const [row] = await query("SELECT status FROM sessions WHERE id = 'probe-small'");
    if (row?.status !== "draft") throw new Error(`status is ${row?.status}`);
  });
  await check("an unknown session status is refused", () =>
    expectRefused(
      "UPDATE sessions SET status = 'canceled' WHERE id = 'probe-small'",
      "CHECK constraint failed: session_status",
    ));
  await check("a capacity that is not a whole number is refused", () =>
    expectRefused(
      "UPDATE sessions SET capacity = 1.5 WHERE id = 'probe-small'",
      "CHECK constraint failed: whole_seats",
    ));
} catch (error) {
  failures += 1;
  console.log(`FAIL  ${error.message}`);
} finally {
  await check("probe rows are removed", async () => {
    await cleanUp();
    const [{ remaining }] = await query(
      `SELECT (SELECT COUNT(*) FROM sessions WHERE id LIKE 'probe-%') +
              (SELECT COUNT(*) FROM registrations WHERE id LIKE 'probe-%') AS remaining`,
    );
    if (remaining !== 0) throw new Error(`${remaining} rows remain`);
  });
}
console.log(failures === 0 ? "Probe passed" : `Probe failed (${failures})`);
process.exit(failures === 0 ? 0 : 1);
