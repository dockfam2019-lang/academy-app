// The form to add or change one session, made to be filled in with the keyboard.
import type { EventSession } from '@academy/shared';
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { C, useWide } from '@/design';
import { clock, dayShort, parseTime, timeText } from '@/lib/format';
import { clashes, draftOf, draftTimes, emptySession, eventDays, idForName, newId, newPerson, sameKey, type SessionDraft, sessionFrom } from '@/lib/records';
import { fullName, useEvent } from '@/lib/store';

import { Btn, Choice, DateInput, Icon, IconBtn, Input, type InputBox, isWeb, Note, Press, Row, Toggle, Txt, W } from './kit';
import { PeopleBox, TagBox, TimeBox, VenueBox } from './suggest';
import { explain, useDraft, useSaver, useSplit, useWork } from './work';

const LENGTHS = [15, 30, 45, 60, 90];

/** A new form starts empty, or as a copy that begins when the first one ends. */
function firstDraft(session: EventSession | undefined, copy: EventSession | undefined, day: string, zone: string): SessionDraft {
  if (session) return draftOf(session, zone);
  if (!copy) return emptySession(day);
  const d = draftOf(copy, zone);
  return { ...d, status: 'published', ...nextTimes(d) };
}
/** The slot right after this one, just as long. */
function nextTimes(d: SessionDraft) {
  const [from, to] = [parseTime(d.start), parseTime(d.end, parseTime(d.start))];
  return from === null || to === null || to <= from ? { start: d.start, end: d.end } : { start: d.end, end: timeText(to + (to - from)) };
}

