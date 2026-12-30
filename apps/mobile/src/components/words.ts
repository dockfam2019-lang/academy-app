// Short pieces of text that several pages share.
import type { EventSession, EventView } from '@academy/shared';

import { dayKey, dayName, year } from '@/lib/format';

const DAY = 86_400_000;
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
/** Wed 23 */
export const shortDay = (key: string) => `${dayName(key).slice(0, 3)} ${Number(key.slice(8))}`;
/** Wednesday */
export const weekday = (key: string) => dayName(key).split(',')[0];

/** "April 23 to 24, 2025", or with the days of the week. */
export function dateRange({ startsOn, endsOn }: Pick<EventView['event'], 'startsOn' | 'endsOn'>, short = false) {
  const date = (key: string) => (short ? dayName(key).split(', ')[1] : dayName(key));
  if (startsOn === endsOn) return `${date(startsOn)}, ${year(startsOn)}`;
  const from = year(startsOn) === year(endsOn) ? date(startsOn) : `${date(startsOn)}, ${year(startsOn)}`;
  const sameMonth = short && startsOn.slice(0, 7) === endsOn.slice(0, 7);
  return `${from} to ${sameMonth ? Number(endsOn.slice(8)) : date(endsOn)}, ${year(endsOn)}`;
}

/** What the top bar says. Uses the sessions, or the event's dates when there are none yet. */
export function statusLine({ event, sessions }: EventView, now = Date.now()) {
  const today = dayKey(now, event.timeZone);
  const started = sessions.length ? now >= Math.min(...sessions.map((s) => s.startsAt)) : today >= event.startsOn;
  const over = sessions.length ? now > Math.max(...sessions.map((s) => s.endsAt)) && today >= event.endsOn : today > event.endsOn;
  const name = event.name.length > 48 ? 'This event' : event.name;
  if (over) return `${name} has ended`;
  if (started) return `${name} is happening now`;
  const days = Math.round((Date.parse(event.startsOn) - Date.parse(today)) / DAY);
  const when = days <= 0 ? 'today' : days === 1 ? 'tomorrow' : days <= 60 ? `in ${days} days` : dayName(event.startsOn);
  return `${name} starts ${when}`;
}

/** 1 h 15 min */
export function length({ startsAt, endsAt }: Pick<EventSession, 'startsAt' | 'endsAt'>) {
  const minutes = Math.round((endsAt - startsAt) / 60_000);
  const hours = Math.floor(minutes / 60);
  return [hours > 0 && `${hours} h`, minutes % 60 > 0 && `${minutes % 60} min`].filter(Boolean).join(' ');
}
