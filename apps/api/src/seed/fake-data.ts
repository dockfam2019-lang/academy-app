// Made-up demo data. This repo is public: never put a real person in here.
// Emails must end in @example.com, an address reserved for examples.

export type FakeAttendee = { id: string; name: string; email: string };

export function makeFakeAttendee(n: number): FakeAttendee {
  const number = String(n).padStart(3, "0");
  return {
    id: `demo-attendee-${number}`,
    name: `Test Attendee ${number}`,
    email: `test.attendee.${number}@example.com`,
  };
}

export type FakeSession = {
  id: string;
  eventId: string;
  title: string;
  roomId: string;
  startsAt: number; // milliseconds since 1970, UTC
  endsAt: number;
  capacity: number;
  confirmed: number; // how many fake attendees have a seat
  waitlisted: number; // how many are waiting
};

// The two sessions are at different times, so one visitor can try both.
export const FAKE_SESSIONS: FakeSession[] = [
  {
    id: "demo-session",
    eventId: "demo-event",
    title: "Demo: Investment Planning 101",
    roomId: "room-a",
    startsAt: Date.UTC(2027, 3, 10, 16, 0),
    endsAt: Date.UTC(2027, 3, 10, 17, 0),
    capacity: 30,
    confirmed: 12,
    waitlisted: 0,
  },
  {
    id: "demo-session-full",
    eventId: "demo-event",
    title: "Demo: Church History (full)",
    roomId: "room-b",
    startsAt: Date.UTC(2027, 3, 10, 18, 0),
    endsAt: Date.UTC(2027, 3, 10, 19, 0),
    capacity: 5,
    confirmed: 5,
    waitlisted: 1,
  },
];
