// Starting an event, switching between events, and the page for visitors without a link.
import type { EventList } from '@academy/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { C, useWide } from '@/design';
import { loadEvents, showEvent, signIn, startEvent } from '@/lib/demo-api';
import { dayShort, parseDate } from '@/lib/format';
import { useStore } from '@/lib/store';

import { Btn, DateInput, Dialog, Icon, Input, Note, Panel, Pick, Row, Txt, W, web } from './kit';
import { explain, useWork } from './work';

export function StartEvent({ onCancel }: { onCancel?: () => void }) {
  const { state, reload } = useStore();
  const { go, say } = useWork();
  const wide = useWide();
  const current = state.kind === 'ready' ? state.view.event : null;
  const [events, setEvents] = useState<EventList>([]);
  const [form, setForm] = useState({ name: '', startsOn: '', endsOn: '', copyFrom: '' });
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<{ text: string; field?: string } | null>(null);
  useEffect(() => { let on = true; void loadEvents().then((list) => { if (on && list) setEvents(list); }); return () => { on = false; }; }, []);
  const set = (change: Partial<typeof form>) => { setForm({ ...form, ...change }); setProblem(null); };

  async function send() {
    const [startsOn, endsOn] = [parseDate(form.startsOn), parseDate(form.endsOn || form.startsOn)];
    if (!form.name.trim()) return setProblem({ text: 'Give the event a name.', field: 'name' });
    if (!startsOn || !endsOn) return setProblem({ text: 'Choose the first and the last day.', field: 'days' });
    if (endsOn < startsOn) return setProblem({ text: 'The last day must not be before the first day.', field: 'days' });
    setSaving(true);
    const before = await loadEvents();
    let result = await startEvent({ name: form.name.trim(), startsOn, endsOn, copyFrom: form.copyFrom || null });
    // No answer does not mean it failed. Look whether the event is there now, so
    // that pressing the button again cannot start a second one.
    if (!result.ok && result.error === 'NO_ANSWER' && before) {
      const made = (await loadEvents())?.find((e) => e.name === form.name.trim() && e.startsOn === startsOn && !before.some((b) => b.id === e.id));
      if (made) result = { ok: true };
    }
    if (!result.ok) { setSaving(false); return setProblem({ text: explain(result) }); }
    await reload();
    setSaving(false);
    say('Your event is ready');
    go({});
  }

  return (
    <ScrollView contentContainerStyle={[s.start, !wide && s.startLow]} keyboardShouldPersistTaps="handled">
      <View style={s.startBox}>
        <View style={s.badge}><Icon name="calendar" size={24} color={W.purple} /></View>
        <Txt size={26} weight="bold" accessibilityRole="header">Start your event</Txt>
        <Txt size={15} color={W.soft}>Two things to fill in. You can change both later, and nobody else sees the event until you open the site.</Txt>
        <View style={s.fields}>
          <Row label="Event name" problem={problem?.field === 'name' && problem.text}><Input label="Event name" autoFocus value={form.name} onChangeText={(name) => set({ name })} placeholder="Spring Conference 2027" problem={problem?.field === 'name'} style={s.name} /></Row>
          <View style={s.pair}>
            <Row label="First day" style={s.grow}><DateInput label="First day" value={form.startsOn} onChange={(startsOn) => set({ startsOn, endsOn: !form.endsOn || form.endsOn < startsOn ? startsOn : form.endsOn })} /></Row>
            <Row label="Last day" style={s.grow}><DateInput label="Last day" value={form.endsOn} min={form.startsOn} onChange={(endsOn) => set({ endsOn })} /></Row>
          </View>
          {problem?.field === 'days' && <Txt size={13} color={W.bad} accessibilityRole="alert">{problem.text}</Txt>}
          {events.length > 0 && (
            <Row label="Bring lists over from another event" note="Copies its venues, people, types, sponsors and exhibitors. Sessions are not copied.">
              <Pick label="Bring lists over from another event" value={form.copyFrom} onChange={(copyFrom) => set({ copyFrom })} options={[{ value: '', label: 'No, start empty' }, ...events.map((e) => ({ value: e.id, label: e.name }))]} />
            </Row>
          )}
          {current && <Note tone="calm" icon="swap">{`The new event takes the place of "${current.name}" on the site. Visitors see only its name and dates until you open it. You can switch back at any time.`}</Note>}
          {problem && !problem.field && <Note tone="bad">{problem.text}</Note>}
          <View style={s.pair}><Btn title="Start the event" look="main" busy={saving} onPress={send} />{onCancel && <Btn title="Cancel" onPress={onCancel} />}</View>
        </View>
      </View>
    </ScrollView>
  );
}

