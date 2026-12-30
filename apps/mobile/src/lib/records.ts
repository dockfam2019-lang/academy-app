// How organizers edit things. Sessions have their own draft shape. Everything
// else is a set of named text boxes, and the same names are spreadsheet columns.
import { CATALOG, type CatalogKind, type EventSession, type EventView, type Person, sessionSaveSchema, type SessionSave } from '@academy/shared';

import { addDays, clock, dayKey, moment, parseDate, parseTime, timeText } from '@/lib/format';
import { fullName } from '@/lib/store';

export type Kind = Exclude<CatalogKind, 'message' | 'user'>;
export type ListKind = Exclude<Kind, 'event' | 'session'>;
export type FieldKind = 'text' | 'long' | 'yesno' | 'pick' | 'tags' | 'color' | 'date' | 'zone';
export type FieldInfo = { key: string; label: string; kind: FieldKind; hint?: string; options?: string[] };
export type Form = Record<string, string>;
export type Made<Data> = { data: Data } | { problem: string; field?: string };

export const KINDS: Record<Kind, { one: string; many: string }> = {
  event: { one: 'event', many: 'Event details' }, session: { one: 'session', many: 'Sessions' }, person: { one: 'person', many: 'People' },
  venue: { one: 'venue', many: 'Venues' }, type: { one: 'type', many: 'Types' }, sponsor: { one: 'sponsor', many: 'Sponsors' }, exhibitor: { one: 'exhibitor', many: 'Exhibitors' },
};

/** The dates of the event: "2025-04-23", "2025-04-24". At most 31 of them. */
export function eventDays({ startsOn, endsOn }: { startsOn: string; endsOn: string }) {
  const days = [startsOn];
  while (days.at(-1)! < endsOn && days.length < 31) days.push(addDays(days.at(-1)!, 1));
  return days;
}

// ---- Sessions ----

export type Role = EventSession['people'][number]['role'];
export type SessionDraft = {
  title: string; day: string; start: string; end: string;
  venueId: string | null; typeId: string | null; subtype: string;
  people: { id: string; role: Role }[]; description: string;
  audience: string[]; subject: string[]; limited: boolean; seats: string;
  status: 'published' | 'cancelled'; pinned: boolean; ticket: boolean;
};

export const emptySession = (day: string): SessionDraft => ({
  title: '', day, start: '', end: '', venueId: null, typeId: null, subtype: '', people: [], description: '',
  audience: [], subject: [], limited: false, seats: '', status: 'published', pinned: false, ticket: false,
});

export const draftOf = (s: EventSession, zone: string): SessionDraft => ({
  title: s.title, day: dayKey(s.startsAt, zone), start: clock(s.startsAt, zone), end: clock(s.endsAt, zone),
  venueId: s.venueId, typeId: s.typeId, subtype: s.subtype, people: s.people, description: s.description,
  audience: s.audience, subject: s.subject, limited: s.limited, seats: s.limited ? String(s.capacity) : '',
  status: s.status, pinned: s.pinned, ticket: s.ticket,
});

/** When a draft starts and ends, or null while its times are not filled in yet. */
export function draftTimes(d: Pick<SessionDraft, 'day' | 'start' | 'end'>, zone: string) {
  const day = parseDate(d.day);
  const [from, to] = [parseTime(d.start), parseTime(d.end, parseTime(d.start))];
  if (!day || from === null || to === null) return null;
  // A dance from 9:00pm to 12:30am ends on the next day.
  const nextDay = to <= from && to < 300 && from >= 720;
  const [startsAt, endsAt] = [moment(day, d.start, zone), moment(nextDay ? addDays(day, 1) : day, timeText(to), zone)];
  return startsAt === null || endsAt === null ? null : { startsAt, endsAt };
}

