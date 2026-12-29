import { type Href, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Frame } from '@/components/frame';
import { Pill, useLabels } from '@/components/sessions';
import { A, Field, H, T } from '@/components/ui';
import { C } from '@/design';
import { dayName } from '@/lib/format';
import { daysOf, type Filters, filterSessions, fullName, NO_FILTERS, taken, useEvent, useStore } from '@/lib/store';

export default function Search() {
  return <Frame>{() => <Body />}</Frame>;
}
function Body() {
  const view = useEvent();
  const router = useRouter();
  const { setFilters } = useStore();
  const { when } = useLabels();
  const [text, setText] = useState('');
  const words = text.trim().toLowerCase();
  const sessions = words ? filterSessions(view, { ...NO_FILTERS, search: text }) : [];
  const has = (...parts: string[]) => parts.join(' ').toLowerCase().includes(words);
  const people: [string, string, Href][] = !words ? [] : [
    ...view.people.filter((p) => has(fullName(p), p.title)).map((p): [string, string, Href] => [fullName(p), p.title, `/person/${p.id}`]),
    ...view.sponsors.filter((x) => has(x.name)).map((x): [string, string, Href] => [x.name, `${x.tier} sponsor`, `/org/${x.id}`]),
    ...view.exhibitors.filter((x) => has(x.name)).map((x): [string, string, Href] => [x.name, 'Exhibitor', `/org/${x.id}`]),
  ];
  const open = (f: Partial<Filters>) => { setFilters({ ...NO_FILTERS, ...f }); router.push('/schedule'); };
  const unique = (key: 'audience' | 'subject') => [...new Set(view.sessions.flatMap((s) => s[key]))].sort();
  const popular = view.sessions.filter((s) => taken(s) > 0).sort((a, b) => taken(b) - taken(a)).slice(0, 5);
  const Browse = ({ title, items }: { title: string; items: [string, Partial<Filters>][] }) => (
    <View style={s.group}>
      <H size={18}>{title}</H>
      <View style={s.chips}>{items.map(([name, f]) => <Pressable key={name} accessibilityRole="button" onPress={() => open(f)} style={s.chip}><T size={14} color={C.link}>{name}</T></Pressable>)}</View>
    </View>
  );
  return (
    <View>
      <H>Search</H>
      <Field label="Search sessions and people" placeholder="Sessions, people and sponsors" value={text} onChangeText={setText} />
      {words ? (
        <View style={s.group}>
          <H size={18}>{`People and organizations (${people.length})`}</H>
          {people.slice(0, 40).map(([name, note, href]) => <View key={String(href)} style={s.person}><A href={href}>{name}</A><T size={14} color={C.soft}>{note}</T></View>)}
          <View style={s.group}><H size={18}>{`Sessions (${sessions.length})`}</H><View style={s.list}>{sessions.map((x) => <Pill key={x.id} session={x} note={when(x)} />)}</View></View>
        </View>
      ) : (
        <>
          <Browse title="By date" items={daysOf(view).map((d) => [dayName(d), { date: d }])} />
          {view.types.map((t) => <Browse key={t.id} title={t.name} items={[[`All ${t.name}`, { type: t.id }], ...t.subtypes.map((x): [string, Partial<Filters>] => [x, { type: t.id, subtype: x }])]} />)}
          <Browse title="By audience" items={unique('audience').map((a) => [a, { audience: a }])} />
          <Browse title="By subject" items={unique('subject').map((a) => [a, { subject: a }])} />
          <Browse title="By venue" items={view.venues.map((v) => [v.name, { venue: v.id }])} />
          <View style={s.group}><H size={18}>Popular</H><View style={s.list}>{popular.length ? popular.map((x) => <Pill key={x.id} session={x} note={when(x)} />) : <T color={C.soft}>Nobody has added a session yet.</T>}</View></View>
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  group: { marginTop: 28 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderColor: C.line, borderRadius: 6 },
  person: { minHeight: 44, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: '#EEEEEE' },
  list: { gap: 6 },
});
