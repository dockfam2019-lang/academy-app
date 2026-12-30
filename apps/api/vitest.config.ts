import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Tests run inside the real Workers runtime with a real local D1 database.
export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: "./wrangler.test.jsonc" },
      miniflare: {
        // An empty second database, for testing a migration on existing rows.
        d1Databases: { UPGRADE_DB: "upgrade-test" },
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations("migrations"),
          DEMO_WRITES: "on",
        },
      },
    })),
  ],
  // scripts/*.test.mjs run with "node --test" instead.
  test: {
    include: ["test/**/*.test.ts"],
    setupFiles: ["./test/setup.ts"],
    testTimeout: 30_000, // the race tests do a lot of work, and a busy computer is slow
  },
});