/** The draft as the server wants it, or what to fix. "before" is the saved session, if there is one. */
export function sessionFrom(d: SessionDraft, zone: string, before?: EventSession): Made<SessionSave> {
  if (!d.title.trim()) return { problem: 'Add a title.', field: 'title' };
  if (!parseDate(d.day)) return { problem: 'Choose a day.', field: 'day' };
  if (parseTime(d.start) === null) return { problem: d.start.trim() ? `"${d.start}" is not a time. Try 9:00am.` : 'Add a start time.', field: 'start' };
  if (parseTime(d.end) === null) return { problem: d.end.trim() ? `"${d.end}" is not a time. Try 9:30am.` : 'Add an end time.', field: 'end' };
  const times = draftTimes(d, zone);
  if (!times || times.endsAt <= times.startsAt) return { problem: 'The end time must be after the start time.', field: 'end' };
  if (d.limited && !/^[1-9]\d*$/.test(d.seats.trim())) return { problem: 'Write how many seats there are.', field: 'seats' };
  const { day, start, end, seats, ...rest } = d;
  return check(sessionSaveSchema, { ...rest, ...times, capacity: d.limited ? Number(seats) : before && !before.limited ? before.capacity : 5000 });
}

/** A saved session in the shape it is sent in, to see whether an import changes anything. */
export const savedSession = (s: EventSession) => sessionSaveSchema.parse(s);

/** Sessions that share the venue or a person at the same time. */
export function clashes(view: EventView, me: { id: string; startsAt: number; endsAt: number; venueId: string | null; people: { id: string }[] }) {
  const same = view.sessions.filter((s) => s.id !== me.id && s.status !== 'cancelled' && s.startsAt < me.endsAt && me.startsAt < s.endsAt);
  return {
    venue: me.venueId ? same.filter((s) => s.venueId === me.venueId) : [],
    people: same.flatMap((session) => session.people.filter((p) => me.people.some((q) => q.id === p.id)).map((p) => ({ session, personId: p.id }))),
  };
}

// ---- Everything else ----

const text = (key: string, label: string, hint?: string): FieldInfo => ({ key, label, kind: 'text', hint });
const long = (key: string, label: string, hint?: string): FieldInfo => ({ key, label, kind: 'long', hint });
const yesno = (key: string, label: string, hint?: string): FieldInfo => ({ key, label, kind: 'yesno', hint });

export const EVENT_PARTS: { title: string; note: string; fields: FieldInfo[] }[] = [
  { title: 'Name and dates', note: 'Sessions are added on these days.', fields: [
    text('name', 'Event name'), { key: 'startsOn', label: 'First day', kind: 'date' }, { key: 'endsOn', label: 'Last day', kind: 'date' },
    text('location', 'Location', 'The town or campus'), { key: 'timeZone', label: 'Time zone', kind: 'zone' }, text('zoneLabel', 'Short name for the time zone', 'Written after times, such as MDT'),
  ] },
  { title: 'Banner', note: 'The big heading at the top of the site.', fields: [
    text('bannerTitle', 'Large words'), text('bannerScript', 'Handwritten line'), text('tagline', 'Tagline'),
    text('bannerUrl', 'Picture address', 'Leave empty to use the drawn banner'),
  ] },
  { title: 'About the event', note: 'Shown on the first page.', fields: [long('about', 'About'), long('verse', 'Verse'), text('verseRef', 'Verse reference')] },
  { title: 'Rules for sign-ups', note: '', fields: [
    yesno('frozen', 'Freeze all schedules', 'Nobody can add or remove sessions while this is on.'),
    yesno('allowPast', 'Let people add sessions that are over', 'Useful when people want a record of where they went.'),
  ] },
];

