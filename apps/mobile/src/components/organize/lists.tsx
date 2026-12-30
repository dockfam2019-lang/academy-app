// The lists of people, venues, types, sponsors and exhibitors.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/ui';
import { C, useWide } from '@/design';
import { KINDS, type ListKind, rowsOf, sameKey } from '@/lib/records';
import { fullName, useEvent } from '@/lib/store';

import { Btn, Empty, Head, Icon, type IconName, Input, Press, Tag, Txt, W, web } from './kit';
import { ItemForm } from './item-form';
import { useSplit, useWork } from './work';

const ABOUT: Record<ListKind, { icon: IconName; empty: string; second: string; third: string }> = {
  person: { icon: 'people', empty: 'Speakers, teachers and artists. You can also add them while you fill in a session.', second: 'Title', third: 'Listed under' },
  venue: { icon: 'pin', empty: 'The rooms and places where sessions happen. You can also add them while you fill in a session.', second: '', third: '' },
  type: { icon: 'tag', empty: 'Types give sessions their color, such as Lecture or Workshop.', second: 'Subtypes', third: '' },
  sponsor: { icon: 'star', empty: 'The people and businesses who support the event.', second: 'Website', third: 'Tier' },
  exhibitor: { icon: 'shop', empty: 'Everyone with a table or a booth at the event.', second: 'Description', third: 'Booth' },
};
type Line = { id: string; name: string; second: string; third: string; color?: string; used?: number };

