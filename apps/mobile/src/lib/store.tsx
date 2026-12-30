// The event, the visitor's schedule, the filters and the message box, shared by every page.
import type { EventSession, EventView, Person } from '@academy/shared';
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';

import { type Action, change, DEMO_USER_ID, type EventState, loadEvent } from '@/lib/demo-api';
import { clock, dayKey } from '@/lib/format';

export type Filters = {
  search: string; date: string; venue: string; type: string; subtype: string; audience: string; subject: string;
  popular: boolean; mine: boolean;
};
export const NO_FILTERS: Filters = { search: '', date: '', venue: '', type: '', subtype: '', audience: '', subject: '', popular: false, mine: false };
export type Box = { title: string; body?: string; yes?: string; onYes?: () => void; content?: ReactNode };

type Store = {
  state: EventState;
  reload: () => Promise<void>;
  busy: string | null; // the session being saved
  toggle: (session: EventSession) => void;
  filters: Filters;
  setFilters: (next: Partial<Filters>) => void;
  box: Box | null;
  setBox: (box: Box | null) => void;
};
const Context = createContext<Store | null>(null);

export function EventProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<EventState>({ kind: 'loading' });
  const [busy, setBusy] = useState<string | null>(null);
  const [filters, set] = useState(NO_FILTERS);
  const [box, setBox] = useState<Box | null>(null);

  // Two loads can overlap. Only the answer to the newest one counts, and a load
  // that fails never takes away an event that is already on the screen.
  const newest = useRef(0);
  async function reload() {
    const mine = (newest.current += 1);
    const next = await loadEvent();
    if (mine === newest.current) setState((now) => (next.kind === 'failed' && now.kind === 'ready' ? now : next));
  }
  useEffect(() => {
    let active = true;
    const mine = (newest.current += 1);
    loadEvent().then((next) => active && mine === newest.current && setState(next));
    return () => {
      active = false;
    };
  }, []);

  async function act(action: Action, session: EventSession) {
    setBusy(session.id);
    const before = { session: { ...session, status: session.status }, me: session.me };
    const result = await change(action, session.id, { kind: 'ready', view: before, writesOpen: true });
    setBusy(null);
    if (result.state.kind === 'ready') {
      const { session: saved, me } = result.state.view;
      setState((now) =>
        now.kind !== 'ready' ? now : {
          kind: 'ready',
          view: { ...now.view, sessions: now.view.sessions.map((s) => (s.id === saved.id ? { ...s, ...saved, me } : s)) },
        },
      );
    }
    const problem = result.state.kind === 'failed' ? result.state.message : result.problem;
    if (problem) setBox({ title: action === 'signup' ? 'Not added' : 'Not removed', body: problem });
  }

  function toggle(session: EventSession) {
    if (busy || state.kind !== 'ready') return;
    const { view } = state;
    if (!view.writesOpen) return setBox({ title: 'Sign-ups are not open yet', body: 'You can look around now. Come back when sign-ups open to build your schedule.' });
    if (session.me) {
      const waiting = session.me.status === 'waitlisted';
      return setBox({
        title: waiting ? 'Leave the waitlist?' : 'Remove this from your schedule?',
        body: waiting ? 'You will lose your place in line.' : session.limited ? 'You may not get back in if it is full.' : session.title,
        yes: waiting ? 'Leave the waitlist' : 'Remove',
        onYes: () => act('cancel', session),
      });
    }
    if (session.limited && session.confirmedCount >= session.capacity) {
      return setBox({
        title: 'This session is full',
        body: `${session.waitlistCount === 0 ? 'Nobody is' : session.waitlistCount === 1 ? '1 person is' : `${session.waitlistCount} people are`} waiting. If a seat opens up, it goes to the next person in line.`,
        yes: 'Join the waitlist',
        onYes: () => act('signup', session),
      });
    }
    const clash = view.sessions.find((o) => o.me?.status === 'confirmed' && o.status !== 'cancelled' && o.startsAt < session.endsAt && session.startsAt < o.endsAt);
    if (clash) {
      const zone = view.event.timeZone;
      return setBox({
        title: 'You already have something at this time',
        body: `${clash.title}, ${clock(clash.startsAt, zone)} to ${clock(clash.endsAt, zone)}. Remove it first to add this one.`,
      });
    }
    return act('signup', session);
  }

  const setFilters = (next: Partial<Filters>) => set((now) => ({ ...now, ...next }));
  return <Context.Provider value={{ state, reload, busy, toggle, filters, setFilters, box, setBox }}>{children}</Context.Provider>;
}

export function useStore() {
  const store = useContext(Context);
  if (!store) throw new Error('useStore needs an EventProvider');
  return store;
}

/** The loaded event. Only use this inside <Frame>, which waits for it. */
export function useEvent(): EventView {
  const { state } = useStore();
  if (state.kind !== 'ready') throw new Error('the event is not loaded');
  return state.view;
}

export const fullName = (p: Person) => `${p.prefix ? `${p.prefix} ` : ''}${p.name}${p.classYear ? ` ('${p.classYear})` : ''}`;
export const taken = (s: EventSession) => s.confirmedCount + s.waitlistCount;
export const myself = (view: EventView) => view.users.find((u) => u.id === DEMO_USER_ID);

export function filterSessions(view: EventView, f: Filters) {
  const words = f.search.trim().toLowerCase();
  const names = new Map(view.people.map((p) => [p.id, fullName(p).toLowerCase()]));
  const found = view.sessions.filter(
    (s) =>
      (!f.mine || s.me) &&
      (!f.date || dayKey(s.startsAt, view.event.timeZone) === f.date) &&
      (!f.venue || s.venueId === f.venue) &&
      (!f.type || s.typeId === f.type) &&
      (!f.subtype || s.subtype === f.subtype) &&
      (!f.audience || s.audience.includes(f.audience)) &&
      (!f.subject || s.subject.includes(f.subject)) &&
      (!f.popular || taken(s) > 0) &&
      (!words || s.title.toLowerCase().includes(words) || s.people.some((p) => names.get(p.id)?.includes(words))),
  );
  return found;
}
export const daysOf = (view: EventView) => [...new Set(view.sessions.map((s) => dayKey(s.startsAt, view.event.timeZone)))].sort();
export function groupBy<T>(items: T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = groups.get(k);
    if (list) list.push(item);
    else groups.set(k, [item]);
  }
  return [...groups];
}