export function fieldsOf(kind: Exclude<Kind, 'session'>): FieldInfo[] {
  switch (kind) {
    case 'event': return EVENT_PARTS.flatMap((p) => p.fields);
    case 'person': return [
      text('prefix', 'Prefix', 'Mr.'), text('name', 'Name', 'First and last name'), text('classYear', 'Class year', '25'), { key: 'kind', label: 'Listed under', kind: 'pick', options: ['speaker', 'artist'] },
      text('title', 'Title', 'Faculty'), text('organization', 'Organization'), text('website', 'Website'), long('bio', 'Bio'),
    ];
    case 'venue': return [text('name', 'Name', 'Library')];
    case 'type': return [text('name', 'Name', 'Workshop'), { key: 'color', label: 'Color', kind: 'color' }, { key: 'subtypes', label: 'Subtypes', kind: 'tags' }, text('limit', 'Most per person', 'Leave empty for no limit')];
    case 'sponsor': return [text('name', 'Name'), { key: 'tier', label: 'Tier', kind: 'pick', options: ['Platinum', 'Gold', 'Silver', 'Bronze'] }, text('website', 'Website'), long('description', 'Description')];
    case 'exhibitor': return [text('name', 'Name'), text('booth', 'Booth', 'A12'), long('description', 'Description')];
  }
}

export const splitList = (v: string) => v.split(';').map((x) => x.trim()).filter(Boolean);
const isYes = (v: string) => /^(yes|y|true|x|1)$/i.test(v);

export function rowsOf(kind: ListKind, view: EventView): ({ id: string; name: string } & Record<string, unknown>)[] {
  return { person: view.people, venue: view.venues, type: view.types, sponsor: view.sponsors, exhibitor: view.exhibitors }[kind];
}

/** The text boxes for one item. An unknown id gives an empty form. */
export function toForm(kind: Exclude<Kind, 'session'>, id: string, view: EventView): Form {
  const found = kind === 'event' ? view.event : rowsOf(kind, view).find((x) => x.id === id);
  const START: Partial<Record<Kind, Form>> = { person: { kind: 'speaker' }, sponsor: { tier: 'Gold' }, type: { color: '#B7CDFF' } };
  if (!found) return START[kind] ?? {};
  return Object.fromEntries(fieldsOf(kind).map(({ key }) => {
    const v = (found as Record<string, unknown>)[key];
    return [key, typeof v === 'boolean' ? (v ? 'yes' : 'no') : Array.isArray(v) ? v.join('; ') : v == null ? '' : String(v)];
  }));
}

