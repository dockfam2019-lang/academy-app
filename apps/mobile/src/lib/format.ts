// Dates and times, always in the event's own time zone.
const cache = new Map<string, Intl.DateTimeFormat>();
function format(ms: number, zone: string, options: Intl.DateTimeFormatOptions, locale = 'en-US') {
  const key = `${locale}${zone}${JSON.stringify(options)}`;
  let f = cache.get(key);
  if (!f) cache.set(key, (f = new Intl.DateTimeFormat(locale, { timeZone: zone, ...options })));
  return f.format(ms);
}
/** 8:00am */
export const clock = (ms: number, zone: string) =>
  format(ms, zone, { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, '').toLowerCase();
/** 2025-04-23, to group and compare days */
export const dayKey = (ms: number, zone: string) => format(ms, zone, { year: 'numeric', month: '2-digit', day: '2-digit' }, 'en-CA');
/** Wednesday, April 23 */
export const dayName = (key: string) => format(Date.parse(`${key}T12:00:00Z`), 'UTC', { weekday: 'long', month: 'long', day: 'numeric' });
export const year = (key: string) => key.slice(0, 4);

/** Wed, Apr 23 */
export const dayShort = (key: string) => format(Date.parse(`${key}T12:00:00Z`), 'UTC', { weekday: 'short', month: 'short', day: 'numeric' });
/** The day after (or some days after) "2025-04-23" */
export const addDays = (key: string, days: number) => new Date(Date.parse(`${key}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Reads 2025-04-23, 4/23/2025 or 4/23/25 and gives 2025-04-23. Null if it is no date. */
export function parseDate(text: string): string | null {
  const t = text.trim();
  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/);
  const us = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d\d)$/);
  if (!iso && !us) return null;
  const [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : [us![3].length === 2 ? `20${us![3]}` : us![3], us![1], us![2]];
  const key = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  const made = new Date(`${key}T12:00:00Z`);
  // JavaScript turns February 30 into March 2. That is a mistake, not a date.
  return Number.isNaN(made.getTime()) || made.toISOString().slice(0, 10) !== key ? null : key;
}

/** True when a time says for itself whether it is morning or afternoon. */
export const saysHalf = (text: string) => /[ap]|noon|midnight/i.test(text) || /^(1[3-9]|2\d|0):/.test(text.trim());

/**
 * Reads a time the way people type it: 9, 9:30, 930, 1pm, 9:00:00 AM, 13:30.
 * Gives minutes after midnight, or null. Without am or pm, 7 to 11 is morning
 * and 12 to 6 is afternoon. An end time also has to come after its start.
 */
export function parseTime(text: string, after?: number | null): number | null {
  const t = text.trim().toLowerCase();
  if (t === 'noon') return 720;
  if (t === 'midnight') return 0;
  const m = t.match(/^(\d{1,2})(?:[:.]?(\d\d))?(?::\d\d)?\s*(?:([ap])\.?\s*(?:m\.?)?)?$/);
  if (!m) return null;
  const [hour, minute] = [Number(m[1]), Number(m[2] ?? 0)];
  if (minute > 59 || hour > 23 || (m[3] && (hour < 1 || hour > 12))) return null;
  if (m[3]) return (hour % 12) * 60 + minute + (m[3] === 'p' ? 720 : 0);
  if (hour === 0 || hour > 12) return hour * 60 + minute;
  const guess = (hour < 7 ? hour + 12 : hour) * 60 + minute;
  return after != null && guess <= after && guess + 720 > after && guess < 720 ? guess + 720 : guess;
}
/** 570 becomes 9:30am */
export function timeText(minutes: number) {
  const m = ((minutes % 1440) + 1440) % 1440;
  const hour = Math.floor(m / 60);
  return `${hour % 12 || 12}:${String(m % 60).padStart(2, '0')}${hour < 12 ? 'am' : 'pm'}`;
}
/** 90 becomes 1 hr 30 min */
export const lengthText = (minutes: number) =>
  [minutes >= 60 && `${Math.floor(minutes / 60)} hr`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ');

/** A wall-clock date and time in a zone, as a moment. "2025-04-23", "1:30pm". Null if it makes no sense. */
export function moment(day: string, time: string, zone: string) {
  const [date, minutes] = [parseDate(day), parseTime(time)];
  if (date === null || minutes === null) return null;
  const wall = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  // Read the wall time as UTC, see how far off the zone's clock is, and correct it.
  const offset = (ms: number) => {
    const text = format(ms, zone, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, 'sv-SE');
    return Date.parse(`${text.replace(' ', 'T')}:00Z`) - ms;
  };
  const first = wall - offset(wall);
  return wall - offset(first);
}
