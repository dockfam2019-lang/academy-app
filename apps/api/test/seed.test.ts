import { expect, it } from "vitest";
import { FAKE_SESSIONS, makeFakeAttendee } from "../src/seed/fake-data";

// This repo is public, so the demo data must never contain a real person.
const attendees = Array.from({ length: 200 }, (_, i) => makeFakeAttendee(i + 1));

it("only uses email addresses at example.com", () => {
  // Look at every string in the data, not just the email field.
  const withAt: string[] = [];
  JSON.stringify({ attendees, sessions: FAKE_SESSIONS }, (key, value) => {
    for (const text of [key, value]) {
      if (typeof text === "string" && text.includes("@")) withAt.push(text);
    }
    return value;
  });

  expect(withAt.length).toBeGreaterThanOrEqual(attendees.length);
  expect(withAt.filter((text) => !/^[^\s@]+@example\.com$/.test(text))).toEqual([]);
});

it("only uses made-up attendee names", () => {
  for (const attendee of attendees) expect(attendee.name).toMatch(/^Test Attendee \d{3}$/);
});

it("marks every session as a demo", () => {
  expect(FAKE_SESSIONS.length).toBeGreaterThan(0);
  for (const session of FAKE_SESSIONS) expect(session.title).toMatch(/^Demo:/);
});