export function EventsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { reload } = useStore();
  const { go, ask, say } = useWork();
  const [events, setEvents] = useState<EventList | null | 'wait'>('wait');
  useEffect(() => { if (!open) return; let on = true; void loadEvents().then((list) => on && setEvents(list)); return () => { on = false; }; }, [open]);
  const current = Array.isArray(events) ? events.find((e) => e.current) : undefined;

  const swap = (event: EventList[number]) => {
    onClose();
    ask({
      title: `Switch to "${event.name}"?`, yes: 'Switch',
      body: `It also takes the place of "${current?.name ?? 'the event'}" on the site. ${event.published ? 'It is open, so everyone can see it.' : 'It is hidden, so visitors see only its name and dates.'}`,
      onYes: async () => {
        const result = await showEvent(event.id);
        if (!result.ok) return ask({ title: 'The event was not switched', body: explain(result), yes: 'Try again', onYes: () => swap(event) });
        go({});
        await reload();
        say(`You are now in "${event.name}"`);
      },
    });
  };
  return (
    <Dialog open={open} title="Your events" onClose={onClose} wide>
      {events === 'wait' ? <ActivityIndicator color={W.purple} /> : !events ? <Note tone="bad">The list could not be loaded. Close this and try again.</Note> : (
        <Panel>
          {events.map((e, i) => (
            <View key={e.id} style={[s.event, i > 0 && s.ruled]}>
              <View style={s.grow}><Txt weight="semi">{e.name}</Txt><Txt size={13} color={W.soft}>{`${dayShort(e.startsOn)}, ${e.startsOn.slice(0, 4)}. ${e.sessions} ${e.sessions === 1 ? 'session' : 'sessions'}. ${e.published ? 'Open' : 'Hidden'}.`}</Txt></View>
              {e.current ? <Txt size={13} weight="semi" color={W.good}>You are here</Txt> : <Btn title="Switch" label={`Switch to ${e.name}`} onPress={() => swap(e)} />}
            </View>
          ))}
        </Panel>
      )}
      <View style={s.pair}><Btn title="Start a new event" icon="plus" onPress={() => { onClose(); go({ kind: 'start' }); }} /></View>
    </Dialog>
  );
}

/** Takes the key out of a pasted link. A bare key works too. */
export const keyFrom = (text: string) => { const part = text.trim().split('#').at(-1) ?? ''; try { return decodeURIComponent(part); } catch { return part; } };

/** For anyone who is not signed in, and for a private link that did not work. */
export function Gate({ failed }: { failed?: 'BAD_KEY' | 'NO_ANSWER' }) {
  const router = useRouter();
  const { reload } = useStore();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(failed ?? '');
  async function open() {
    if (!text.trim() || busy) return;
    setBusy(true);
    const result = await signIn(keyFrom(text));
    if (result.ok) { await reload(); router.replace('/organize'); } else setProblem(result.error);
    setBusy(false);
  }
  return (
    <View style={s.gate}>
      <View style={s.gateBox}>
        <View style={s.badge}><Icon name="lock" size={24} color={W.purple} /></View>
        <Txt size={24} weight="bold" accessibilityRole="header">Open your private link</Txt>
        <Txt size={15} color={W.soft}>This is where teachers build the event. Open the private link you were sent and you are in, with no password. This browser remembers you after that.</Txt>
        {problem !== '' && <Note tone="bad">{problem === 'NO_ANSWER' ? 'There was no answer. Check your connection and try again.' : 'That link does not work. It may be incomplete, or a newer one was sent since. Copy the whole link, or ask for a new one.'}</Note>}
        <Row label="Or paste the link here"><Input label="Private link" value={text} onChangeText={setText} onSubmitEditing={open} autoCapitalize="none" autoCorrect={false} secureTextEntry /></Row>
        <View style={s.pair}><Btn title="Open the workspace" look="main" busy={busy} disabled={!text.trim()} onPress={open} /><Btn title="Go to the event site" look="plain" onPress={() => router.push('/')} /></View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  start: { flexGrow: 1, alignItems: 'center', paddingVertical: 64, paddingHorizontal: 24 },
  startLow: { paddingVertical: 28, paddingHorizontal: 18 },
  startBox: { width: '100%', maxWidth: 500, gap: 8 },
  badge: { width: 52, height: 52, borderRadius: 14, backgroundColor: W.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  fields: { gap: 18, marginTop: 18 },
  name: { height: 46, fontSize: 16 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  event: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  ruled: { borderTopWidth: 1, borderTopColor: W.line },
  gate: { flex: 1, backgroundColor: C.slate, alignItems: 'center', justifyContent: 'center', padding: 18 },
  gateBox: { width: '100%', maxWidth: 470, backgroundColor: C.white, borderRadius: 12, padding: 30, gap: 12, ...web({ boxShadow: '0 20px 60px rgba(0,0,0,.35)' }) },
});
