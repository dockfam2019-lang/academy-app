import { type Href, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Frame } from '@/components/frame';
import { Profile } from '@/components/profile';
import { Empty, Go, GoButton, H, T } from '@/components/ui';
import { C, ui } from '@/design';
import { useEvent } from '@/lib/store';

export default function OrgPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Frame title="Organization">{() => <Body id={id} />}</Frame>;
}

function Body({ id }: { id: string }) {
  const { sponsors, exhibitors } = useEvent();
  const sponsor = sponsors.find((x) => x.id === id);
  const exhibitor = exhibitors.find((x) => x.id === id);
  if (sponsor) {
    return (
      <Profile name={sponsor.name} plain={sponsor.name} title={`${sponsor.tier} sponsor`} website={sponsor.website} about={sponsor.description} path={`/org/${id}`} back={{ href: '/directory/sponsors', name: 'Sponsors' }}
        more={<Others title="Other sponsors" list={sponsors.filter((x) => x.id !== id).map((x) => ({ id: x.id, name: x.name, note: x.tier }))} />} />
    );
  }
  if (exhibitor) {
    return (
      <Profile name={exhibitor.name} plain={exhibitor.name} title={exhibitor.booth ? `Booth: ${exhibitor.booth}` : 'Exhibitor'} about={exhibitor.description} path={`/org/${id}`} back={{ href: '/directory/exhibitors', name: 'Exhibitors' }}
        more={<Others title="Other exhibitors" list={exhibitors.filter((x) => x.id !== id).map((x) => ({ id: x.id, name: x.name, note: x.booth }))} />} />
    );
  }
  return <Empty icon="search" title="We could not find that page"><GoButton href="/" title="Go to the front page" /></Empty>;
}

function Others({ title, list }: { title: string; list: { id: string; name: string; note: string }[] }) {
  if (list.length === 0) return null;
  return (
    <View style={s.part}>
      <H size={20}>{title}</H>
      <View style={s.list}>{list.map((x) => <Go key={x.id} href={`/org/${x.id}` as Href} look="lift" style={s.card}><T {...ui('title')} weight="semi" size={15}>{x.name}</T>{x.note !== '' && <T size={13} color={C.soft}>{x.note}</T>}</Go>)}</View>
    </View>
  );
}
const s = StyleSheet.create({
  part: { marginTop: 40 },
  list: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 12, minHeight: 60, justifyContent: 'center' },
});
