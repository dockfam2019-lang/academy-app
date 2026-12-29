// Drizzle can silently drop triggers when it rebuilds a table. These tests fail
// if any of the rules that protect the seat counts goes missing.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

async function definition(type: string, name: string) {
  const row = await env.DB.prepare("SELECT sql FROM sqlite_master WHERE type = ?1 AND name = ?2")
    .bind(type, name)
    .first<{ sql: string }>();
  return row?.sql ?? "";
}

describe("schema guard", () => {
  it.each([
    "room_overlap_insert",
    "room_overlap_update",
    "reg_count_insert",
    "reg_count_update",
    "reg_count_delete",
    "reg_session_fixed",
  ])("has the trigger %s", async (name) => {
    expect(await definition("trigger", name)).toContain(`CREATE TRIGGER ${name}`);
  });

  it("checks room overlap when any relevant column changes", async () => {
    expect(await definition("trigger", "room_overlap_update")).toContain(
      "BEFORE UPDATE OF room_id, starts_at, ends_at, status ON sessions",
    );
  });

  it("allows one active registration per person and session", async () => {
    const sql = await definition("index", "one_active_reg");
    expect(sql).toContain("CREATE UNIQUE INDEX");
    expect(sql).toContain("WHERE status <> 'cancelled'");
  });

  it("has the checks on session times and seat counts", async () => {
    const sql = await definition("table", "sessions");
    expect(sql).toMatch(/session_times"? CHECK\s*\(starts_at < ends_at\)/);
    expect(sql).toMatch(/not_overbooked"? CHECK\s*\(confirmed_count BETWEEN 0 AND capacity\)/);
  });

  it("has the checks on session status and whole seats", async () => {
    const sql = await definition("table", "sessions");
    expect(sql).toMatch(/session_status"? CHECK\s*\(status IN \('draft','published','cancelled'\)\)/);
    expect(sql).toMatch(/whole_seats"? CHECK\s*\(typeof\(capacity\) = 'integer' AND capacity >= 1\)/);
  });
});
