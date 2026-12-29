import { StyleSheet, View } from 'react-native';

import { Frame } from '@/components/frame';
import { A, Avatar, Go, H, T } from '@/components/ui';
import { C, useWide } from '@/design';
import { useEvent } from '@/lib/store';

export default function About() {
  return <Frame side={() => <Attendees />}>{() => <Welcome />}</Frame>;
}

function Welcome() {
  const { event } = useEvent();
  const wide = useWide();
  return (
    <View>
      <T size={18} color={C.soft} style={s.tag}>{event.tagline}</T>
      {event.verse !== '' && (
        <View style={s.verse}>
          <T size={20} style={s.verseText}>{event.verse}</T>
          <T weight="semi">{event.verseRef}</T>
        </View>
      )}
      <T size={17} style={s.about}>{event.about}</T>
      <T style={s.about}>{event.location}</T>
      <Go href="/schedule" style={s.cta}><T weight="semi" color={C.white}>See the schedule</T></Go>
      {!wide && <View style={s.low}><Attendees /></View>}
    </View>
  );
}

function Attendees() {
  const { users } = useEvent();
  return (
    <View>
      <H size={18}>Recently active attendees</H>
      <View style={s.faces}>
        {users.filter((u) => !u.isPrivate).slice(0, 8).map((u) => <Go key={u.id} href={`/attendee/${u.id}`} label={u.name}><Avatar name={u.name} size={54} /></Go>)}
      </View>
      <A href="/directory/attendees">See all attendees</A>
    </View>
  );
}

const s = StyleSheet.create({
  tag: { marginBottom: 20 },
  verse: { marginBottom: 24, gap: 8, maxWidth: 680 },
  verseText: { lineHeight: 32 },
  about: { marginBottom: 16, maxWidth: 680 },
  cta: { backgroundColor: C.purple, borderRadius: 6, minHeight: 48, paddingHorizontal: 20, justifyContent: 'center', alignSelf: 'flex-start', marginTop: 8 },
  low: { marginTop: 40 },
  faces: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 10 },
});
