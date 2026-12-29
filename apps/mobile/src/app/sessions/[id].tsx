import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Frame, ShareSheet } from '@/components/frame';
import { Card } from '@/components/sessions';
import { A, Avatar, Button, H, T } from '@/components/ui';
import { C } from '@/design';
import { myself, taken, useEvent, useStore } from '@/lib/store';

export default function SessionPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Frame>{() => <Body id={id} />}</Frame>;
}

function Body({ id }: { id: string }) {
  const view = useEvent();
  const { toggle, busy } = useStore();
  const [share, setShare] = useState(false);
  const session = view.sessions.find((x) => x.id === id);
  if (!session) return <><H>We could not find that session</H><A href="/schedule">Back to the schedule</A></>;
  const me = myself(view);
  const on = session.me?.status === 'confirmed';
  const full = session.limited && session.confirmedCount >= session.capacity;
  const title = busy === id ? 'Saving...' : on ? 'Remove from My Schedule' : session.me ? 'Leave the waitlist' : full ? 'Join the waitlist' : 'Add to My Schedule';
  return (
    <View style={s.page}>
      <A href="/schedule">Back to the schedule</A>
      <Card session={session} />
      <View style={s.buttons}>
        {session.status !== 'cancelled' && <Button quiet={Boolean(session.me)} disabled={busy !== null} title={title} onPress={() => toggle(session)} />}
        <Button quiet title="Share" onPress={() => setShare(true)} />
      </View>
      <View style={s.part}>
        <H size={18}>{`Attendees (${taken(session)})`}</H>
        {session.me && me ? <View style={s.me}><Avatar name={me.name} size={44} /><T>{on ? 'You are going' : `You are number ${session.me.waitlistPosition} on the waitlist`}</T></View> : <T color={C.soft}>Attendees are private unless they choose to share their profile.</T>}
      </View>
      <View style={s.part}><H size={18}>Check-in</H><T color={C.soft}>You are not checked in.</T></View>
      <View style={s.part}><H size={18}>Feedback</H><T color={C.soft}>The feedback form for this session is closed.</T></View>
      <ShareSheet open={share} onClose={() => setShare(false)} title={session.title} path={`/sessions/${id}`} />
    </View>
  );
}

const s = StyleSheet.create({
  page: { gap: 14, maxWidth: 840 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  part: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 16 },
  me: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
