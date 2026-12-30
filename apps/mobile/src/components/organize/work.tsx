// What every part of the workspace shares: which page is open, the question
// window, the short messages at the bottom, and the guard for unsaved changes.
import { useLocalSearchParams } from 'expo-router';
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { C } from '@/design';
import { save, type Saved } from '@/lib/demo-api';
import { type Kind, KINDS } from '@/lib/records';
import { useStore } from '@/lib/store';

import { Btn, Dialog, Icon, isWeb, Txt, W, web } from './kit';

/** Where you are. "kind" is the page, "id" the open item or "new", "from" a session to copy, "show" a filter. */
export type Place = { kind?: string; id?: string; from?: string; show?: string };
type Question = { title: string; body: string; yes: string; no?: string; bad?: boolean; onYes: () => void };
type Work = {
  place: Place;
  go: (place: Place) => void;
  ask: (question: Question) => void;
  say: (text: string) => void;
  /** Tell the workspace whether leaving now would lose something. */
  setUnsaved: (unsaved: boolean) => void;
  isUnsaved: () => boolean;
};
const Context = createContext<Work | null>(null);
export function useWork() {
  const work = useContext(Context);
  if (!work) throw new Error('useWork needs a WorkProvider');
  return work;
}
/** True when the list and the editor fit next to each other. */
export const useSplit = () => useWindowDimensions().width >= 1180;

const PATH = '/organize';
const inAddress = (): Place => Object.fromEntries(new URLSearchParams(window.location.search));
const addressOf = (place: Place) => {
  const words = new URLSearchParams(Object.entries(place).filter(([, v]) => v) as [string, string][]).toString();
  return words ? `${PATH}?${words}` : PATH;
};

/**
 * The workspace moves between its own pages itself. The router would build the
 * whole page again on every click, and the list would jump back to the top.
 * The address still changes, so links, reloading and the Back button work.
 */
