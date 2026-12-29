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
  id: string; // starts with "demo-"
  eventId: string;
  title: string;
  roomId: string;
  startsAt: number; // milliseconds since 1970, UTC
  endsAt: number;
  capacity: number;
  confirmed: number; // how many fake attendees have a seat
  waitlisted: number; // how many are waiting
  firstAttendee: number; // so nobody is in two sessions at the same time
};

// One made-up symposium day, Saturday 10 April 2027. Denver is 6 hours behind UTC.
const at = (hour: number, minute = 0) => Date.UTC(2027, 3, 10, hour + 6, minute);

type Row = [id: string, title: string, room: string, capacity: number, confirmed: number, waitlisted: number];

function slot(startsAt: number, endsAt: number, rows: Row[]): FakeSession[] {
  let firstAttendee = 1;
  return rows.map(([id, title, room, capacity, confirmed, waitlisted]) => {
    const session = {
      id: `demo-${id}`, eventId: "demo-event", title, roomId: `room-${room}`,
      startsAt, endsAt, capacity, confirmed, waitlisted, firstAttendee,
    };
    firstAttendee += confirmed + waitlisted;
    return session;
  });
}

export const FAKE_SESSIONS: FakeSession[] = [
  ...slot(at(9), at(9, 45), [["keynote", "Opening: Why we keep learning", "main", 400, 0, 0]]),
  ...slot(at(10), at(11), [
    ["session", "Investment planning 101", "a", 30, 12, 0],
    ["letters", "What old family letters tell us", "b", 28, 28, 3],
    ["robots", "Build a robot that follows a line", "c", 24, 21, 0],
    ["journal", "Write a page a day", "d", 20, 8, 0],
  ]),
  ...slot(at(11, 10), at(11, 50), [["lunch", "Lunch in the courtyard", "yard", 400, 0, 0]]),
  ...slot(at(12), at(13), [
    ["session-full", "Church history: the first 300 years", "b", 5, 5, 1],
    ["budget", "Your first real budget", "a", 30, 17, 0],
    ["planets", "Finding planets with math", "c", 26, 24, 0],
    ["watercolor", "Watercolor for beginners", "d", 16, 9, 0],
  ]),
  ...slot(at(13, 15), at(14, 15), [
    ["business", "Start a business this summer", "a", 30, 26, 0],
    ["bible", "How the Bible was translated", "b", 28, 14, 0],
    ["website", "Make your first website", "c", 24, 24, 2],
    ["speaking", "Speaking without notes", "d", 20, 6, 0],
  ]),
  ...slot(at(14, 30), at(15, 15), [["closing", "Closing and student showcase", "main", 400, 0, 0]]),
];
