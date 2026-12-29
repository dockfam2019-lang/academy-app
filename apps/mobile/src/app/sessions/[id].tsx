import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Go, Page, T, WaitForSchedule, Wrap } from '@/components/ui';
import { clock, detailsOf, EVENT, ROOMS, TRACKS } from '@/content/demo-event';
import { C, useWide } from '@/design';
import { cancelled, clashFor, forEveryone, seatsLeft, useSchedule } from '@/lib/schedule';

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // The key makes the page start fresh when the address changes to another session.
  return <Session key={id} id={id} />;
}

function Session({ id }: { id: string }) {
  const wide = useWide();
  const { state, act } = useSchedule();
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (state.kind !== 'ready') return <Page><WaitForSchedule /></Page>;
  const view = state.sessions.find((v) => v.session.id === id);
  if (!view) {
    return (
      <Page>
        <Wrap style={s.missing}>
          <T weight="heavy" size={34}>We could not find that class</T>
          <Go href="/schedule"><T weight="bold" color={C.blue}>Back to the schedule</T></Go>
        </Wrap>
      </Page>
    );
  }

  const { session, me } = view;
  const info = detailsOf(id);
  const track = info.track && TRACKS[info.track];
  const left = seatsLeft(view);
  const clash = clashFor(view, state.sessions);

  async function run(action: 'signup' | 'cancel') {
    if (!view) return;
    setSending(true);
    setProblem(null);
    setProblem(await act(action, view));
    setSending(false);
  }

  const seat = (() => {
    if (cancelled(view)) return { title: 'This class was cancelled', note: 'Pick another one for this hour.' };
    if (forEveryone(view)) return { title: 'Everyone is invited', note: 'No sign-up needed. Just come.' };
    if (me?.status === 'confirmed') return { title: 'You have a seat', note: `See you at ${clock(session.startsAt)}.` };
    if (me) return { title: `You are number ${me.waitlistPosition} in line`, note: 'If a seat opens up, it goes to the next person in line.' };
    if (left === 0) return { title: 'This class is full', note: session.waitlistCount === 0 ? 'You would be first in line.' : `${session.waitlistCount} waiting ahead of you.` };
    return { title: left === 1 ? '1 seat left' : `${left} seats left`, note: `${session.confirmedCount} of ${session.capacity} seats taken` };
  })();
  const canWrite = state.writesOpen && !cancelled(view) && !forEveryone(view);

  const panel = (
    <View style={[s.panel, wide && s.panelWide]}>
      <View accessibilityLiveRegion="polite" style={s.seat}>
        <T weight="heavy" size={28}>{seat.title}</T>
        <T>{seat.note}</T>
      </View>
      {!forEveryone(view) && !cancelled(view) && (
        <View style={s.bar}><View style={[s.fill, { width: `${Math.min(100, (session.confirmedCount / session.capacity) * 100)}%` }]} /></View>
      )}
      {canWrite && !me && clash && left > 0 && (
        <T size={15}>{`You already have a seat in "${clash.session.title}" at this time. Give that one up first to switch.`}</T>
      )}
      {canWrite && !me && !(clash && left > 0) && (
        <Button disabled={sending} title={sending ? 'Signing up...' : left === 0 ? 'Join the waitlist' : 'Sign up'} onPress={() => run('signup')} />
      )}
      {canWrite && me && (
        <Button quiet disabled={sending} title={sending ? 'Cancelling...' : me.status === 'confirmed' ? 'Give up my seat' : 'Leave the waitlist'} onPress={() => run('cancel')} />
      )}
      {!state.writesOpen && !forEveryone(view) && !cancelled(view) && <T size={15} color={C.soft}>Sign-ups are switched off on this public demo</T>}
      {problem && <T accessibilityRole="alert" weight="bold">{problem}</T>}
    </View>
  );

  return (
    <Page>
      <View style={[s.head, { backgroundColor: track ? track.strong : C.sun }]}>
        <Wrap style={s.headIn}>
          <Go href="/schedule" style={s.back}><T weight="bold" style={s.under}>Back to the schedule</T></Go>
          <T accessibilityRole="header" weight="heavy" size={wide ? 62 : 40} style={s.title}>{session.title}</T>
          <T weight="medium" size={18}>{`${clock(session.startsAt)} to ${clock(session.endsAt)}, ${ROOMS[session.roomId ?? ''] ?? 'room to be announced'}`}</T>
        </Wrap>
      </View>
      <Wrap style={wide ? s.bodyWide : s.body}>
        {!wide && panel}
        <View style={[s.main, wide && s.flex]}>
          <T size={19} style={s.about}>{info.about}</T>
          <View style={s.fact}>
            <T size={15} color={C.soft}>{track ? 'Taught by' : 'Hosted by'}</T>
            <T weight="bold" size={20}>{info.speaker}</T>
            {info.role !== '' && <T>{info.role}</T>}
          </View>
          {info.bring && (
            <View style={s.fact}><T size={15} color={C.soft}>Bring</T><T weight="bold" size={20}>{info.bring}</T></View>
          )}
          <View style={s.fact}>
            <T size={15} color={C.soft}>When</T>
            <T weight="bold" size={20}>{EVENT.day}</T>
          </View>
        </View>
        {wide && panel}
      </Wrap>
    </Page>
  );
}

const s = StyleSheet.create({
  missing: { paddingVertical: 56, gap: 16 },
  head: { paddingTop: 8, paddingBottom: 32 },
  headIn: { gap: 12 },
  back: { height: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  under: { textDecorationLine: 'underline' },
  title: { maxWidth: 820 },
  body: { gap: 28, paddingTop: 20 },
  bodyWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 56, paddingTop: 40 },
  flex: { flex: 1 },
  main: { gap: 24 },
  about: { lineHeight: 30, maxWidth: 620 },
  fact: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 14, gap: 2 },
  panel: { borderWidth: 2, borderColor: C.ink, borderRadius: 18, padding: 20, gap: 16, backgroundColor: C.white },
  panelWide: { width: 360 },
  seat: { gap: 4 },
  bar: { height: 10, borderRadius: 5, backgroundColor: C.line, overflow: 'hidden' },
  fill: { height: 10, backgroundColor: C.blue },
});