export function SessionForm({ session, copy, onClose, onSaved }: { session?: EventSession; copy?: EventSession; onClose: () => void; onSaved: (id: string) => void }) {
  const view = useEvent();
  const split = useSplit();
  const wide = useWide();
  const { ask, say, go } = useWork();
  const { put, reload, remove } = useSaver();
  const zone = view.event.timeZone;
  const days = eventDays(view.event);
  const { draft, set, reset, markSaved, restored } = useDraft(`session:${session?.id ?? 'new'}`, () => firstDraft(session, copy, days[0], zone));

  // One id for as long as this form holds the same new session. If an answer gets
  // lost and you press Save again, it saves the same session and not a second one.
  const [id, setId] = useState(() => session?.id ?? newId(copy?.title ?? 'session'));
  const [saving, setSaving] = useState<'' | 'save' | 'another'>('');
  const [problem, setProblem] = useState<{ text: string; field?: string } | null>(null);
  const [more, setMore] = useState(() => draft.limited || draft.pinned || draft.ticket || draft.status === 'cancelled');
  const [waiting, setWaiting] = useState({ venue: false, people: false }); // names typed but not added yet
  const [round, setRound] = useState(0); // goes up when the form starts over, which empties every box
  const [subtype, setSubtype] = useState<string | null>(null);
  const titleBox = useRef<InputBox>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const length = useRef<number | null>(null); // how long the session was when you began to change its start

  const dayList = days.includes(draft.day) || !draft.day ? days : [...days, draft.day].sort();
  const type = view.types.find((t) => t.id === draft.typeId);
  const [from, to] = [parseTime(draft.start), parseTime(draft.end, parseTime(draft.start))];
  const times = draftTimes(draft, zone);
  const busy = times && times.endsAt > times.startsAt ? clashes(view, { id, ...times, venueId: draft.venueId, people: draft.people }) : { venue: [], people: [] };
  const at = (s: EventSession) => `${s.title}, ${clock(s.startsAt, zone)} to ${clock(s.endsAt, zone)}`;
  const wrong = (field: string) => problem?.field === field;
  const known = (pick: (s: EventSession) => string[]) => [...new Set(view.sessions.flatMap(pick))].slice(0, 12);

  function change(next: Partial<SessionDraft>) {
    set(next);
    if (problem?.field && problem.field in next) setProblem(null);
  }

  async function send(another: boolean) {
    if (saving) return;
    if (waiting.venue || waiting.people) return setProblem({ text: `Add or clear the ${waiting.venue ? 'venue' : 'person'} you were typing first.` });
    const made = sessionFrom(draft, zone, session);
    if ('problem' in made) {
      if (['seats', 'status'].includes(made.field ?? '')) setMore(true);
      if (made.field === 'title') titleBox.current?.focus();
      return setProblem({ text: made.problem, field: made.field });
    }
    setProblem(null);
    setSaving(another ? 'another' : 'save');
    const result = await put('session', id, made.data);
    if (!result.ok) { setSaving(''); return setProblem({ text: explain(result) }); }
    if (another) {
      reset({ ...emptySession(draft.day), typeId: draft.typeId, subtype: draft.subtype, venueId: draft.venueId, ...nextTimes(draft) });
      setId(newId('session'));
      setRound((n) => n + 1);
      setSaving('');
      say(`"${made.data.title}" added`);
      scroll.current?.scrollTo({ y: 0, animated: false });
      setTimeout(() => titleBox.current?.focus(), 30);
      await reload();
      return;
    }
    await reload();
    const clean = markSaved(draft);
    setSaving('');
    say(session ? 'Saved' : `"${made.data.title}" added`);
    if (clean) onSaved(id);
    if (result.clashes) ask({ title: 'Saved, with a clash for some people', body: `${result.clashes} ${result.clashes === 1 ? 'person who signed up now has' : 'people who signed up now have'} two sessions at the same time.`, yes: 'All right', no: 'Close', onYes: () => {} });
  }

  // Ctrl and Enter (or Command and Enter) saves from anywhere in the form.
  const sendRef = useRef(send);
  useEffect(() => { sendRef.current = send; });
  useEffect(() => {
    if (!isWeb) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void sendRef.current(!session); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [session]);

  async function addVenue(name: string) {
    const newVenue = idForName(name, view.venues);
    const result = await put('venue', newVenue, { name });
    if (!result.ok) { setProblem({ text: explain(result) }); return null; }
    await reload();
    return newVenue;
  }
  async function addPerson(name: string) {
    const newOne = idForName(name, view.people);
    const result = await put('person', newOne, newPerson(name));
    if (!result.ok) { setProblem({ text: explain(result) }); return null; }
    await reload();
    return newOne;
  }
  async function addSubtype() {
    const word = subtype?.trim();
    if (!type || !word) return setSubtype(null);
    const old = type.subtypes.find((x) => sameKey(x) === sameKey(word));
    if (!old) {
      const { id: typeId, ...rest } = type;
      const result = await put('type', typeId, { ...rest, subtypes: [...type.subtypes, word] });
      if (!result.ok) return setProblem({ text: explain(result) });
      void reload();
    }
    change({ subtype: old ?? word });
    setSubtype(null);
  }

  return (
    <View style={s.form}>
      <View style={[s.top, !wide && s.topLow]}>
        {!split && <IconBtn icon="left" label="Back to the list" onPress={onClose} />}
        <Txt size={17} weight="bold" accessibilityRole="header" numberOfLines={1} style={s.grow}>{session ? 'Edit session' : copy ? 'Copy of a session' : 'New session'}</Txt>
        {session && <Btn title="Copy" icon="copy" look="plain" hint="Make another session like this one" onPress={() => go({ kind: 'session', id: 'new', from: session.id })} />}
        {session && <IconBtn icon="trash" label="Delete this session" color={W.bad} over={{ backgroundColor: W.badWash }} onPress={() => remove('session', session.id, session.title, () => { reset(draft); onClose(); }, (text) => setProblem({ text }))} />}
        {split && <IconBtn icon="close" label="Close" onPress={onClose} />}
      </View>

      <ScrollView ref={scroll} style={s.grow} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" key={round}>
        {restored && <Note tone="calm" icon="clock">You left this form before saving. What you typed is still here.</Note>}
        {copy && !session && round === 0 && <Note tone="calm" icon="copy">{`This starts when "${copy.title}" ends. Change the day, the time or the venue.`}</Note>}
        <Row label="Title" problem={wrong('title') && problem?.text}>
          <Input ref={titleBox} label="Title" autoFocus={!session} selectTextOnFocus={Boolean(copy) && round === 0} problem={wrong('title')} value={draft.title} onChangeText={(title) => change({ title })} placeholder="What is it called?" style={s.title} />
        </Row>

        <Row label="Day" problem={wrong('day') && problem?.text}>
          {dayList.length <= 7
            ? <Choice label="Day" value={draft.day} onChange={(day) => change({ day })} options={dayList.map((d) => ({ value: d, label: dayShort(d) }))} />
            : <DateInput label="Day" value={draft.day} onChange={(day) => change({ day })} />}
        </Row>

        <Up n={9}>
          <View style={s.times}>
            <Row label="Starts" style={s.grow}><TimeBox label="Starts" value={draft.start} problem={wrong('start')} onFocus={() => { length.current = from !== null && to !== null && to > from ? to - from : null; }} onChange={(start) => {
              // Moving the start moves the end along with it.
              const now = parseTime(start);
              change({ start, ...(now !== null && length.current !== null ? { end: timeText(now + length.current) } : {}) });
            }} /></Row>
            <Row label="Ends" style={s.grow}><TimeBox label="Ends" value={draft.end} after={from} problem={wrong('end')} onChange={(end) => change({ end })} /></Row>
          </View>
        </Up>
        <View style={s.lengths}>
          {wide && <Txt size={13} color={W.soft}>Length</Txt>}
          {LENGTHS.map((n) => {
            const on = from !== null && to !== null && to - from === n;
            return <Press key={n} disabled={from === null} accessibilityLabel={`${n} minutes long`} aria-pressed={on} onPress={() => from !== null && change({ end: timeText(from + n) })} over={{ backgroundColor: W.hover }} style={[s.length, !wide && s.lengthTouch, on && s.lengthOn, from === null && s.off]}><Txt size={13} numberOfLines={1} weight={on ? 'semi' : 'text'} color={on ? W.purple : W.ink}>{`${n} min`}</Txt></Press>;
          })}
        </View>
        {(wrong('start') || wrong('end')) && <Txt size={13} color={W.bad} accessibilityRole="alert">{problem?.text}</Txt>}

        <Row label="Type">
          {view.types.length > 0
            ? <Choice label="Type" value={draft.typeId} onChange={(typeId) => change(typeId === draft.typeId ? { typeId: null, subtype: '' } : { typeId, subtype: view.types.find((t) => t.id === typeId)?.subtypes.includes(draft.subtype) ? draft.subtype : '' })} options={view.types.map((t) => ({ value: t.id, label: t.name, color: t.color }))} />
            : <Txt size={13} color={W.soft}>This event has no types yet. Add them on the Types page.</Txt>}
        </Row>
        {type && (
          <Row label="Subtype">
            <View style={s.wrap}>
              {(type.subtypes.length > 0 || draft.subtype !== '') && <Choice label="Subtype" value={draft.subtype} onChange={(v) => change({ subtype: v === draft.subtype ? '' : v })} options={[...new Set([...type.subtypes, draft.subtype])].filter(Boolean).map((x) => ({ value: x, label: x }))} />}
              {subtype === null ? <View style={s.newSub}><Btn title="New subtype" icon="plus" look="plain" onPress={() => setSubtype('')} /></View> : (
                <View style={s.sub}>
                  <Input label="New subtype" autoFocus value={subtype} onChangeText={setSubtype} onSubmitEditing={addSubtype} placeholder={`A kind of ${type.name.toLowerCase()}`} style={s.grow} />
                  <Btn title="Add" onPress={addSubtype} />
                </View>
              )}
            </View>
          </Row>
        )}

        <Up n={8}>
          <Row label="Venue" problem={wrong('venueId') && problem?.text}>
            <VenueBox venues={view.venues} value={draft.venueId} onChange={(venueId) => change({ venueId })} onCreate={addVenue} onPending={(venue) => setWaiting((w) => ({ ...w, venue }))} />
          </Row>
        </Up>
        {busy.venue.length > 0 && <Note>{`This venue is already used at that time: ${busy.venue.slice(0, 3).map(at).join('; ')}${busy.venue.length > 3 ? `; and ${busy.venue.length - 3} more` : ''}. You can still save.`}</Note>}

        <Up n={7}>
          <Row label="People">
            <PeopleBox people={view.people} value={draft.people} onChange={(people) => change({ people })} onCreate={addPerson} onPending={(people) => setWaiting((w) => ({ ...w, people }))} />
          </Row>
        </Up>
        {busy.people.length > 0 && (
          <Note>{`${busy.people.slice(0, 3).map(({ session: x, personId }) => { const p = view.people.find((q) => q.id === personId); return `${p ? fullName(p) : personId} is also in ${at(x)}`; }).join('. ')}${busy.people.length > 3 ? `. And ${busy.people.length - 3} more` : ''}. You can still save.`}</Note>
        )}

        <Row label="Description" problem={wrong('description') && problem?.text}><Input label="Description" multiline value={draft.description} onChangeText={(description) => change({ description })} placeholder="What people will do or hear" /></Row>

        <Press aria-expanded={more} accessibilityLabel="More options" onPress={() => setMore(!more)} over={{ backgroundColor: W.hover }} style={s.more}>
          <Icon name={more ? 'down' : 'right'} size={16} /><Txt weight="semi">More options</Txt><Txt size={13} color={W.soft} numberOfLines={1} style={s.grow}>Audience, subject, seats, status</Txt>
        </Press>
        {more && (
          <>
            <Row label="Audience"><TagBox label="Audience" value={draft.audience} known={known((x) => x.audience)} onChange={(audience) => change({ audience })} placeholder="Add an audience" /></Row>
            <Row label="Subject"><TagBox label="Subject" value={draft.subject} known={known((x) => x.subject)} onChange={(subject) => change({ subject })} placeholder="Add a subject" /></Row>
            <Toggle label="Limit the seats" note="When it is full, people join a waitlist." value={draft.limited} onChange={(limited) => change({ limited })} />
            {draft.limited && <Row problem={wrong('seats') && problem?.text}><Input label="Seats" inputMode="numeric" placeholder="How many seats?" value={draft.seats} problem={wrong('seats')} onChangeText={(seats) => change({ seats })} style={s.seats} /></Row>}
            <Toggle label="Needs a ticket" note="People cannot add it themselves. They are told to contact you." value={draft.ticket} onChange={(ticket) => change({ ticket })} />
            <Toggle label="Pinned" note="People cannot add it to their schedule or take it off." value={draft.pinned} onChange={(pinned) => change({ pinned })} />
            {session && <Toggle label="Cancelled" note={session.status === 'cancelled' ? 'A cancelled session cannot be opened again.' : 'It stays on the site, marked as cancelled. This cannot be undone.'} value={draft.status === 'cancelled'} onChange={(v) => change({ status: v ? 'cancelled' : 'published' })} />}
          </>
        )}
      </ScrollView>

      <View style={[s.foot, !wide && s.footLow]}>
        {problem && <Note tone="bad">{problem.text}</Note>}
        <View style={s.buttons}>
          {session
            ? <Btn title="Save changes" look="main" busy={saving !== ''} onPress={() => send(false)} grow={!wide} />
            : <><Btn title="Save and add another" look="main" busy={saving === 'another'} disabled={saving !== ''} onPress={() => send(true)} grow={!wide} /><Btn title="Save" busy={saving === 'save'} disabled={saving !== ''} onPress={() => send(false)} /></>}
          {split && isWeb && <Txt size={12} color={W.soft} style={s.tip}>{/Mac/.test(navigator.platform) ? 'or press Command and Enter' : 'or press Ctrl and Enter'}</Txt>}
        </View>
      </View>
    </View>
  );
}

/** Lifts a box above the ones after it, so its list can open over them. */
const Up = ({ n, children }: { n: number; children: ReactNode }) => <View style={{ zIndex: n, gap: 6 }}>{children}</View>;

const s = StyleSheet.create({
  form: { flex: 1, backgroundColor: C.white },
  grow: { flex: 1, minWidth: 0 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 60, paddingLeft: 22, paddingRight: 14, borderBottomWidth: 1, borderBottomColor: W.line },
  topLow: { paddingLeft: 4, paddingRight: 4 },
  body: { padding: 22, gap: 18, paddingBottom: 40 },
  title: { fontFamily: 'Inter600', fontSize: 16, height: 44 },
  times: { flexDirection: 'row', gap: 12 },
  lengths: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: -10 },
  length: { height: 28, borderRadius: 5, paddingHorizontal: 8, justifyContent: 'center' },
  lengthTouch: { height: 44, flex: 1, paddingHorizontal: 0, alignItems: 'center', borderWidth: 1, borderColor: W.line },
  lengthOn: { backgroundColor: W.tint },
  off: { opacity: 0.45 },
  wrap: { gap: 6, alignItems: 'flex-start' },
  newSub: { marginLeft: -12 },
  sub: { flexDirection: 'row', gap: 8, alignSelf: 'stretch' },
  more: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 6, borderTopWidth: 1, borderTopColor: W.line, marginHorizontal: -6, paddingHorizontal: 6 },
  seats: { width: 160 },
  foot: { borderTopWidth: 1, borderTopColor: W.line, paddingHorizontal: 22, paddingVertical: 13, gap: 10 },
  footLow: { paddingHorizontal: 14 },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tip: { marginLeft: 4 },
});
