import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Tests run inside the real Workers runtime with a real local D1 database.
export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: "./wrangler.test.jsonc" },
      miniflare: {
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations("migrations"),
          DEMO_WRITES: "on",
          // Not a real token: made-up words, only for tests.
          SPIKE_TOKEN: "fake-test-token-fake-test-token-fake-test-token",
        },
      },
    })),
  ],
  // scripts/*.test.mjs run with "node --test" instead.
  test: { include: ["test/**/*.test.ts"], setupFiles: ["./test/setup.ts"] },
});
