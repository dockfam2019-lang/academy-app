// Made-up words for the sample event: descriptions, speakers and room names.
// The API has no fields for these yet. Organizers will fill them in from Phase 3.
export const TRACKS = {
  money: { name: 'Money and work', short: 'Money', tint: '#FFF0C4', strong: '#FFC233' },
  faith: { name: 'History and faith', short: 'History', tint: '#FFDFD5', strong: '#FF7D59' },
  science: { name: 'Science and tech', short: 'Science', tint: '#D6EDFF', strong: '#62BBF7' },
  arts: { name: 'Arts and speaking', short: 'Arts', tint: '#FBDCEE', strong: '#F285C2' },
} as const;
export type TrackId = keyof typeof TRACKS;
export const TRACK_IDS = Object.keys(TRACKS) as TrackId[];

export const EVENT = {
  name: 'Spring Symposium',
  day: 'Saturday, April 10, 2027',
  place: 'The Academy, main campus',
  timeZone: 'America/Denver',
};

export const ROOMS: Record<string, string> = {
  'room-main': 'Main hall',
  'room-yard': 'Courtyard',
  'room-a': 'Room 101',
  'room-b': 'Library',
  'room-c': 'Science lab',
  'room-d': 'Studio',
};

export type Details = {
  track: TrackId | null; // null: for everyone, no signup
  speaker: string;
  role: string;
  about: string;
  bring?: string;
};

export const DETAILS: Record<string, Details> = {
  'demo-keynote': { track: null, speaker: 'Dr. Helen Marsh', role: 'Head of school', about: 'A short welcome, then the story of a student who came for one class and stayed for all of them. Doors open at 8:30.' },
  'demo-lunch': { track: null, speaker: 'Student council', role: 'Hosts', about: 'Lunch is included. If it rains, we eat in the main hall.' },
  'demo-closing': { track: null, speaker: 'Student council', role: 'Hosts', about: 'See what people made today: robots, paintings, first websites and a few brave speeches.' },
  'demo-session': { track: 'money', speaker: 'Marcus Bell', role: 'Financial planner', about: 'What a stock really is, why time matters more than luck, and how to start with twenty dollars. You leave with a simple plan written in your own words.', bring: 'A phone or calculator' },
  'demo-budget': { track: 'money', speaker: 'Renee Alvarado', role: 'Credit union teacher', about: 'Build a budget for a real month, with rent, food and one surprise bill. Then find out where the money went.', bring: 'A pencil' },
  'demo-business': { track: 'money', speaker: 'Theo Nakamura', role: 'Shop owner', about: 'Pick an idea, price it and find your first three customers before the hour is over. Lawn care, baking, tutoring and repairs all count.' },
  'demo-letters': { track: 'faith', speaker: 'Ruth Ellison', role: 'Archivist', about: 'Handle copies of letters from the 1800s, learn to read the handwriting, and work out what the writer left unsaid.' },
  'demo-session-full': { track: 'faith', speaker: 'Prof. Daniel Okoro', role: 'Church historian', about: 'From a handful of house meetings to a faith spread across an empire. We follow the people, the arguments and the roads that carried it.' },
  'demo-bible': { track: 'faith', speaker: 'Miriam Castellan', role: 'Translator', about: 'Follow one verse from Hebrew to Greek to Latin to English, and try translating a line yourself.' },
  'demo-robots': { track: 'science', speaker: 'Priya Raman', role: 'Robotics coach', about: 'Work in pairs to wire two sensors and two wheels, then race your robot around the track on the floor.', bring: 'Closed-toe shoes' },
  'demo-planets': { track: 'science', speaker: 'Owen Fitch', role: 'Astronomy teacher', about: 'A star dims by one percent. Use that number to work out the size of a planet nobody has ever seen.' },
  'demo-website': { track: 'science', speaker: 'Lena Voss', role: 'Web developer', about: 'Start with an empty file and finish with a page about something you love, live on the internet.', bring: 'A laptop, if you have one' },
  'demo-journal': { track: 'arts', speaker: 'Caleb Whitmore', role: 'Novelist', about: 'Five short prompts, five short pages, and a habit you can keep. Sharing is always optional.', bring: 'A notebook' },
  'demo-watercolor': { track: 'arts', speaker: 'Ingrid Solberg', role: 'Illustrator', about: 'Learn three brush strokes and paint the mountains outside the window. Paints and paper are ready for you.' },
  'demo-speaking': { track: 'arts', speaker: 'Jonah Pryce', role: 'Debate coach', about: 'How to stand, when to pause, and what to do when your mind goes blank. Everyone speaks for one minute.' },
};

const FALLBACK: Details = { track: null, speaker: 'To be announced', role: '', about: 'Details are coming soon.' };
export const detailsOf = (id: string) => DETAILS[id] ?? FALLBACK;

const time = new Intl.DateTimeFormat('en-US', { timeZone: EVENT.timeZone, hour: 'numeric', minute: '2-digit' });
export const clock = (ms: number) => time.format(ms);