export function WorkProvider({ children }: { children: ReactNode }) {
  const params = useLocalSearchParams() as Place;
  const [place, setPlace] = useState<Place>(() => (isWeb && window.location.pathname === PATH ? inAddress() : params));
  const [question, setQuestion] = useState<Question | null>(null);
  const [toast, setToast] = useState<{ text: string } | null>(null);
  const unsaved = useRef(false);
  const current = useRef(place);

  function move(to: Place) {
    // The router keeps its own notes in history.state. They have to stay as they are.
    if (isWeb) window.history.pushState(window.history.state, '', addressOf(to));
    current.current = to;
    setPlace(to);
  }
  function go(to: Place) {
    if (!unsaved.current) return move(to);
    setQuestion({
      title: 'Leave without saving?', body: 'What you changed here has not been saved.', yes: 'Leave without saving', no: 'Keep editing', bad: true,
      onYes: () => { unsaved.current = false; move(to); },
    });
  }

  // The Back and Forward buttons, as long as they stay inside the workspace.
  const goRef = useRef(go);
  useEffect(() => { goRef.current = go; });
  useEffect(() => {
    if (!isWeb) return;
    const back = (e: PopStateEvent) => {
      if (window.location.pathname !== PATH) return;
      e.stopImmediatePropagation(); // the router has nothing to do here
      const to = inAddress();
      if (unsaved.current) {
        window.history.pushState(window.history.state, '', addressOf(current.current));
        return goRef.current(to);
      }
      current.current = to;
      setPlace(to);
    };
    window.addEventListener('popstate', back, true);
    return () => window.removeEventListener('popstate', back, true);
  }, []);

  // Closing the tab or typing another address: the browser asks with its own words.
  useEffect(() => {
    if (!isWeb) return;
    const stop = (e: BeforeUnloadEvent) => { if (unsaved.current) e.preventDefault(); };
    window.addEventListener('beforeunload', stop);
    return () => window.removeEventListener('beforeunload', stop);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const work: Work = { place, go, ask: setQuestion, say: (text) => setToast({ text }), setUnsaved: (v) => { unsaved.current = v; }, isUnsaved: () => unsaved.current };
  return (
    <Context.Provider value={work}>
      {children}
      {toast && <View style={s.toast} accessibilityLiveRegion="polite"><Icon name="check" size={16} color={C.white} /><Txt weight="semi" color={C.white}>{toast.text}</Txt></View>}
      <Dialog open={question !== null} title={question?.title ?? ''} onClose={() => setQuestion(null)}>
        {question && (
          <>
            <Txt size={15} color={W.soft}>{question.body}</Txt>
            <View style={s.answers}>
              <Btn title={question.no ?? 'Cancel'} onPress={() => setQuestion(null)} />
              <Btn title={question.yes} look={question.bad ? 'bad' : 'main'} onPress={() => { setQuestion(null); question.onYes(); }} />
            </View>
          </>
        )}
      </Dialog>
    </Context.Provider>
  );
}

const WHY: Record<string, string> = {
  BELOW_CONFIRMED: 'More people than that already have a seat.', ALREADY_CANCELLED: 'A cancelled session cannot be opened again. Use Copy to make a new one.',
  HAS_SIGNUPS: 'People have already signed up for this.', IN_USE: 'Something still uses this, so it cannot be deleted.',
  ID_TAKEN: 'Another event already has something with this id.', NOT_SIGNED_IN: 'You are signed out. Open your private link in another tab, then come back here and press Save again.',
  EVENT_CHANGED: 'Someone switched to another event, so nothing was saved. Load the page again.',
  NOT_FOUND: 'This event is not on show any more. Load the page again.', NO_ANSWER: 'There was no answer. Check your connection and try again. What you typed is still here.',
};
export const explain = (r: Extract<Saved, { ok: false }>) => WHY[r.error] ?? (r.fields?.length ? `Check: ${r.fields.join(', ')}.` : 'It was not saved. Please try again.');

/** Saves one thing and then brings the event on the screen up to date. */
export function useSaver() {
  const { reload, state } = useStore();
  const eventId = state.kind === 'ready' ? state.view.event.id : undefined;
  const { ask, say } = useWork();
  const put = (kind: Kind, id: string, data: unknown) => save('PUT', `/admin/${kind}/${id}`, data, eventId);
  return {
    put,
    reload,
    /** Asks first. "then" runs once it is gone. */
    remove(kind: Exclude<Kind, 'event'>, id: string, name: string, then: () => void, failed: (problem: string) => void) {
      ask({
        title: `Delete this ${KINDS[kind].one}?`, body: `"${name}" will be gone for good.`, yes: 'Delete', bad: true,
        onYes: async () => {
          const result = await save('DELETE', `/admin/${kind}/${id}`, undefined, eventId);
          if (!result.ok) return failed(result.error === 'IN_USE' ? (kind === 'session' ? 'People have signed up for this session, so it cannot be deleted. Set its status to cancelled instead.' : 'Some sessions still use this. Take it out of those sessions first.') : explain(result));
          then();
          await reload();
          say(`${KINDS[kind].one[0].toUpperCase()}${KINDS[kind].one.slice(1)} deleted`);
        },
      });
    },
  };
}

// What was typed in a form that closed without the question above, for example
// with the Back button to the public site. It is there again when the form reopens.
const kept = new Map<string, unknown>();

/** A form's contents. Remembers how it started, to know what is unsaved. */
export function useDraft<D>(key: string, first: () => D) {
  const { isUnsaved, setUnsaved } = useWork();
  const [start, setStart] = useState(first);
  const [restored] = useState(() => kept.get(key) as D | undefined);
  const [draft, setDraft] = useState<D>(restored ?? start);
  const changed = JSON.stringify(draft) !== JSON.stringify(start);
  const latest = useRef(draft);
  useEffect(() => { latest.current = draft; }, [draft]);
  useEffect(() => setUnsaved(changed), [changed]);
  useEffect(() => {
    kept.delete(key);
    return () => {
      if (isUnsaved()) kept.set(key, latest.current);
      setUnsaved(false);
    };
  }, []);
  return {
    draft, changed, restored: restored !== undefined && changed,
    set: (change: Partial<D>) => setDraft((now) => ({ ...now, ...change })),
    /** Starts over with this content, which counts as saved. */
    reset: (next: D) => { setUnsaved(false); setStart(next); setDraft(next); },
    /** This content is saved now. False: more was typed while it was being saved, so stay here. */
    markSaved: (sent: D) => {
      const same = JSON.stringify(latest.current) === JSON.stringify(sent);
      setStart(sent);
      setUnsaved(!same);
      return same;
    },
  };
}

const s = StyleSheet.create({
  toast: { position: 'absolute', bottom: 24, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: W.ink, borderRadius: 8, paddingHorizontal: 16, height: 42, zIndex: 100, pointerEvents: 'none', ...web({ boxShadow: '0 8px 24px rgba(0,0,0,.25)' }) },
  answers: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8, marginTop: 4 },
});
