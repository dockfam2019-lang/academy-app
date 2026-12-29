// Everything the Worker receives from its configuration.
export type Bindings = {
  DB: D1Database;
  DEMO_WRITES?: string; // "on" only through the local dev script and the test config
  DEV_CORS_ORIGIN?: string; // set only by the local dev:api script
  SPIKE_TOKEN?: string; // Worker secret, exists only during the deployed spike
};
