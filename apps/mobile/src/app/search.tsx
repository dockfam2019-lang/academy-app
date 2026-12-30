import { type Href, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Frame } from '@/components/frame';
import { Row } from '@/components/sessions';
import { Avatar, Empty, Go, H, SearchField, T } from '@/components/ui';
import { C, ui, useWide } from '@/design';
import { dayKey, dayName } from '@/lib/format';
import { daysOf, type Filters, filterSessions, fullName, NO_FILTERS, taken, useEvent, useStore } from '@/lib/store';

type Found = { name: string; plain: string; note: string; href: Href };
type Choice = { name: string; count: number; filters: Partial<Filters>; color?: string };

export default function Search() {
  return <Frame title="Search">{() => <Body />}</Frame>;
}

function Body() {
  const view = useEvent();
  const wide = useWide();
  const [text, setText] = useState('');
  const words = text.trim().toLowerCase();
  const sessions = words ? filterSessions(view, { ...NO_FILTERS, search: text }) : [];
  const has = (...parts: string[]) => parts.join(' ').toLowerCase().includes(words);
  const people: Found[] = !words ? [] : [
    ...view.people.filter((p) => has(fullName(p), p.title)).map((p) => ({ name: fullName(p), plain: p.name, note: p.title, href: `/person/${p.id}` as Href })),
    ...view.sponsors.filter((x) => has(x.name)).map((x) => ({ name: x.name, plain: x.name, note: `${x.tier} sponsor`, href: `/org/${x.id}` as Href })),
    ...view.exhibitors.filter((x) => has(x.name)).map((x) => ({ name: x.name, plain: x.name, note: 'Exhibitor', href: `/org/${x.id}` as Href })),
  ];
  return (
    <View>
      <H size={28}>Search</H>
      <SearchField big label="Search sessions and people" placeholder={wide ? 'Sessions, people and sponsors' : 'Sessions and people'} value={text} onChangeText={setText} />
      {!words ? <Browse /> : people.length + sessions.length === 0 ? (
        <Empty icon="search" title={`Nothing found for "${text.trim()}"`}><T color={C.soft} style={s.center}>Try a shorter word, or part of a name.</T></Empty>
      ) : (
        <>
          {people.length > 0 && (
            <View style={s.group}>
              <H size={20}>{`People and organizations (${people.length})`}</H>
              <View style={s.people}>
                {people.slice(0, 40).map((p) => (
                  <Go key={String(p.href)} href={p.href} look="lift" style={[s.person, { flexBasis: wide ? 320 : '100%' }]}>
                    <Avatar name={p.plain} size={44} />
                    <View style={s.grow}><T {...ui('title')} size={15} weight="semi">{p.name}</T>{p.note !== '' && <T size={13} color={C.soft}>{p.note}</T>}</View>
                  </Go>
                ))}
              </View>
            </View>
          )}
          {sessions.length > 0 && <View style={s.group}><H size={20}>{`Sessions (${sessions.length})`}</H><View style={s.list}>{sessions.map((x) => <Row when key={x.id} session={x} />)}</View></View>}
        </>
      )}
    </View>
  );
}

/** Everything you can pick from when nothing is typed yet. */
function Browse() {
  const view = useEvent();
  const all = view.sessions;
  const zone = view.event.timeZone;
  const unique = (key: 'audience' | 'subject'): Choice[] => [...new Set(all.flatMap((x) => x[key]))].sort().map((v) => ({ name: v, count: all.filter((x) => x[key].includes(v)).length, filters: { [key]: v } }));
  const popular = all.filter((x) => taken(x) > 0).sort((a, b) => taken(b) - taken(a)).slice(0, 5);
  if (all.length === 0) return <Empty icon="calendar" title="The schedule is on its way"><T color={C.soft} style={s.center}>You can browse sessions here once they are added.</T></Empty>;
  return (
    <>
      <Group title="By date" items={daysOf(view).map((d) => ({ name: dayName(d), count: all.filter((x) => dayKey(x.startsAt, zone) === d).length, filters: { date: d } }))} />
      <Group title="By type" items={view.types.map((t) => ({ name: t.name, color: t.color, count: all.filter((x) => x.typeId === t.id).length, filters: { type: t.id } }))} />
      <Group title="By theme" items={[...new Set(view.types.flatMap((t) => t.subtypes))].sort().map((name) => ({ name, count: all.filter((x) => x.subtype === name).length, filters: { subtype: name } }))} />
      <Group title="By venue" items={view.venues.map((v) => ({ name: v.name, count: all.filter((x) => x.venueId === v.id).length, filters: { venue: v.id } }))} />
      <Group title="By audience" items={unique('audience')} />
      <Group title="By subject" items={unique('subject')} />
      {popular.length > 0 && <View style={s.group}><H size={20}>Popular</H><View style={s.list}>{popular.map((x) => <Row when key={x.id} session={x} />)}</View></View>}
    </>
  );
}

function Group({ title, items }: { title: string; items: Choice[] }) {
  const router = useRouter();
  const { setFilters } = useStore();
  const shown = items.filter((x) => x.count > 0);
  if (shown.length === 0) return null;
  return (
    <View style={s.group}>
      <H size={20}>{title}</H>
      <View style={s.chips}>
        {shown.map((x) => (
          <Pressable key={x.name} accessibilityRole="button" onPress={() => { setFilters({ ...NO_FILTERS, ...x.filters }); router.push('/schedule'); }} {...ui('press')} style={s.chip}>
            {x.color && <View style={[s.dot, { backgroundColor: x.color }]} />}
            <T size={15} weight="semi" style={s.shrink}>{x.name}</T><T size={13} color={C.soft}>{x.count}</T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, lineHeight: 20 },
  center: { textAlign: 'center' },
  group: { marginTop: 30 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: '#C9C9D1', borderRadius: 6 },
  dot: { width: 14, height: 14, borderRadius: 4 },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  person: { flexGrow: 1, maxWidth: 540, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderWidth: 1, borderColor: C.line, borderRadius: 8 },
  list: { gap: 6 },
});
