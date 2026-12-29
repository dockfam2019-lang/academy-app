import { type Href, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Frame } from '@/components/frame';
import { Avatar, Field, Go, H, T } from '@/components/ui';
import { C, useWide } from '@/design';
import { fullName, useEvent } from '@/lib/store';

const NAMES: Record<string, string> = { speakers: 'Speakers', artists: 'Artists', exhibitors: 'Exhibitors', sponsors: 'Sponsors', attendees: 'Attendees' };

export default function Directory() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  return <Frame>{() => (kind === 'sponsors' ? <Sponsors /> : <People key={kind} kind={kind} />)}</Frame>;
}

function People({ kind }: { kind: string }) {
  const view = useEvent();
  const wide = useWide();
  const [search, setSearch] = useState('');
  const all: { id: string; name: string; note: string; plain: string; href: Href }[] =
    kind === 'exhibitors' ? view.exhibitors.map((e) => ({ id: e.id, name: e.name, plain: e.name, note: e.booth, href: `/org/${e.id}` as Href }))
    : kind === 'attendees' ? view.users.filter((u) => !u.isPrivate).map((u) => ({ id: u.id, name: u.name, plain: u.name, note: u.title, href: `/attendee/${u.id}` as Href }))
    : view.people.filter((p) => p.kind === (kind === 'artists' ? 'artist' : 'speaker'))
        .map((p) => ({ id: p.id, name: fullName(p), plain: p.name, note: p.title, href: `/person/${p.id}` as Href }))
        .sort((a, b) => a.plain.split(' ').at(-1)!.localeCompare(b.plain.split(' ').at(-1)!) || a.plain.localeCompare(b.plain));
  const list = all.filter((p) => `${p.name} ${p.note}`.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <View>
      <H>{`${NAMES[kind] ?? 'People'} (${all.length})`}</H>
      {kind === 'attendees' && <T color={C.soft} style={s.gap}>These are made-up people. Real attendees stay private unless they choose to share.</T>}
      {all.length > 12 && <Field label="Find a name" placeholder="Find a name" value={search} onChangeText={setSearch} style={s.search} />}
      <View style={s.grid}>
        {list.map((p) => (
          <Go key={p.id} href={p.href} style={[s.person, { width: wide ? '25%' : '50%' }]}>
            <Avatar name={p.plain} size={wide ? 128 : 96} />
            <T weight="semi" color={C.link} style={s.center}>{p.name}</T>
            <T size={14} color={C.soft} style={s.center}>{p.note}</T>
          </Go>
        ))}
      </View>
      {list.length === 0 && <T>Nobody matches that name.</T>}
    </View>
  );
}

function Sponsors() {
  const { sponsors } = useEvent();
  const wide = useWide();
  return (['Platinum', 'Gold', 'Silver', 'Bronze'] as const).map((tier) => {
    const list = sponsors.filter((x) => x.tier === tier);
    return list.length > 0 && (
      <View key={tier} style={s.tier}>
        <View style={s.rule}><View style={s.tierTab}><T accessibilityRole="header" weight="semi" color={C.white}>{tier}</T></View></View>
        <View style={s.cards}>
          {list.map((x) => (
            <Go key={x.id} href={`/org/${x.id}`} style={[s.card, { flexBasis: wide ? (tier === 'Platinum' ? '46%' : '30%') : '100%' }, tier === 'Platinum' && s.cardBig]}>
              <T weight="bold" size={tier === 'Platinum' ? 28 : 20} style={s.center}>{x.name}</T>
              <T size={14} color={C.soft} style={s.center}>{x.description}</T>
            </Go>
          ))}
        </View>
      </View>
    );
  });
}

const s = StyleSheet.create({
  gap: { marginBottom: 16 },
  search: { maxWidth: 320, marginBottom: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  person: { alignItems: 'center', paddingHorizontal: 8, paddingBottom: 28, gap: 6 },
  center: { textAlign: 'center' },
  tier: { marginBottom: 36 },
  rule: { borderBottomWidth: 2, borderBottomColor: C.slate, flexDirection: 'row', marginBottom: 18 },
  tierTab: { backgroundColor: C.slate, borderTopLeftRadius: 6, borderTopRightRadius: 6, paddingHorizontal: 18, paddingVertical: 8 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 18 },
  card: { flexGrow: 1, backgroundColor: C.white, borderRadius: 6, padding: 20, minHeight: 130, gap: 8, alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 10px rgba(0,0,0,0.18)' },
  cardBig: { minHeight: 200 },
});
