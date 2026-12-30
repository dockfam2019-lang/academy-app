// Reads a spreadsheet and works out what saving it would do, without saving
// anything. The import page shows this plan first.
import type { EventSession, EventView } from '@academy/shared';

import { clock, dayKey, dayShort, parseDate, parseTime, saysHalf } from '@/lib/format';
import {
  draftOf, emptySession, eventDays, fieldsOf, findPeople, type Form, fromForm, idForName, type Kind, KINDS, type ListKind, newPerson,
  readName, readTable, type Role, rowsOf, sameKey, savedSession, sessionFrom, splitList, stableId, toCsv, toForm,
} from '@/lib/records';
import { fullName } from '@/lib/store';

export type PlanRow = { row: number; id: string; name: string; note: string; data: unknown; state: 'new' | 'changed' | 'same' };
/** Something the rows need that is not in the event yet. It is saved before the rows. */
export type Extra = { kind: 'venue' | 'person' | 'type'; id: string; name: string; data: unknown };
export type Issue = { row: number; text: string };
export type Plan = { kind: Exclude<Kind, 'event'>; rows: PlanRow[]; extras: Extra[]; subtypes: string[]; problems: Issue[]; warnings: Issue[] };

type Column = { key: string; head: string; also?: string[]; help?: string };
const SESSION_COLUMNS: Column[] = [
  { key: 'title', head: 'Title', also: ['name', 'session', 'session title', 'session name'], help: 'The name of the session. Always needed.' },
  { key: 'date', head: 'Date', also: ['day'], help: '4/23/2025 or 2025-04-23. Always needed.' },
  { key: 'start', head: 'Start', also: ['start time', 'starts'], help: '9:00am. Always needed.' },
  { key: 'end', head: 'End', also: ['end time', 'ends'], help: '9:30am. Always needed.' },
  { key: 'venue', head: 'Venue', also: ['room', 'location', 'place'], help: 'New venues are added for you.' },
  { key: 'type', head: 'Type', also: ['session type'], help: 'Must be one of the types of this event.' },
  { key: 'subtype', head: 'Subtype', also: ['sub type', 'sub-type'] },
  { key: 'people', head: 'People', also: ['speakers', 'speaker', 'presenter', 'presenters', 'person'], help: 'Names with ; between them. Write (moderator) or (artist) after a name to set the role. New people are added for you.' },
  { key: 'description', head: 'Description', also: ['details', 'about'] },
  { key: 'audience', head: 'Audience', help: 'All; High School' },
  { key: 'subject', head: 'Subject', also: ['subjects'] },
  { key: 'seats', head: 'Seats', also: ['capacity'], help: 'Leave empty for no limit.' },
  { key: 'limited', head: 'Limit the seats', also: ['limited'] },
  { key: 'status', head: 'Status' },
  { key: 'pinned', head: 'Pinned' },
  { key: 'ticket', head: 'Ticket needed', also: ['ticket'] },
];
const EXTRA_COLUMNS = ['limited', 'status', 'pinned', 'ticket']; // in a download, but not in the blank template
export const HELP = SESSION_COLUMNS.filter((c) => c.help);

const columnsOf = (kind: Plan['kind']): Column[] =>
  (kind === 'session' ? SESSION_COLUMNS : fieldsOf(kind).map((f) => ({ key: f.key, head: f.label })));

export const template = (kind: Plan['kind']) => toCsv([columnsOf(kind).filter((c) => !EXTRA_COLUMNS.includes(c.key)).map((c) => c.head)]);

/** Everything of one kind as a file. Importing it again changes nothing. */
export function exportFile(kind: Plan['kind'], view: EventView) {
  const columns = columnsOf(kind);
  const forms = kind === 'session' ? view.sessions.map((s) => ({ id: s.id, form: sessionForm(s, view) })) : rowsOf(kind, view).map((x) => ({ id: x.id, form: toForm(kind, x.id, view) }));
  return toCsv([[...columns.map((c) => c.head), 'Id'], ...forms.map(({ id, form }) => [...columns.map((c) => form[c.key] ?? ''), id])]);
}

