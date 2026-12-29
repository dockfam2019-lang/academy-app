// Safety check before anything touches Cloudflare: is wrangler logged in, and
// can it reach the account chosen in apps/api/.env? Never prints the account id.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const apiDir = fileURLToPath(new URL("../apps/api", import.meta.url));

function fail(reason) {
  console.error(reason);
  process.exit(1);
}

let envText = "";
try {
  envText = readFileSync(`${apiDir}/.env`, "utf8");
} catch {
  fail("apps/api/.env is missing. It must contain CLOUDFLARE_ACCOUNT_ID.");
}
const accountId = envText
  .match(/^CLOUDFLARE_ACCOUNT_ID=(.*)$/m)?.[1]
  .trim()
  .replace(/^["']|["']$/g, "");
if (!accountId) fail("CLOUDFLARE_ACCOUNT_ID is missing from apps/api/.env.");

const result = spawnSync("npx", ["--no-install", "wrangler", "whoami"], {
  cwd: apiDir,
  encoding: "utf8",
});
const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
if (result.status !== 0) fail("wrangler whoami failed. Try logging in again.");
if (/not authenticated/i.test(output)) fail("Not logged in to Cloudflare.");
if (!output.includes(accountId)) {
  fail("The logged-in user cannot see the account chosen in apps/api/.env.");
}
console.log("Account OK");
