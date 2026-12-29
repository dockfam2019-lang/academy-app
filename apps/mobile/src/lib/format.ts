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

/** A wall-clock date and time in a zone, as a moment. "2025-04-23", "1:30pm". Null if it makes no sense. */
export function moment(day: string, time: string, zone: string) {
  const t = time.trim().toLowerCase().match(/^(\d{1,2})(?::(\d\d))?\s*(am|pm)$/);
  if (!t || !/^\d{4}-\d\d-\d\d$/.test(day.trim()) || Number(t[1]) < 1 || Number(t[1]) > 12 || Number(t[2] ?? 0) > 59) return null;
  const hour = (Number(t[1]) % 12) + (t[3] === 'pm' ? 12 : 0);
  const wall = Date.parse(`${day.trim()}T${String(hour).padStart(2, '0')}:${t[2] ?? '00'}:00Z`);
  if (Number.isNaN(wall)) return null;
  // Read the wall time as UTC, see how far off the zone's clock is, and correct it.
  const offset = (ms: number) => {
    const text = format(ms, zone, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, 'sv-SE');
    return Date.parse(`${text.replace(' ', 'T')}:00Z`) - ms;
  };
  const first = wall - offset(wall);
  return wall - offset(first);
}