/** The form as the server wants it, or a sentence about what to fix. */
export function fromForm(kind: Exclude<Kind, 'session'>, form: Form, view: EventView): Made<Record<string, unknown>> {
  const get = (key: string) => (form[key] ?? '').trim();
  if (!get('name')) return { problem: 'Add a name.', field: 'name' };
  const data: Record<string, unknown> = Object.fromEntries(fieldsOf(kind).map((f) => [f.key, f.kind === 'yesno' ? isYes(get(f.key)) : get(f.key)]));
  if (kind === 'type') {
    if (!/^#[0-9a-f]{6}$/i.test(get('color'))) return { problem: 'The color must look like #B7CDFF.', field: 'color' };
    if (get('limit') && !/^[1-9]\d*$/.test(get('limit'))) return { problem: 'The limit must be a whole number.', field: 'limit' };
    Object.assign(data, { subtypes: splitList(get('subtypes')), limit: get('limit') ? Number(get('limit')) : null });
  }
  if (kind === 'event') {
    try { clock(0, get('timeZone')); } catch { return { problem: 'That time zone is not known. Try America/Denver.', field: 'timeZone' }; }
    if (get('endsOn') < get('startsOn')) return { problem: 'The last day must not be before the first day.', field: 'endsOn' };
    data.published = view.event.published; // changing details never opens or hides the site
  }
  return check(CATALOG[kind], data);
}

type Check = { success: true; data: unknown } | { success: false; error: { issues: { code: string; path: PropertyKey[] }[] } };
/** Runs the server's own rules here first, so mistakes show up before anything is sent. */
function check<Data>(schema: { safeParse: (value: unknown) => Check }, value: unknown): Made<Data> {
  const result = schema.safeParse(value);
  if (result.success) return { data: result.data as Data };
  const { code, path } = result.error.issues[0];
  const field = String(path[0] ?? '');
  const LABEL: Record<string, string> = { capacity: 'number of seats', startsOn: 'first day', endsOn: 'last day', classYear: 'class year', bannerUrl: 'picture address', zoneLabel: 'time zone name' };
  const label = LABEL[field] ?? field;
  return { problem: code === 'too_big' ? `The ${label} is too long or too large.` : code === 'too_small' ? `The ${label} is missing.` : `Check the ${label}.`, field: field === 'capacity' ? 'seats' : field };
}

// ---- Names and ids ----

/** Compares names without looking at capitals, dots, extra spaces or curly quotes. */
export const sameKey = (name: string) => name.normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'").replace(/\./g, '').replace(/\s+/g, ' ').trim();

/** "Mrs. Ann Lee ('07)" becomes prefix, name and class year. */
export function readName(written: string): Pick<Person, 'prefix' | 'name' | 'classYear'> {
  const m = written.trim().replace(/\s+/g, ' ').match(/^((?:mr|mrs|ms|miss|dr|prof|rev|pastor|elder|brother|sister)\b\.?)?\s*(.*?)(?:\s*\(['‘’]?(\d\d(?:\d\d)?)\))?$/i);
  return m?.[2] ? { prefix: m[1] ?? '', name: m[2], classYear: m[3] ?? '' } : { prefix: '', name: written.trim(), classYear: '' };
}
export const newPerson = (written: string, kind: Person['kind'] = 'speaker') => ({ ...readName(written), title: '', organization: '', bio: '', website: '', kind });
export const findPeople = (people: Person[], written: string) => {
  const key = sameKey(written);
  const exact = people.filter((p) => p.id === written.trim() || sameKey(fullName(p)) === key);
  return exact.length ? exact : people.filter((p) => sameKey(p.name) === key || sameKey(`${p.prefix} ${p.name}`) === key);
};

const slug = (name: string) => name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item';
export const newId = (name: string) => `${slug(name)}-${Math.random().toString(36).slice(2, 9)}`;

/** Always the same id for the same words, so saving twice changes one thing and never makes two. */
export function stableId(name: string, ...content: string[]) {
  // The "cyrb53" hash: it mixes the text into two numbers.
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (const char of JSON.stringify([name, ...content])) {
    const n = char.codePointAt(0)!;
    a = Math.imul(a ^ n, 2654435761);
    b = Math.imul(b ^ n, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${slug(name)}-${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`;
}
/** A stable id for a new venue or person. Steps aside if that id belongs to something renamed since. */
export function idForName(name: string, taken: { id: string }[]) {
  for (let n = 0; ; n += 1) {
    const id = stableId(name.trim(), sameKey(name), String(n));
    if (!taken.some((x) => x.id === id)) return id;
  }
}

// ---- Spreadsheet files ----

// A cell that starts with = + - or @ could run as a formula in a spreadsheet, so it
// gets a ' in front. Reading the file takes that one ' away again.
const cell = (v: string) => `"${(/^'*[=+\-@]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`;
export const toCsv = (rows: string[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n');

/** Every row with something in it, and its row number in the spreadsheet. */
export function readTable(input: string): { row: number; cells: string[] }[] {
  const rows: string[][] = [[]];
  let value = '';
  let quoted = false;
  const data = input.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const firstLine = data.slice(0, data.indexOf('\n') < 0 ? undefined : data.indexOf('\n'));
  const comma = [',', '\t', ';'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  for (let i = 0; i < data.length; i += 1) {
    const c = data[i];
    if (quoted) {
      if (c === '"' && data[i + 1] === '"') { value += '"'; i += 1; } else if (c === '"') quoted = false;
      else value += c;
    } else if (c === '"' && value === '') quoted = true;
    else if (c === comma || c === '\n') { rows.at(-1)!.push(value); value = ''; if (c === '\n') rows.push([]); } else value += c;
  }
  rows.at(-1)!.push(value);
  return rows.map((cells, i) => ({ row: i + 1, cells: cells.map((x) => x.replace(/^'(?='*[=+\-@])/, '')) })).filter((r) => r.cells.some((x) => x.trim()));
}
