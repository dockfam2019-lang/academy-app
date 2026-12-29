// The schedule, shared by every screen so a sign-up on one shows on all of them.
import type { SessionView } from '@academy/shared';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';

import { detailsOf } from '@/content/demo-event';
import { type Action, change, loadSchedule, type ScheduleState } from '@/lib/demo-api';

type Store = {
  state: ScheduleState;
  reload: () => Promise<void>;
  /** Signs up or cancels. Returns what went wrong, or null. */
  act: (action: Action, view: SessionView) => Promise<string | null>;
};

const Context = createContext<Store | null>(null);

export function ScheduleProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ScheduleState>({ kind: 'loading' });

  useEffect(() => {
    let active = true;
    loadSchedule().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, []);

  async function reload() {
    setState({ kind: 'loading' });
    setState(await loadSchedule());
  }

  async function act(action: Action, view: SessionView) {
    const result = await change(action, view.session.id, { kind: 'ready', view, writesOpen: true });
    if (result.state.kind === 'failed') return result.state.message;
    if (result.state.kind === 'ready') {
      const saved = result.state.view;
      setState((now) =>
        now.kind !== 'ready'
          ? now
          : { ...now, sessions: now.sessions.map((s) => (s.session.id === saved.session.id ? saved : s)) },
      );
    }
    return result.problem;
  }

  return <Context.Provider value={{ state, reload, act }}>{children}</Context.Provider>;
}

export function useSchedule() {
  const store = useContext(Context);
  if (!store) throw new Error('useSchedule needs a ScheduleProvider');
  return store;
}

export const forEveryone = (v: SessionView) => detailsOf(v.session.id).track === null;
export const seatsLeft = (v: SessionView) => Math.max(0, v.session.capacity - v.session.confirmedCount);
export const cancelled = (v: SessionView) => v.session.status === 'cancelled';

/** The session this visitor already has a seat in at the same time, if any. */
export function clashFor(view: SessionView, all: SessionView[]) {
  return all.find(
    (o) =>
      o.session.id !== view.session.id && o.me?.status === 'confirmed' && !cancelled(o) &&
      o.session.startsAt < view.session.endsAt && view.session.startsAt < o.session.endsAt,
  );
}

/** Groups sessions that start at the same time. */
export function bySlot(sessions: SessionView[]) {
  const slots = new Map<number, SessionView[]>();
  for (const s of sessions) slots.set(s.session.startsAt, [...(slots.get(s.session.startsAt) ?? []), s]);
  return [...slots].map(([startsAt, items]) => ({ startsAt, items }));
}

export function statusText(v: SessionView): { text: string; tone: 'in' | 'wait' | 'low' | 'plain' } {
  const left = seatsLeft(v);
  if (cancelled(v)) return { text: 'Cancelled', tone: 'low' };
  if (forEveryone(v)) return { text: 'Everyone is invited', tone: 'plain' };
  if (v.me?.status === 'confirmed') return { text: 'You have a seat', tone: 'in' };
  if (v.me) return { text: `You are number ${v.me.waitlistPosition} in line`, tone: 'wait' };
  if (left === 0) return { text: v.session.waitlistCount ? `Full, ${v.session.waitlistCount} waiting` : 'Full', tone: 'low' };
  return { text: left === 1 ? '1 seat left' : `${left} seats left`, tone: left <= 5 ? 'low' : 'plain' };
}
