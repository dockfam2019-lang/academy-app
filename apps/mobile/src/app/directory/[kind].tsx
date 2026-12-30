// The lists of speakers, artists, exhibitors, attendees and sponsors.
import { type Href, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Frame } from '@/components/frame';
import { Avatar, Empty, Go, GoButton, H, SearchField, T } from '@/components/ui';
import { plural } from '@/components/words';
import { C, ui, useWide } from '@/design';
import { fullName, useEvent } from '@/lib/store';

const NAMES: Record<string, string> = { speakers: 'Speakers', artists: 'Artists', exhibitors: 'Exhibitors', sponsors: 'Sponsors', attendees: 'Attendees' };
type Entry = { id: string; name: string; note: string; plain: string; href: Href; sessions?: number };

export default function Directory() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  return <Frame title={NAMES[kind] ?? 'People'}>{() => (kind === 'sponsors' ? <Sponsors /> : <People key={kind} kind={kind} />)}</Frame>;
}

const None = ({ kind }: { kind: string }) => (
  <Empty icon="people" title={`No ${(NAMES[kind] ?? 'people').toLowerCase()} yet`}><T color={C.soft} style={s.center}>They will be listed here once they are added.</T><GoButton href="/" title="Go to the front page" /></Empty>
);

function useEntries(kind: string): Entry[] {
  const view = useEvent();
  const last = (name: string) => name.split(' ').at(-1)!;
  const count = (id: string) => view.sessions.filter((x) => x.people.some((p) => p.id === id)).length;
  if (kind === 'exhibitors') return view.exhibitors.map((e) => ({ id: e.id, name: e.name, plain: e.name, note: e.description || e.booth, href: `/org/${e.id}` }));
  if (kind === 'attendees') return view.users.filter((u) => !u.isPrivate).map((u) => ({ id: u.id, name: u.name, plain: u.name, note: u.title, href: `/attendee/${u.id}` }));
  return view.people.filter((p) => p.kind === (kind === 'artists' ? 'artist' : 'speaker'))
    .map((p) => ({ id: p.id, name: fullName(p), plain: p.name, note: p.title, href: `/person/${p.id}` as Href, sessions: count(p.id) }))
    .sort((a, b) => last(a.plain).localeCompare(last(b.plain)) || a.plain.localeCompare(b.plain));
}

function People({ kind }: { kind: string }) {
  const wide = useWide();
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const all = useEntries(kind);
  if (all.length === 0) return <None kind={kind} />;
  // Titles that several people share, such as Faculty, make useful groups.
  const titles = [...new Set(all.map((p) => p.note))].map((note) => ({ note, count: all.filter((p) => p.note === note).length }))
    .filter((t) => t.note !== '' && t.count > 2).sort((a, b) => b.count - a.count).slice(0, 8);
  const words = search.trim().toLowerCase();
  const list = all.filter((p) => (!group || p.note === group) && `${p.name} ${p.note}`.toLowerCase().includes(words));
  const many = all.length > 12;
  return (
    <View>
      <View style={[s.top, wide && s.topWide]}>
        <View style={wide && s.grow}><H size={28}>{`${NAMES[kind] ?? 'People'} (${all.length})`}</H></View>
        {many && <View style={wide && s.search}><SearchField label="Find a name" placeholder="Find a name" value={search} onChangeText={setSearch} /></View>}
      </View>
      {kind === 'attendees' && <T color={C.soft} style={s.gap}>These are made-up people. Real attendees stay private unless they choose to share.</T>}
      {many && titles.length > 1 && (
        <View style={s.groups} {...ui('noprint')}>
          {[{ note: '', count: all.length }, ...titles].map((t) => (
            <Pressable key={t.note} accessibilityRole="button" aria-pressed={group === t.note} onPress={() => setGroup(t.note)} {...ui('press')} style={[s.group, group === t.note && s.groupOn]}>
              <T size={14} weight="semi" color={group === t.note ? C.white : C.nav}>{t.note || 'Everyone'}</T><T size={13} color={group === t.note ? C.pale : C.soft}>{t.count}</T>
            </Pressable>
          ))}
        </View>
      )}
      <View style={s.grid}>
        {list.map((p) => (
          <View key={p.id} style={[s.cell, { width: wide ? (kind === 'exhibitors' ? '50%' : '25%') : kind === 'exhibitors' ? '100%' : '50%' }]}>
            <Go href={p.href} look="lift" style={s.person}>
              <Avatar name={p.plain} size={wide ? 104 : 80} />
              <T {...ui('title')} size={wide ? 16 : 15} weight="semi" style={s.name}>{p.name}</T>
              {p.note !== '' && <T size={14} color={C.soft} style={s.center}>{p.note}</T>}
              {Boolean(p.sessions) && <T size={13} color={C.soft} style={s.center}>{plural(p.sessions!, 'session')}</T>}
            </Go>
          </View>
        ))}
      </View>
      {list.length === 0 && <Empty icon="search" title="Nobody matches that name" />}
    </View>
  );
}

