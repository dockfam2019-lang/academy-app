// Gives a teacher a private link for editing the event.
//   npm run teacher -- "Name"            makes a link and shows it once
//   npm run teacher -- --list            who has a link (never shows the links)
//   npm run teacher -- --revoke "Name"   makes that teacher's links stop working
// Add --remote to do this on the public site instead of on this computer.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { exportTable, quote, runSql } from "./event-sql.mjs";

function stop(message) {
  console.error(message);
  process.exit(1);
}

let args;
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      remote: { type: "boolean", default: false },
      list: { type: "boolean", default: false },
      revoke: { type: "string" },
      "persist-to": { type: "string" }, // a local database in another folder, for testing
    },
  });
} catch (error) {
  stop(error.message);
}
const { remote, list, revoke, "persist-to": folder } = args.values;
const newName = args.positionals[0]?.trim();
if ([newName, list, revoke?.trim()].filter(Boolean).length !== 1 || args.positionals.length > 1) {
  stop('Use one of: npm run teacher -- "Name", -- --list, or -- --revoke "Name"');
}

const where = [remote ? "--remote" : "--local"];
if (folder) where.push("--persist-to", folder);

let base = "http://localhost:8787";
if (remote) {
  await import("../../../scripts/check-account.mjs"); // stops here if it is the wrong account
  const env = readFileSync(new URL("../.env", import.meta.url), "utf8");
  base = env.match(/^ACADEMY_DEV_URL=(.*)$/m)?.[1].trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "");
  if (!base) stop("ACADEMY_DEV_URL is missing from apps/api/.env.");
}

/** Everyone who ever had a link, oldest first. */
async function readTeachers() {
  // A file sent to the public database gives no rows back, so copy the table instead.
  const rows = remote
    ? await exportTable("organizers")
    : JSON.parse(await runSql(["SELECT name, created_at, revoked_at FROM organizers;"], [...where, "--json"]))[0].results;
  return rows.sort((a, b) => a.created_at - b.created_at);
}

if (list) {
  const teachers = await readTeachers();
  if (teachers.length === 0) console.log("No teachers yet.");
  for (const t of teachers) {
    const status = t.revoked_at ? `revoked ${new Date(t.revoked_at).toLocaleDateString()}` : "active";
    console.log(`${t.name}   added ${new Date(t.created_at).toLocaleDateString()}   ${status}`);
  }
} else if (revoke) {
  const name = revoke.trim();
  const active = (await readTeachers()).filter((t) => t.name === name && !t.revoked_at);
  if (active.length === 0) stop(`No active link for "${name}". Check the spelling with --list.`);
  await runSql([`UPDATE organizers SET revoked_at = ${Date.now()} WHERE name = ${quote(name)} AND revoked_at IS NULL;`], where);
  console.log(`${name} can no longer edit (${active.length} link${active.length === 1 ? "" : "s"} revoked).`);
} else {
  const key = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(key).digest("hex"); // only this is stored
  const row = [randomUUID(), newName, hash, Date.now()].map(quote).join(", ");
  await runSql([`INSERT INTO organizers (id, name, key_hash, created_at) VALUES (${row});`], where);
  console.log(`Private link for ${newName}. It is shown only once, so copy it now.`);
  console.log("Anyone who has this link can edit the event.\n");
  console.log(`${base}/join#${key}`);
}