/** Uses the name when only one thing has it. Otherwise the id, which is never in doubt. */
const nameOrId = (items: { id: string; name: string }[], id: string | null) => {
  const item = items.find((x) => x.id === id);
  if (!item) return '';
  return items.filter((x) => sameKey(x.name) === sameKey(item.name)).length === 1 ? item.name : item.id;
};
function sessionForm(s: EventSession, view: EventView): Form {
  const d = draftOf(s, view.event.timeZone);
  const people = s.people.map((p) => {
    const person = view.people.find((x) => x.id === p.id);
    const name = person ? fullName(person) : p.id;
    const clear = !/[;,]|\((speaker|moderator|artist)\)$/.test(name) && findPeople(view.people, name).length === 1;
    return `${clear ? name : p.id}${p.role === 'speaker' ? '' : ` (${p.role})`}`;
  });
  const yes = (v: boolean) => (v ? 'yes' : 'no');
  return {
    title: d.title, date: d.day, start: d.start, end: d.end, venue: nameOrId(view.venues, d.venueId), type: nameOrId(view.types, d.typeId), subtype: d.subtype,
    people: people.join('; '), description: d.description, audience: d.audience.join('; '), subject: d.subject.join('; '), seats: d.seats,
    limited: yes(d.limited), status: d.status, pinned: yes(d.pinned), ticket: yes(d.ticket),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a).replaceAll('\\r\\n', '\\n') === JSON.stringify(b).replaceAll('\\r\\n', '\\n');

export function planImport(kind: Plan['kind'], input: string, view: EventView): Plan | { problem: string } {
  const [head, ...body] = readTable(input);
  if (!head) return { problem: 'This file is empty.' };
  const columns = [...columnsOf(kind), { key: 'id', head: 'Id' }];
  const keys = head.cells.map((h) => {
    const name = sameKey(h);
    return columns.find((c) => sameKey(c.head) === name || c.key.toLowerCase() === name || (c as Column).also?.includes(name))?.key;
  });
  const needed = kind === 'session' ? ['title', 'date', 'start', 'end'] : ['name'];
  // A file that only names saved items by their id may leave the other columns out.
  const missing = keys.includes('id') ? [] : needed.filter((k) => !keys.includes(k)).map((k) => `"${columns.find((c) => c.key === k)!.head}"`);
  if (missing.length) return { problem: `The first row needs a column called ${missing.join(' and ')}. Download the blank template to see how it should look.` };
  if (body.length === 0) return { problem: 'The file has column names but no rows under them.' };

  const plan: Plan = { kind, rows: [], extras: [], subtypes: [], problems: [], warnings: [] };
  head.cells.forEach((h, i) => { if (h.trim() && !keys[i]) plan.warnings.push({ row: head.row, text: `The column "${h.trim()}" is not used.` }); });
  const maker = kind === 'session' ? sessionMaker(view, plan) : itemMaker(kind, view, plan);
  const seen = new Map<string, number>();
  for (const { row, cells } of body) {
    const form: Form = {};
    keys.forEach((key, i) => { if (key && !form[key]) form[key] = (cells[i] ?? '').trim(); });
    const made = maker(row, form);
    if (!made) continue; // its problem is on the list
    const twin = seen.get(made.id);
    if (twin) plan.problems.push({ row, text: form.id ? `This row has the same id as row ${twin}. Clear the id to add it as a new ${KINDS[kind].one}.` : `Row ${twin} already has this name.` });
    else { seen.set(made.id, row); plan.rows.push({ row, ...made }); }
  }
  return plan;
}
type Maker = (row: number, form: Form) => Omit<PlanRow, 'row'> | null;

function itemMaker(kind: ListKind, view: EventView, plan: Plan): Maker {
  const saved = rowsOf(kind, view);
  return (row, form) => {
    const name = form.name ?? '';
    // Without an id, an item with the same name is the same item.
    const written = [form.prefix, name].filter(Boolean).join(' ') + (form.classYear ? ` ('${form.classYear})` : '');
    const known = saved.find((x) => x.id === form.id) ?? (form.id ? undefined : kind === 'person' ? findPeople(view.people, written)[0] : saved.find((x) => sameKey(x.name) === sameKey(name)));
    const id = known?.id ?? (form.id ? stableId(name, view.event.id, 'id', form.id) : idForName(kind === 'person' ? written : name, saved));
    const now = saved.find((x) => x.id === id);
    // Columns the file does not have, and choices left empty, keep what is there.
    const base = toForm(kind, id, view);
    const typed = Object.entries(form).filter(([key, value]) => value !== '' || (key in form && !['kind', 'tier', 'color'].includes(key)));
    const full = { ...base, ...Object.fromEntries(typed) };
    // Found by its name: keep the name as it is saved, whatever capitals the file uses.
    if (now && !form.id) for (const key of ['name', 'prefix', 'classYear']) if (base[key]) full[key] = base[key];
    // "Mrs. Ann Lee ('07)" in the name column is a prefix, a name and a class year.
    if (kind === 'person' && !now && !full.prefix && !full.classYear) Object.assign(full, readName(name));
    for (const f of fieldsOf(kind)) {
      if (f.kind !== 'pick' || !full[f.key]) continue;
      const option = f.options!.find((o) => sameKey(o) === sameKey(full[f.key]));
      if (!option) { plan.problems.push({ row, text: `"${full[f.key]}" cannot be used for ${f.label.toLowerCase()}. Use ${f.options!.join(', ')}.` }); return null; }
      full[f.key] = option;
    }
    const made = fromForm(kind, full, view);
    if ('problem' in made) { plan.problems.push({ row, text: made.problem }); return null; }
    const before = now && fromForm(kind, toForm(kind, id, view), view);
    const state = !before ? 'new' : 'data' in before && same(before.data, made.data) ? 'same' : 'changed';
    return { id, name: kind === 'person' ? written || full.name : full.name, note: '', data: made.data, state };
  };
}

function sessionMaker(view: EventView, plan: Plan): Maker {
  const zone = view.event.timeZone;
  const days = eventDays(view.event);
  const copies = new Map<string, number>(); // how often the same row was in the file so far
  const venues = [...view.venues];
  const people = [...view.people];
  const types = view.types.map((t) => ({ ...t, subtypes: [...t.subtypes] }));

  return (row, form) => {
    const problems: string[] = [];
    const warnings: string[] = [];
    const extras: Extra[] = [];
    const has = (key: string) => form[key] !== undefined;
    const get = (key: string) => form[key] ?? '';

    const date = parseDate(get('date'));
    const times = [get('start'), get('end')];
    // The id: from the file if this event knows it, otherwise made from the row itself.
    const key = [sameKey(get('title')), date ?? get('date'), String(parseTime(times[0])), sameKey(get('venue'))];
    const copy = copies.get(key.join('|')) ?? 0;
    const known = view.sessions.find((s) => s.id === get('id'));
    if (!get('id')) copies.set(key.join('|'), copy + 1);
    const id = known?.id ?? (get('id') ? stableId(get('title'), view.event.id, 'id', get('id')) : stableId(get('title'), view.event.id, ...key, String(copy)));
    const before = known ?? view.sessions.find((s) => s.id === id);
    const draft = before ? draftOf(before, zone) : emptySession('');

    if (has('title')) draft.title = get('title');
    if (has('date') || !before) {
      if (!get('date')) problems.push('The date is missing.');
      else if (!date) problems.push(`"${get('date')}" is not a date. Write it like 4/23/2025.`);
      else {
        draft.day = date;
        if (!days.includes(date)) warnings.push(`${dayShort(date)}, ${date.slice(0, 4)} is not a day of this event.`);
      }
    }
    for (const [i, side] of (['start', 'end'] as const).entries()) {
      if (!has(side) && before) continue;
      if (!times[i]) problems.push(`The ${side} time is missing.`);
      else if (parseTime(times[i]) === null) problems.push(`"${times[i]}" is not a time. Write it like 9:00am.`);
      else draft[side] = times[i];
    }

    if (has('venue')) {
      const written = get('venue');
      const found = venues.filter((v) => v.id === written || sameKey(v.name) === sameKey(written));
      if (!written) draft.venueId = null;
      else if (found.length) draft.venueId = (found.find((v) => v.id === written) ?? found[0]).id;
      else {
        const venue = { id: idForName(written, venues), name: written };
        venues.push(venue);
        extras.push({ kind: 'venue', id: venue.id, name: written, data: { name: written } });
        draft.venueId = venue.id;
      }
    }

    const type = types.find((t) => t.id === get('type') || sameKey(t.name) === sameKey(get('type')));
    if (has('type')) {
      if (get('type') && !type) problems.push(`There is no type called "${get('type')}". Use ${types.map((t) => t.name).join(', ') || 'a type you have added'}, or add it under Types first.`);
      draft.typeId = type?.id ?? null;
    }
    if (has('subtype')) draft.subtype = get('subtype');

    if (has('people')) {
      const list: typeof draft.people = [];
      for (const { written, role } of readPeople(get('people'), (name) => findPeople(people, name).length > 0)) {
        const found = findPeople(people, written);
        if (found.length > 1) problems.push(`More than one person is called "${written}". Add the class year, or use the id from the People download.`);
        else if (!found.length && /^[a-z0-9]+([-_][a-z0-9]+)+$/.test(written)) problems.push(`There is no person with the id "${written}".`);
        else {
          let person = found[0];
          if (!person) {
            person = { id: idForName(written, people), ...newPerson(written, role === 'artist' ? 'artist' : 'speaker') };
            people.push(person);
            const { id: personId, ...data } = person;
            extras.push({ kind: 'person', id: personId, name: fullName(person), data });
            if (!person.name.includes(' ')) warnings.push(`"${written}" is one word. Is that a full name?`);
          }
          if (!list.some((p) => p.id === person.id)) list.push({ id: person.id, role });
        }
      }
      draft.people = list;
    }

    if (has('description')) draft.description = get('description');
    if (has('audience')) draft.audience = splitList(get('audience'));
    if (has('subject')) draft.subject = splitList(get('subject'));
    const yes = (k: string) => /^(yes|y|true|x|1)$/i.test(get(k));
    if (has('seats') || has('limited')) {
      draft.limited = get('limited') ? yes('limited') : get('seats') !== '';
      draft.seats = draft.limited ? get('seats') || draft.seats : '';
    }
    if (get('status')) {
      if (/^cancell?ed$/i.test(get('status'))) draft.status = 'cancelled';
      else if (/^published$/i.test(get('status'))) draft.status = 'published';
      else problems.push(`"${get('status')}" is not a status. Use published or cancelled.`);
    }
    if (get('pinned')) draft.pinned = yes('pinned');
    if (get('ticket')) draft.ticket = yes('ticket');

    const made = problems.length ? null : sessionFrom(draft, zone, before);
    if (made && 'problem' in made) problems.push(made.problem);
    if (!made || 'problem' in made) {
      // Things only this row needed are not made after all.
      for (const x of extras) for (const list of [venues, people]) { const at = list.findIndex((y) => y.id === x.id); if (at >= 0) list.splice(at, 1); }
      plan.problems.push(...problems.map((text) => ({ row, text })));
      return null;
    }

    const state = !before ? 'new' : same(savedSession(before), made.data) ? 'same' : 'changed';
    if (state !== 'same') {
      if (times.some((t) => t && !saysHalf(t))) warnings.push(`No am or pm, so we read this as ${clock(made.data.startsAt, zone)} to ${clock(made.data.endsAt, zone)}.`);
      if (!before && view.sessions.some((s) => s.startsAt === made.data.startsAt && sameKey(s.title) === sameKey(draft.title))) warnings.push(`"${draft.title}" is already in the event at this time. This adds a second one.`);
      if (type && draft.subtype && !type.subtypes.some((x) => sameKey(x) === sameKey(draft.subtype))) {
        type.subtypes.push(draft.subtype);
        plan.subtypes.push(`${draft.subtype} (${type.name})`);
        const { id: typeId, ...data } = type;
        plan.extras = [...plan.extras.filter((x) => x.id !== typeId || x.kind !== 'type'), { kind: 'type', id: typeId, name: type.name, data }];
      }
      plan.warnings.push(...warnings.map((text) => ({ row, text })));
    }
    plan.extras.push(...extras);
    const note = `${dayShort(dayKey(made.data.startsAt, zone))}, ${clock(made.data.startsAt, zone)} to ${clock(made.data.endsAt, zone)}`;
    return { id, name: draft.title, note, data: made.data, state };
  };
}

/** Splits "Ann Lee; Sam Roe (moderator)" into names and roles. Commas work too, but not inside "Sam Roe, Jr." */
function readPeople(cell: string, isKnown: (name: string) => boolean): { written: string; role: Role }[] {
  const withRole = (entry: string) => {
    const m = entry.match(/^(.*?)\s*\((speaker|moderator|artist)\)$/i);
    return { written: m?.[1] ?? entry, role: (m?.[2].toLowerCase() ?? 'speaker') as Role };
  };
  return cell.split(/[;\n]/).map((x) => x.trim()).filter(Boolean).flatMap((entry) => {
    const whole = withRole(entry);
    if (isKnown(whole.written)) return [whole];
    return entry.split(/,(?!\s*(?:jr|sr|ii|iii|iv|phd|md)\b)/i).map((x) => x.trim()).filter(Boolean).map(withRole);
  });
}
