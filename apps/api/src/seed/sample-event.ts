// Made-up event details, for the public demo and the tests. The real event is
// imported from the private folder instead (see scripts/import-event.mjs).
import { FAKE_SESSIONS } from "./fake-data.ts";

const person = (id: string, name: string, title: string) => ({
  id, prefix: "", name, classYear: "", title, organization: "", bio: "", website: "", kind: "speaker",
});
const PEOPLE = ["Marcus Example", "Ruth Example", "Priya Example", "Caleb Example"].map((name, i) => person(`sample-${i + 1}`, name, "Sample speaker"));
const TYPES = [
  { id: "workshop", name: "Workshop", color: "#F3827F", subtypes: ["Hands on"] },
  { id: "lecture", name: "Lecture", color: "#44F4C4", subtypes: ["Ideas"] },
  { id: "keynote", name: "Keynote", color: "#9EDF7D", subtypes: [] },
];
const VENUES = { "room-main": "Main Hall", "room-yard": "Courtyard", "room-a": "Room 101", "room-b": "Library", "room-c": "Science Lab", "room-d": "Studio" };

export const SAMPLE_USERS = ["Avery", "Blake", "Casey", "Devon", "Emery", "Finley", "Harper", "Jordan"].map((first, i) => ({
  id: `sample-user-${i + 1}`, name: `${first} Sample`, title: "Sample attendee",
  about: "A made-up person, here to show how the attendee pages work.", website: "", isPrivate: false, contacts: [],
}));
export const DEMO_VISITOR = {
  id: "demo-visitor", name: "Demo Visitor", title: "Attendee", about: "", website: "", isPrivate: true, contacts: ["sample-user-1"],
};

export const SAMPLE_EVENT = {
  event: {
    id: "demo-event", name: "Sample Symposium", bannerTitle: "SAMPLE DAY", bannerScript: "A made-up symposium", bannerUrl: "",
    tagline: "Everything here is made up.", location: "Example campus", timeZone: "America/Denver", zoneLabel: "MDT",
    startsOn: "2027-04-10", endsOn: "2027-04-10", verse: "", verseRef: "", about: "A sample event that shows how the app works.",
  },
  types: TYPES,
  venues: Object.entries(VENUES).map(([id, name]) => ({ id, name })),
  people: PEOPLE,
  exhibitors: [{ id: "sample-booth", name: "Sample Booth", booth: "Courtyard", description: "A made-up exhibitor." }],
  sponsors: [{ id: "sample-sponsor", name: "Sample Sponsor", tier: "Gold", description: "A made-up sponsor.", website: "" }],
  sessions: FAKE_SESSIONS.map((s, i) => {
    const everyone = s.capacity === 400;
    return {
      ...s, venueId: s.roomId, typeId: everyone ? "keynote" : i % 2 ? "workshop" : "lecture", subtype: "", audience: ["All"], subject: [],
      description: "A made-up session.", people: everyone ? [] : [{ id: PEOPLE[i % 4]!.id, role: "speaker" }], limited: !everyone,
    };
  }),
};
