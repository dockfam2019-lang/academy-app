/// <reference types="@cloudflare/vitest-plugin/types" />

// Tells TypeScript what the tests find in env.
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    DEMO_WRITES: string;
    SPIKE_TOKEN: string;
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
  }
  interface GlobalProps {
    mainModule: typeof import("../src/index");
  }
}
