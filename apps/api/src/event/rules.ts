// The event's own rules about changing a schedule. They come before the seat
// engine, which looks after seats, time conflicts and the waitlist.
import type { EventView } from "@academy/shared";

export type RuleRefusal = "FROZEN" | "PINNED" | "TICKET" | "STARTED" | "ENDED" | "TYPE_LIMIT" | "NOT_FOUND";

export function refusal(
  view: Pick<EventView, "event" | "types" | "sessions">,
  sessionId: string,
  action: "signup" | "cancel",
  now = Date.now(),
): RuleRefusal | null {
  const session = view.sessions.find((s) => s.id === sessionId);
  if (!session) return "NOT_FOUND";
  if (view.event.frozen) return "FROZEN";
  if (session.pinned) return "PINNED";
  if (action === "cancel" || session.me) return null;
  if (session.ticket) return "TICKET";
  if (!view.event.allowPast) {
    if (now >= session.endsAt) return "ENDED";
    if (now >= session.startsAt) return "STARTED";
  }
  const limit = view.types.find((t) => t.id === session.typeId)?.limit;
  if (limit && view.sessions.filter((s) => s.me && s.typeId === session.typeId).length >= limit) return "TYPE_LIMIT";
  return null;
}