function Sponsors() {
  const { sponsors } = useEvent();
  const wide = useWide();
  if (sponsors.length === 0) return <None kind="sponsors" />;
  return (
    <View>
      <H size={28}>Sponsors</H>
      <T size={17} color={C.soft} style={s.lead}>The people and businesses who make this event possible.</T>
      {(['Platinum', 'Gold', 'Silver', 'Bronze'] as const).map((tier) => {
        const list = sponsors.filter((x) => x.tier === tier);
        const big = tier === 'Platinum';
        return list.length > 0 && (
          <View key={tier} style={s.tier}>
            <View style={s.rule}><View style={s.tierTab}><T accessibilityRole="header" aria-level={2} weight="semi" color={C.white}>{tier}</T></View></View>
            <View style={s.cards}>
              {list.map((x) => (
                <View key={x.id} style={[s.cardCell, { width: wide ? (big ? '50%' : '33.33%') : '100%' }]}>
                  <Go href={`/org/${x.id}`} look="lift" style={[s.card, big && s.cardBig]}>
                    <T {...ui('title balance')} weight="bold" size={big ? 30 : 20} style={s.center}>{x.name}</T>
                    {x.description !== '' && <T size={big ? 15 : 14} color={C.soft} style={s.center}>{x.description}</T>}
                  </Go>
                </View>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  gap: { marginBottom: 16 },
  lead: { marginTop: -6, marginBottom: 24 },
  top: { marginBottom: 8 },
  topWide: { flexDirection: 'row', alignItems: 'center' },
  search: { width: 300 },
  groups: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8, marginBottom: 18 },
  group: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 6, borderWidth: 1, borderColor: '#C9C9D1' },
  groupOn: { backgroundColor: C.slate, borderColor: C.slate },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  cell: { padding: 6 },
  person: { flexGrow: 1, alignItems: 'center', gap: 2, paddingHorizontal: 10, paddingTop: 20, paddingBottom: 18, borderWidth: 1, borderColor: C.line, borderRadius: 8 },
  name: { textAlign: 'center', marginTop: 10, lineHeight: 22 },
  tier: { marginBottom: 32 },
  rule: { borderBottomWidth: 2, borderBottomColor: C.slate, flexDirection: 'row', marginBottom: 10 },
  tierTab: { backgroundColor: C.slate, borderTopLeftRadius: 6, borderTopRightRadius: 6, paddingHorizontal: 18, paddingVertical: 7 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8 },
  cardCell: { padding: 8 },
  card: { flexGrow: 1, backgroundColor: C.white, borderWidth: 1, borderColor: 'transparent', borderRadius: 6, padding: 20, minHeight: 124, gap: 8, alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 8px rgba(20,20,30,0.18)' },
  cardBig: { minHeight: 200, padding: 28 },
});
