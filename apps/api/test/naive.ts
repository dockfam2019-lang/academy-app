// WRONG ON PURPOSE. Never use this for real signups.
//
// It counts the seats first and saves the signup afterwards. When many people
// sign up at once, they all see the same free seat. The tests use it to prove
// that their parallel signups really do race: this version must overbook.
//
// It has its own table because the rules on the real tables would stop it from
// overbooking, and then it would prove nothing.

export async function ensureNaiveTable(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS spike_naive_signups (
         session_id TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL)`,
    )
    .run();
}

export async function naiveSignup(
  db: D1Database,
  { sessionId, userId, capacity }: { sessionId: string; userId: string; capacity: number },
): Promise<"confirmed" | "waitlisted"> {
  const taken = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM spike_naive_signups
       WHERE session_id = ?1 AND status = 'confirmed'`,
    )
    .bind(sessionId)
    .first<number>("n");

  // The mistake: other signups can be saved between the count and this insert.
  const status = (taken ?? 0) < capacity ? "confirmed" : "waitlisted";
  await db
    .prepare("INSERT INTO spike_naive_signups (session_id, user_id, status) VALUES (?1, ?2, ?3)")
    .bind(sessionId, userId, status)
    .run();
  return status;
}