export function Items({ kind }: { kind: ListKind }) {
  const view = useEvent();
  const wide = useWide();
  const split = useSplit();
  const { place, go } = useWork();
  const [search, setSearch] = useState('');
  const { one, many } = KINDS[kind];
  const about = ABOUT[kind];
  const addOne = `Add ${/^[aeiou]/.test(one) ? 'an' : 'a'} ${one}`;

  const lines: Line[] = rowsOf(kind, view).map((x) => {
    switch (kind) {
      case 'person': { const p = view.people.find((q) => q.id === x.id)!; return { id: x.id, name: fullName(p), second: [p.title, p.organization].filter(Boolean).join(', '), third: p.kind === 'artist' ? 'Artists' : 'Speakers', used: view.sessions.filter((s) => s.people.some((q) => q.id === x.id)).length }; }
      case 'venue': return { id: x.id, name: x.name, second: '', third: '', used: view.sessions.filter((s) => s.venueId === x.id).length };
      case 'type': return { id: x.id, name: x.name, second: (x.subtypes as string[]).join(', '), third: '', color: x.color as string, used: view.sessions.filter((s) => s.typeId === x.id).length };
      case 'sponsor': return { id: x.id, name: x.name, second: String(x.website), third: String(x.tier) };
      case 'exhibitor': return { id: x.id, name: x.name, second: String(x.description), third: String(x.booth) };
    }
  });
  const words = sameKey(search);
  const found = lines.filter((x) => sameKey(`${x.name} ${x.second} ${x.third}`).includes(words));
  const open = place.id === 'new' || lines.some((x) => x.id === place.id);
  const close = () => go({ kind });
  const narrow = open && split;
  const counts = kind === 'person' || kind === 'venue' || kind === 'type';

  return (
    <View style={s.both}>
      <View style={s.grow} aria-hidden={open && !split}>
        <Head title={many}>
          {!narrow && <Btn title={wide ? 'Import a spreadsheet' : 'Import'} label="Import a spreadsheet" icon={wide ? 'upload' : undefined} onPress={() => go({ kind: 'import', show: kind })} />}
          <Btn title={wide ? addOne : 'Add'} label={addOne} icon="plus" look="main" onPress={() => go({ kind, id: 'new' })} />
        </Head>
        {lines.length === 0 ? (
          <Empty icon={about.icon} title={`No ${many.toLowerCase()} yet`} text={about.empty}>
            {!narrow && <Btn title={`Add the first ${one}`} icon="plus" look="main" onPress={() => go({ kind, id: 'new' })} />}
          </Empty>
        ) : (
          <>
            <View style={[s.tools, !wide && s.low]}>
              {lines.length > 8 && <View style={s.search}><View style={s.searchIcon}><Icon name="search" size={16} color={W.faint} /></View><Input label={`Search ${many.toLowerCase()}`} placeholder={`Search ${many.toLowerCase()}`} value={search} onChangeText={setSearch} style={s.searchBox} /></View>}
              <Txt size={13} color={W.soft}>{words ? `${found.length} of ${lines.length}` : `${lines.length} ${lines.length === 1 ? one : many.toLowerCase()}`}</Txt>
            </View>
            {wide && (
              <View style={[s.row, s.heads]}>
                <Txt size={12} weight="semi" color={W.soft} style={s.name}>Name</Txt>
                {!narrow && about.second !== '' && <Txt size={12} weight="semi" color={W.soft} style={s.second}>{about.second}</Txt>}
                {about.third !== '' && <Txt size={12} weight="semi" color={W.soft} style={s.third}>{about.third}</Txt>}
                {counts && <Txt size={12} weight="semi" color={W.soft} style={s.used}>Sessions</Txt>}
              </View>
            )}
            {found.length === 0 ? <Empty icon="search" title="Nothing matches" text="Try fewer or other words."><Btn title="Show all" onPress={() => setSearch('')} /></Empty> : (
              <ScrollView contentContainerStyle={s.list}>
                {found.map((x) => (
                  <Press key={x.id} accessibilityLabel={x.name} aria-current={place.id === x.id || undefined} onPress={() => go({ kind, id: x.id })} over={{ backgroundColor: place.id === x.id ? W.tint : W.hover }} style={[s.row, !wide && s.rowLow, place.id === x.id && s.on]}>
                    <View style={[s.name, s.nameBox]}>
                      {kind === 'person' && <Avatar name={view.people.find((p) => p.id === x.id)?.name ?? x.name} size={28} />}
                      {x.color ? <Tag name={x.name} color={x.color} /> : <View style={s.shrink}><Txt weight="semi" numberOfLines={1}>{x.name}</Txt>{!wide && x.second !== '' && <Txt size={13} color={W.soft} numberOfLines={1}>{x.second}</Txt>}</View>}
                    </View>
                    {wide && !narrow && about.second !== '' && <Txt size={13} color={W.soft} numberOfLines={1} style={s.second}>{x.second}</Txt>}
                    {wide && about.third !== '' && <Txt size={13} color={W.soft} numberOfLines={1} style={s.third}>{x.third}</Txt>}
                    {counts && <Txt size={13} color={x.used ? W.ink : W.faint} style={s.used}>{x.used || (wide ? 'None' : '0')}</Txt>}
                    {!wide && <Icon name="right" size={16} color={W.faint} />}
                  </Press>
                ))}
              </ScrollView>
            )}
          </>
        )}
      </View>
      {open && <View style={split ? s.side : s.over}><ItemForm key={`${kind}${place.id}`} kind={kind} id={place.id!} onClose={close} /></View>}
    </View>
  );
}

const s = StyleSheet.create({
  both: { flex: 1, flexDirection: 'row', minHeight: 0 },
  grow: { flex: 1, minWidth: 0 },
  side: { width: 460, borderLeftWidth: 1, borderLeftColor: W.line, ...web({ boxShadow: '-6px 0 18px rgba(27,34,41,.05)' }) },
  over: { ...StyleSheet.absoluteFill, zIndex: 10, backgroundColor: C.white },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 24, paddingBottom: 12 },
  low: { paddingHorizontal: 16 },
  search: { flex: 1, maxWidth: 340 },
  searchBox: { paddingLeft: 34 },
  searchIcon: { position: 'absolute', left: 11, top: 0, bottom: 0, justifyContent: 'center', zIndex: 1, pointerEvents: 'none' },
  heads: { minHeight: 34, height: 34, backgroundColor: W.wash, borderTopWidth: 1, borderTopColor: W.line },
  list: { paddingBottom: 60 },
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: W.line },
  rowLow: { minHeight: 56, paddingHorizontal: 16, paddingVertical: 8, gap: 10 },
  on: { backgroundColor: W.tint },
  name: { flex: 4, minWidth: 0 },
  nameBox: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shrink: { flexShrink: 1, minWidth: 0 },
  second: { flex: 4, minWidth: 0 },
  third: { width: 110 },
  used: { width: 70, textAlign: 'right' },
});
