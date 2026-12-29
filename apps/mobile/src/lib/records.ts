// How organizers edit things. Every item becomes a set of named text boxes, and
// the same names are the columns of the CSV files.
import type { CatalogKind, EventView } from '@academy/shared';

import { clock, dayKey, moment } from '@/lib/format';
import { fullName } from '@/lib/store';

export type Kind = Exclude<CatalogKind, 'message' | 'user'>;
export type FieldKind = 'text' | 'long' | 'yesno' | 'pick' | 'people';
export type FieldInfo = { key: string; label: string; kind: FieldKind; hint?: string; options?: string[] };
export type Form = Record<string, string>;

export const KINDS: Record<Kind, { one: string; many: string }> = {
  event: { one: 'Event details', many: 'Event details' }, session: { one: 'session', many: 'Sessions' }, person: { one: 'person', many: 'Speakers and artists' },
  venue: { one: 'venue', many: 'Venues' }, type: { one: 'type', many: 'Session types' }, sponsor: { one: 'sponsor', many: 'Sponsors' }, exhibitor: { one: 'exhibitor', many: 'Exhibitors' },
};
const text = (key: string, label: string, hint?: string): FieldInfo => ({ key, label, kind: 'text', hint });
const long = (key: string, label: string): FieldInfo => ({ key, label, kind: 'long' });
const yesno = (key: string, label: string): FieldInfo => ({ key, label, kind: 'yesno', options: ['no', 'yes'] });
const pick = (key: string, label: string, options: string[]): FieldInfo => ({ key, label, kind: 'pick', options });

export function fieldsOf(kind: Kind, view: EventView): FieldInfo[] {
  switch (kind) {
    case 'event': return [
      text('name', 'Name'), text('bannerTitle', 'Banner title'), text('bannerScript', 'Banner script line'), text('bannerUrl', 'Banner picture address', 'Leave empty to use the drawn banner'),
      text('tagline', 'Tagline'), text('location', 'Location'), text('startsOn', 'First day', '2025-04-23'), text('endsOn', 'Last day', '2025-04-24'),
      text('timeZone', 'Time zone', 'America/Denver'), text('zoneLabel', 'Time zone label', 'MDT'), long('verse', 'Verse'), text('verseRef', 'Verse reference'), long('about', 'About'),
      yesno('frozen', 'Freeze all schedules'), yesno('allowPast', 'Let people add sessions that are over'),
    ];
    case 'session': return [
      text('title', 'Title'), text('date', 'Date', '2025-04-23'), text('start', 'Start', '9:00am'), text('end', 'End', '9:30am'),
      pick('venue', 'Venue', ['', ...view.venues.map((v) => v.name)]), pick('type', 'Type', ['', ...view.types.map((t) => t.name)]),
      pick('subtype', 'Subtype', ['', ...new Set(view.types.flatMap((t) => t.subtypes))]), long('description', 'Description'),
      { key: 'people', label: 'People', kind: 'people' }, text('audience', 'Audience', 'All; High School'), text('subject', 'Subject'),
      yesno('limited', 'Limit the seats'), text('seats', 'Seats', 'Only used when seats are limited'), pick('status', 'Status', ['published', 'cancelled']),
      yesno('pinned', 'Pinned (people cannot change it)'), yesno('ticket', 'Needs a ticket or registration'),
    ];
    case 'person': return [text('prefix', 'Prefix', 'Mr.'), text('name', 'Name'), text('classYear', 'Class year', '25'), text('title', 'Title'), text('organization', 'Organization'), text('website', 'Website'), long('bio', 'Bio'), pick('kind', 'Listed as', ['speaker', 'artist'])];
    case 'venue': return [text('name', 'Name')];
    case 'type': return [text('name', 'Name'), text('color', 'Color', '#B7CDFF'), text('subtypes', 'Subtypes', 'Separate with ;'), text('limit', 'Most per person', 'Leave empty for no limit')];
    case 'sponsor': return [text('name', 'Name'), pick('tier', 'Tier', ['Platinum', 'Gold', 'Silver', 'Bronze']), text('website', 'Website'), long('description', 'Description')];
    case 'exhibitor': return [text('name', 'Name'), text('booth', 'Booth'), long('description', 'Description')];
  }
}

const bool = (v: boolean) => (v ? 'yes' : 'no');
const list = (v: string) => (v ?? '').split(';').map((x) => x.trim()).filter(Boolean);

export function itemsOf(kind: Kind, view: EventView): { id: string; name: string; note: string }[] {
  const zone = view.event.timeZone;
  switch (kind) {
    case 'event': return [{ id: view.event.id, name: view.event.name, note: '' }];
    case 'session': return view.sessions.map((s) => ({ id: s.id, name: s.title, note: `${dayKey(s.startsAt, zone)}, ${clock(s.startsAt, zone)} to ${clock(s.endsAt, zone)}, ${view.venues.find((v) => v.id === s.venueId)?.name ?? 'no venue'}` }));
    case 'person': return view.people.map((p) => ({ id: p.id, name: fullName(p), note: p.title }));
    case 'venue': return view.venues.map((v) => ({ id: v.id, name: v.name, note: '' }));
    case 'type': return view.types.map((t) => ({ id: t.id, name: t.name, note: t.subtypes.join('; ') }));
    case 'sponsor': return view.sponsors.map((x) => ({ id: x.id, name: x.name, note: x.tier }));
    case 'exhibitor': return view.exhibitors.map((x) => ({ id: x.id, name: x.name, note: x.booth }));
  }
}

