import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Frame } from '@/components/frame';
import { Profile } from '@/components/profile';
import { useLabels } from '@/components/sessions';
import { Avatar, Empty, Go, GoButton, H, T } from '@/components/ui';
import { C, ui } from '@/design';
import { fullName, useEvent } from '@/lib/store';

export default function PersonPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Frame title="Speaker">{() => <Body key={id} id={id} />}</Frame>;
}

function Body({ id }: { id: string }) {
  const { people, sessions } = useEvent();
  const label = useLabels();
  const p = people.find((x) => x.id === id);
  if (!p) return <Empty icon="person" title="We could not find that person"><GoButton href="/directory/speakers" title="See all speakers" /></Empty>;
  const list = sessions.filter((x) => x.people.some((q) => q.id === id));
  // Everyone who shares a session with this person, once each.
  const others = [...new Map(list.flatMap((x) => label.people(x)).filter((q) => q.id !== id).map((q) => [q.id, q])).values()].slice(0, 8);
  const artist = p.kind === 'artist';
  return (
    <Profile name={fullName(p)} plain={p.name} title={[p.title, p.organization].filter(Boolean).join(', ')} website={p.website} about={p.bio} path={`/person/${id}`}
      back={artist ? { href: '/directory/artists', name: 'Artists' } : { href: '/directory/speakers', name: 'Speakers' }} sessions={list}
      more={others.length > 0 && (
        <View style={s.part}>
          <H size={20}>Presenting together</H>
          <View style={s.others}>
            {others.map((q) => <Go key={q.id} href={`/person/${q.id}`} look="link" style={s.other}><Avatar name={q.name} size={44} /><View style={s.words}><T {...ui('title')} size={14} weight="semi" color={C.link}>{fullName(q)}</T>{q.title !== '' && <T size={13} color={C.soft}>{q.title}</T>}</View></Go>)}
          </View>
        </View>
      )}
    />
  );
}
const s = StyleSheet.create({
  part: { marginTop: 12 },
  others: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  other: { flexDirection: 'row', alignItems: 'center', gap: 10, width: 250, minHeight: 52 },
  words: { flex: 1, minWidth: 0 },
});
