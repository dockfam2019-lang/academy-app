// The first page of the workspace: is the site open, what to do next, and what is missing.
import { ScrollView, StyleSheet, View } from 'react-native';

import { C, useWide } from '@/design';
import { clock, dayKey, dayName, dayShort } from '@/lib/format';
import { eventDays, fromForm, toForm } from '@/lib/records';
import { useEvent } from '@/lib/store';

import { Btn, Head, Icon, Panel, Press, Txt, W } from './kit';
import { checkFor, CHECKS } from './sessions';
import { explain, useSaver, useWork } from './work';

export function Overview({ onEvents }: { onEvents: () => void }) {
  const view = useEvent();
  const wide = useWide();
  const { go, ask, say } = useWork();
  const { put, reload } = useSaver();
  const { event, sessions } = view;
  const zone = event.timeZone;
  const held = sessions.filter((x) => x.status !== 'cancelled');
  const days = [...new Set([...eventDays(event), ...held.map((x) => dayKey(x.startsAt, zone))])].sort();
  const checks = CHECKS.map((c) => ({ ...c, n: checkFor(c.key, view).length })).filter((c) => c.n > 0);
  const most = Math.max(1, ...view.types.map((t) => held.filter((x) => x.typeId === t.id).length));
  const range = event.startsOn === event.endsOn ? dayName(event.startsOn) : `${dayName(event.startsOn)} to ${dayName(event.endsOn)}`;

  async function publish(published: boolean) {
    const made = fromForm('event', toForm('event', event.id, view), view);
    const result = 'data' in made ? await put('event', event.id, { ...made.data, published }) : null;
    if (result?.ok) { await reload(); return say(published ? 'The site is open to everyone' : 'The site is hidden'); }
    ask({ title: published ? 'The site is still hidden' : 'The site is still open', body: result ? explain(result) : 'Open Event details, fill in what is missing, and save. Then try again.', yes: 'Try again', onYes: () => publish(published) });
  }
  const open = () => ask({
    title: 'Open the site to everyone?', yes: 'Open the site', no: 'Not yet',
    body: `Anyone with the address will see ${held.length === 1 ? "the session" : `all ${held.length} sessions`} with times, venues and people. That includes the names of students. You can hide the site again at any time.`,
    onYes: () => publish(true),
  });
  const hide = () => ask({ title: 'Hide the site?', body: 'Visitors will see only the name and the dates of the event. Everything you made stays here.', yes: 'Hide the site', onYes: () => publish(false) });

  const steps = [
    { done: Boolean(event.location || event.about), title: 'Say where it is and what it is about', text: event.location || 'The location and a few words for the first page.', button: 'Event details', to: { kind: 'event' } },
    { done: view.venues.length > 0, title: 'Add the rooms', text: view.venues.length ? `${view.venues.length} venues` : 'Paste a list of names, or add them later while you fill in sessions.', button: 'Add venues', to: view.venues.length ? { kind: 'venue' } : { kind: 'import', show: 'venue', from: 'names' } },
    { done: held.length > 0, title: 'Add the sessions', text: held.length ? `${held.length} ${held.length === 1 ? "session" : "sessions"} so far` : 'One at a time, or all at once from a spreadsheet.', button: held.length ? 'See sessions' : 'Add a session', to: held.length ? { kind: 'session' } : { kind: 'session', id: 'new' } },
  ];

  return (
    <View style={s.grow}>
      <Head title={event.name} note={range} />
      <ScrollView style={s.grow} contentContainerStyle={[s.page, !wide && s.pageLow]}>
        <View style={[s.status, { backgroundColor: event.published ? W.goodWash : W.wash }, !wide && s.stack]}>
          <View style={[s.statusText, wide && s.grow]}>
            <Icon name={event.published ? 'check' : 'lock'} size={20} color={event.published ? W.good : W.soft} />
            <View style={s.grow}>
              <Txt size={15} weight="bold">{event.published ? 'The site is open to everyone' : 'Only you can see this event'}</Txt>
              <Txt size={13} color={W.soft}>{event.published ? 'Every change you save shows on the site right away.' : 'Take your time. Visitors see only the name and the dates until you open the site.'}</Txt>
            </View>
          </View>
          {event.published ? <Btn title="Hide the site" onPress={hide} /> : <Btn title="Open the site to everyone" look={held.length ? 'main' : 'quiet'} onPress={open} />}
        </View>

        {!event.published && (
          <View style={s.part}>
            <Txt size={16} weight="bold" accessibilityRole="header">What to do next</Txt>
            <Panel>
              {steps.map((step, i) => (
                <View key={step.title} style={[s.step, i > 0 && s.ruled]}>
                  <View style={[s.mark, step.done && s.markDone]}>{step.done ? <Icon name="check" size={15} color={C.white} /> : <Txt size={13} weight="bold" color={W.purple}>{i + 1}</Txt>}</View>
                  <View style={s.grow}><Txt weight="semi">{step.title}</Txt><Txt size={13} color={W.soft}>{step.text}</Txt></View>
                  <Btn title={step.button} look={held.length === 0 && steps.findIndex((x) => !x.done) === i ? 'main' : 'quiet'} onPress={() => go(step.to)} />
                </View>
              ))}
              {held.length === 0 && (
                <View style={[s.step, s.ruled]}><View style={s.mark}><Icon name="upload" size={15} color={W.purple} /></View><View style={s.grow}><Txt weight="semi">Already have a spreadsheet?</Txt><Txt size={13} color={W.soft}>Bring in every session, venue and name at once.</Txt></View><Btn title="Import" label="Import a spreadsheet" onPress={() => go({ kind: 'import', show: 'session' })} /></View>
              )}
            </Panel>
          </View>
        )}

        {held.length > 0 && (
          <View style={[s.columns, !wide && s.stackWide]}>
            <View style={[s.part, wide && s.grow]}>
              <Txt size={16} weight="bold" accessibilityRole="header">Sessions by day</Txt>
              <Panel>
                {days.map((d, i) => {
                  const list = held.filter((x) => dayKey(x.startsAt, zone) === d);
                  return (
                    <View key={d} style={[s.line, i > 0 && s.ruled]}>
                      <Txt weight="semi" style={s.dayName}>{dayShort(d)}</Txt>
                      <Txt size={13} color={W.soft} style={s.grow}>{list.length ? `${clock(Math.min(...list.map((x) => x.startsAt)), zone)} to ${clock(Math.max(...list.map((x) => x.endsAt)), zone)}` : 'Nothing yet'}</Txt>
                      <Txt weight="bold" size={15}>{list.length}</Txt>
                    </View>
                  );
                })}
              </Panel>
              <Txt size={16} weight="bold" accessibilityRole="header" style={s.second}>Sessions by type</Txt>
              <Panel>
                {[...view.types.map((t) => ({ id: t.id, name: t.name, color: t.color, n: held.filter((x) => x.typeId === t.id).length })), { id: '', name: 'No type', color: W.edge, n: held.filter((x) => !x.typeId).length }].filter((t) => t.id || t.n).map((t, i) => (
                  <View key={t.id} style={[s.line, i > 0 && s.ruled]}>
                    <Txt numberOfLines={1} style={s.typeName}>{t.name}</Txt>
                    <View style={s.grow}><View style={[s.bar, { backgroundColor: t.color, width: `${(100 * t.n) / most}%` }]} /></View>
                    <Txt weight="bold" style={s.typeCount}>{t.n}</Txt>
                  </View>
                ))}
              </Panel>
            </View>
            <View style={[s.part, wide && s.grow]}>
              <Txt size={16} weight="bold" accessibilityRole="header">Worth a look</Txt>
              <Panel>
                {checks.length === 0 && <View style={s.line}><Icon name="check" color={W.good} /><Txt>Every session has a venue, a speaker and a description.</Txt></View>}
                {checks.map((c, i) => (
                  <Press key={c.key} accessibilityLabel={`${c.label}: ${c.n}`} onPress={() => go({ kind: 'session', show: c.key })} over={{ backgroundColor: W.hover }} style={[s.line, i > 0 && s.ruled]}>
                    <Txt style={s.grow}>{c.label}</Txt><Txt weight="bold">{c.n}</Txt><Icon name="right" size={16} color={W.faint} />
                  </Press>
                ))}
              </Panel>
              {checks.length > 0 && <Txt size={13} color={W.soft}>These are only reminders. A lunch needs no speaker.</Txt>}
            </View>
          </View>
        )}

        <View style={[s.other, !wide && s.stack]}>
          <View style={wide && s.grow}><Txt weight="semi">Working on another year?</Txt><Txt size={13} color={W.soft}>Start a new event, or switch to one you made before.</Txt></View>
          <View style={s.pair}><Btn title="Switch event" icon="swap" onPress={onEvents} /><Btn title="Start a new event" icon="plus" onPress={() => go({ kind: 'start' })} /></View>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  page: { paddingHorizontal: 24, paddingBottom: 60, gap: 28, maxWidth: 1120 },
  pageLow: { paddingHorizontal: 16 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 8, padding: 16 },
  statusText: { flexDirection: 'row', gap: 12 },
  stack: { flexDirection: 'column', alignItems: 'flex-start' },
  stackWide: { flexDirection: 'column' },
  part: { gap: 10 },
  second: { marginTop: 18 },
  columns: { flexDirection: 'row', gap: 28 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  ruled: { borderTopWidth: 1, borderTopColor: W.line },
  mark: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderColor: W.purple, alignItems: 'center', justifyContent: 'center' },
  markDone: { backgroundColor: W.good, borderColor: W.good },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 14 },
  dayName: { width: 96 },
  typeName: { width: 122 },
  typeCount: { width: 32, textAlign: 'right' },
  bar: { height: 12, borderRadius: 3 },
  other: { flexDirection: 'row', alignItems: 'center', gap: 16, borderTopWidth: 1, borderTopColor: W.line, paddingTop: 22 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