export function toForm(kind: Kind, id: string, view: EventView): Form {
  const zone = view.event.timeZone;
  if (kind === 'session') {
    const s = view.sessions.find((x) => x.id === id);
    if (!s) return { date: view.event.startsOn, status: 'published', limited: 'no', pinned: 'no', ticket: 'no' };
    return {
      title: s.title, date: dayKey(s.startsAt, zone), start: clock(s.startsAt, zone), end: clock(s.endsAt, zone),
      venue: view.venues.find((v) => v.id === s.venueId)?.name ?? '', type: view.types.find((t) => t.id === s.typeId)?.name ?? '', subtype: s.subtype,
      description: s.description, people: s.people.map((p) => (p.role === 'speaker' ? p.id : `${p.id} (${p.role})`)).join('; '),
      audience: s.audience.join('; '), subject: s.subject.join('; '), limited: bool(s.limited), seats: s.limited ? String(s.capacity) : '',
      status: s.status, pinned: bool(s.pinned), ticket: bool(s.ticket),
    };
  }
  const all: Record<Exclude<Kind, 'session'>, { id: string }[]> = { event: [view.event], person: view.people, venue: view.venues, type: view.types, sponsor: view.sponsors, exhibitor: view.exhibitors };
  const found = all[kind].find((x) => x.id === id) as Record<string, unknown> | undefined;
  if (!found) return kind === 'person' ? { kind: 'speaker' } : kind === 'sponsor' ? { tier: 'Gold' } : kind === 'type' ? { color: '#B7CDFF' } : {};
  return Object.fromEntries(fieldsOf(kind, view).map(({ key }) => {
    const v = found[key];
    return [key, typeof v === 'boolean' ? bool(v) : Array.isArray(v) ? v.join('; ') : v === null || v === undefined ? '' : String(v)];
  }));
}

/** The form as the server wants it, or a sentence about what to fix. */
export function fromForm(kind: Kind, form: Form, view: EventView): { data: Record<string, unknown> } | { problem: string } {
  const get = (key: string) => (form[key] ?? '').trim();
  const yes = (key: string) => get(key).toLowerCase() === 'yes';
  if (kind !== 'session') {
    if (!get('name')) return { problem: 'Add a name.' };
    const data: Record<string, unknown> = Object.fromEntries(fieldsOf(kind, view).map((f) => [f.key, f.kind === 'yesno' ? yes(f.key) : get(f.key)]));
    if (kind === 'type') {
      if (!/^#[0-9a-f]{6}$/i.test(get('color'))) return { problem: 'The color must look like #B7CDFF.' };
      if (get('limit') && !/^[1-9]\d*$/.test(get('limit'))) return { problem: 'The limit must be a whole number.' };
      Object.assign(data, { subtypes: list(get('subtypes')), limit: get('limit') ? Number(get('limit')) : null });
    }
    if (kind === 'event') {
      try { clock(0, get('timeZone')); } catch { return { problem: 'That time zone is not known. Try America/Denver.' }; }
    }
    return { data };
  }
  const zone = view.event.timeZone;
  const [startsAt, endsAt] = [moment(get('date'), get('start'), zone), moment(get('date'), get('end'), zone)];
  if (!get('title')) return { problem: 'Add a title.' };
  if (startsAt === null || endsAt === null) return { problem: 'Write the date like 2025-04-23 and the times like 9:00am.' };
  if (endsAt <= startsAt) return { problem: 'The session must end after it starts.' };
  const find = (items: { id: string; name: string }[], name: string) => items.find((x) => x.name.toLowerCase() === name.toLowerCase())?.id ?? null;
  const [venueId, typeId] = [find(view.venues, get('venue')), find(view.types, get('type'))];
  if (get('venue') && !venueId) return { problem: `There is no venue called "${get('venue')}".` };
  if (get('type') && !typeId) return { problem: `There is no type called "${get('type')}".` };
  if (yes('limited') && !/^[1-9]\d*$/.test(get('seats'))) return { problem: 'Write how many seats there are.' };
  const people = list(get('people')).map((p) => {
    const m = p.match(/^(\S+)(?: \((speaker|moderator|artist)\))?$/);
    return { id: m?.[1] ?? p, role: m?.[2] ?? 'speaker' };
  });
  const stranger = people.find((p) => !view.people.some((q) => q.id === p.id));
  if (stranger) return { problem: `There is no person with the id "${stranger.id}".` };
  return {
    data: {
      title: get('title'), startsAt, endsAt, venueId, typeId, subtype: get('subtype'), description: get('description'), people,
      audience: list(get('audience')), subject: list(get('subject')), limited: yes('limited'), capacity: yes('limited') ? Number(get('seats')) : 5000,
      status: get('status') || 'published', pinned: yes('pinned'), ticket: yes('ticket'),
    },
  };
}

// A cell that starts with = + - or @ could run as a formula in a spreadsheet.
const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`;
export const toCsv = (rows: string[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n');
export function fromCsv(input: string): Form[] {
  const rows: string[][] = [[]];
  let value = '';
  let quoted = false;
  const data = input.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < data.length; i += 1) {
    const c = data[i];
    if (quoted) {
      if (c === '"' && data[i + 1] === '"') { value += '"'; i += 1; } else if (c === '"') quoted = false;
      else value += c;
    } else if (c === '"') quoted = true;
    else if (c === ',' || c === '\n') { rows.at(-1)!.push(value); value = ''; if (c === '\n') rows.push([]); } else value += c;
  }
  rows.at(-1)!.push(value);
  const [head, ...rest] = rows.filter((r) => r.some((x) => x.trim()));
  return rest.map((r) => Object.fromEntries((head ?? []).map((h, i) => [h.trim(), (r[i] ?? '').replace(/^'(?=[=+\-@])/, '')])));
}
export const newId = (name: string) =>
  `${name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item'}-${Math.random().toString(36).slice(2, 7)}`;
