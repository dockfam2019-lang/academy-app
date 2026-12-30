// The list of sessions with its filters, and the editor beside it.
import type { EventSession, EventView } from '@academy/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { C, useWide } from '@/design';
import { clock, dayKey, dayName, dayShort } from '@/lib/format';
import { clashes, eventDays, sameKey } from '@/lib/records';
import { fullName, groupBy, useEvent } from '@/lib/store';

import { Btn, Empty, Head, Icon, IconBtn, Input, isWeb, Pick, Press, Tag, Txt, W, web } from './kit';
import { SessionForm } from './session-form';
import { useSplit, useWork } from './work';

/** What can be missing from a session. The overview counts these and the list can show just one of them. */
export const CHECKS: { key: string; label: string; test: (s: EventSession, view: EventView) => boolean }[] = [
  { key: 'venue', label: 'No venue', test: (s) => !s.venueId },
  { key: 'people', label: 'No speaker', test: (s) => s.people.length === 0 },
  { key: 'description', label: 'No description', test: (s) => !s.description },
  { key: 'type', label: 'No type', test: (s) => !s.typeId },
  { key: 'double', label: 'Venue used twice at once', test: (s, view) => clashes(view, s).venue.length > 0 },
  { key: 'busy', label: 'Person in two places', test: (s, view) => clashes(view, s).people.length > 0 },
  { key: 'day', label: 'Not on an event day', test: (s, view) => !eventDays(view.event).includes(dayKey(s.startsAt, view.event.timeZone)) },
];
export const checkFor = (key: string, view: EventView) => {
  const check = CHECKS.find((c) => c.key === key);
  return check ? view.sessions.filter((s) => s.status !== 'cancelled' && check.test(s, view)) : view.sessions;
};

export function Sessions() {
  const view = useEvent();
  const split = useSplit();
  const { place, go } = useWork();
  const editing = place.id === 'new' ? undefined : view.sessions.find((s) => s.id === place.id);
  const copy = view.sessions.find((s) => s.id === place.from);
  const open = place.id === 'new' || editing !== undefined;
  const close = () => go({ kind: 'session', show: place.show });

  return (
    <View style={s.both}>
      {/* The list stays where it is under the editor, so you never lose your place in it. */}
      <View style={s.grow} aria-hidden={open && !split}><SessionList narrow={open && split} /></View>
      {open && (
        <View style={split ? s.side : s.over}>
          <SessionForm key={`${place.id}${place.from ?? ''}`} session={editing} copy={copy} onClose={close} onSaved={(id) => (split ? go({ kind: 'session', id, show: place.show }) : close())} />
        </View>
      )}
    </View>
  );
}

function SessionList({ narrow }: { narrow: boolean }) {
  const view = useEvent();
  const wide = useWide();
  const { place, go } = useWork();
  const [search, setSearch] = useState('');
  const [day, setDay] = useState('');
  const [type, setType] = useState('');
  const [venue, setVenue] = useState('');
  const [show, setShow] = useState(place.show ?? '');
  const [filters, setFilters] = useState(false); // on a phone they are folded away
  const zone = view.event.timeZone;
  const half = (useWindowDimensions().width - 40) / 2; // on a phone, two filters next to each other

  const names = useMemo(() => ({
    venue: new Map(view.venues.map((v) => [v.id, v.name])),
    type: new Map(view.types.map((t) => [t.id, t])),
    person: new Map(view.people.map((p) => [p.id, fullName(p)])),
  }), [view]);
  const days = [...new Set([...eventDays(view.event), ...view.sessions.map((x) => dayKey(x.startsAt, zone))])].sort();
  const words = sameKey(search);
  const found = checkFor(show, view).filter((x) =>
    (!day || dayKey(x.startsAt, zone) === day) && (!type || x.typeId === type) && (!venue || (venue === 'none' ? !x.venueId : x.venueId === venue)) &&
    (!words || sameKey([x.title, x.subtype, names.venue.get(x.venueId ?? ''), ...x.people.map((p) => names.person.get(p.id))].join(' ')).includes(words)));
  const active = [day, type, venue, show].filter(Boolean).length;
  const clear = () => { setSearch(''); setDay(''); setType(''); setVenue(''); setShow(''); };

  // Bring the open session into sight, for example one that was just added.
  const total = view.sessions.length;
  useEffect(() => {
    if (isWeb && place.id && place.id !== 'new') document.getElementById(`row-${place.id}`)?.scrollIntoView({ block: 'nearest' });
  }, [place.id, total]);

  const groups = groupBy(found, (x) => dayKey(x.startsAt, zone));
  const picks = (
    <>
      <Pick label="Day" active={day !== ''} width={wide ? 132 : half} value={day} onChange={setDay} options={[{ value: '', label: 'All days' }, ...days.map((d) => ({ value: d, label: dayShort(d) }))]} />
      <Pick label="Type" active={type !== ''} width={wide ? 132 : half} value={type} onChange={setType} options={[{ value: '', label: 'All types' }, ...view.types.map((t) => ({ value: t.id, label: t.name }))]} />
      <Pick label="Venue" active={venue !== ''} width={wide ? 140 : half} value={venue} onChange={setVenue} options={[{ value: '', label: 'All venues' }, ...view.venues.map((v) => ({ value: v.id, label: v.name }))]} />
      <Pick label="What to check" active={show !== ''} width={wide ? 150 : half} value={show} onChange={setShow} options={[{ value: '', label: 'Anything to fix' }, ...CHECKS.map((c) => ({ value: c.key, label: c.label }))]} />
    </>
  );

  return (
    <View style={s.grow}>
      <Head title="Sessions">
        {!narrow && <Btn title={wide ? 'Import a spreadsheet' : 'Import'} label="Import a spreadsheet" icon={wide ? 'upload' : undefined} onPress={() => go({ kind: 'import', show: 'session' })} />}
        <Btn title={wide ? 'Add a session' : 'Add'} label="Add a session" icon="plus" look="main" onPress={() => go({ kind: 'session', id: 'new' })} />
      </Head>
      {total === 0 ? (
        <Empty icon="calendar" title="No sessions yet" text="Add them one at a time, or fill in a spreadsheet and bring them all in at once.">
          {!narrow && <Btn title="Add the first session" icon="plus" look="main" onPress={() => go({ kind: 'session', id: 'new' })} />}
          {!narrow && <Btn title="Import a spreadsheet" icon="upload" onPress={() => go({ kind: 'import', show: 'session' })} />}
        </Empty>
      ) : (
        <>
          <View style={[s.tools, !wide && s.toolsLow]}>
            <View style={[s.search, wide && !narrow && s.searchWide]}>
              <View style={s.searchIcon}><Icon name="search" size={16} color={W.faint} /></View>
              <Input label="Search sessions" placeholder={wide ? 'Search title, venue or person' : 'Search'} value={search} onChangeText={setSearch} style={[s.searchBox, wide && s.searchLow]} />
              {!wide && <Btn title={active ? `Filters (${active})` : 'Filters'} look={active ? 'plain' : 'quiet'} onPress={() => setFilters(!filters)} />}
            </View>
            {(wide || filters) && <View style={wide ? s.picks : s.picksLow}>{picks}</View>}
          </View>
          <View style={[s.count, !wide && s.countLow]}>
            <Txt size={13} color={W.soft}>{found.length === total ? `${total} ${total === 1 ? 'session' : 'sessions'}` : `${found.length} of ${total} sessions`}</Txt>
            {(active > 0 || search !== '') && <Press onPress={clear} style={s.clear}><Txt size={13} weight="semi" color={W.purple}>Show all</Txt></Press>}
          </View>
          {found.length === 0 ? <Empty icon="search" title="Nothing matches" text="Try fewer words, or show all sessions again."><Btn title="Show all" onPress={clear} /></Empty> : (
            <>
            {wide && (
              <View style={[s.row, s.heads]}>
                <Txt size={12} weight="semi" color={W.soft} style={s.time}>Time</Txt><Txt size={12} weight="semi" color={W.soft} style={s.main}>Title</Txt>
                {!narrow && <Txt size={12} weight="semi" color={W.soft} style={s.type}>Type</Txt>}
                <Txt size={12} weight="semi" color={W.soft} style={narrow ? s.venueNarrow : s.venue}>Venue</Txt>
                {!narrow && <><Txt size={12} weight="semi" color={W.soft} style={s.people}>People</Txt><View style={s.copyRoom} /></>}
              </View>
            )}
            <ScrollView stickyHeaderIndices={groups.map((_, i) => i * 2)} contentContainerStyle={s.list}>
              {groups.flatMap(([key, list]) => [
                <View key={key} style={[s.day, !wide && s.dayLow]}>
                  <Txt size={13} weight="bold">{dayName(key)}</Txt><Txt size={13} color={W.soft}>{list.length}</Txt>
                </View>,
                <View key={`${key}-rows`}>
                  {list.map((x, i) => <SessionRow key={x.id} session={x} zone={zone} names={names} narrow={narrow} on={place.id === x.id} sameTime={i > 0 && list[i - 1].startsAt === x.startsAt && list[i - 1].endsAt === x.endsAt} onPress={() => go({ kind: 'session', id: x.id, show: place.show })} onCopy={() => go({ kind: 'session', id: 'new', from: x.id, show: place.show })} />)}
                </View>,
              ])}
            </ScrollView>
            </>
          )}
        </>
      )}
    </View>
  );
}

type Names = { venue: Map<string, string>; type: Map<string, EventView['types'][number]>; person: Map<string, string> };
function SessionRow({ session: x, zone, names, narrow, on, sameTime, onPress, onCopy }: { session: EventSession; zone: string; names: Names; narrow: boolean; on: boolean; sameTime: boolean; onPress: () => void; onCopy: () => void }) {
  const wide = useWide();
  const roomy = useWindowDimensions().width >= 1640;
  const type = names.type.get(x.typeId ?? '');
  const people = x.people.map((p) => names.person.get(p.id) ?? p.id);
  const venue = names.venue.get(x.venueId ?? '');
  const time = wide ? <><Txt size={13} weight="semi" color={sameTime ? W.faint : W.ink} style={[s.digits, s.from]}>{clock(x.startsAt, zone)}</Txt><Txt size={13} color={sameTime ? W.faint : W.soft} style={s.digits}>{`to ${clock(x.endsAt, zone)}`}</Txt></> : <><Txt size={13} weight="semi" color={sameTime ? W.faint : W.ink} style={s.digits}>{clock(x.startsAt, zone)}</Txt><Txt size={13} color={sameTime ? W.faint : W.soft} style={s.digits}>{`to ${clock(x.endsAt, zone)}`}</Txt></>;
  const cancelled = x.status === 'cancelled' && <Txt size={12} weight="semi" color={W.bad}>Cancelled</Txt>;
  const label = `${x.title}, ${clock(x.startsAt, zone)}`;

  if (!wide) {
    return (
      <Press nativeID={`row-${x.id}`} accessibilityLabel={label} onPress={onPress} over={{ backgroundColor: W.hover }} style={[s.card, on && s.rowOn]}>
        <View style={[s.bar, { backgroundColor: type?.color ?? W.line }]} />
        <View style={s.cardTime}>{time}</View>
        <View style={s.cardText}>
          <Txt size={15} weight="semi" numberOfLines={2}>{x.title}</Txt>
          <Txt size={13} color={W.soft} numberOfLines={1}>{[venue ?? 'No venue', ...people].join(', ')}</Txt>
          {cancelled}
        </View>
      </Press>
    );
  }
  return (
    <View style={s.rowBox}>
      <Press nativeID={`row-${x.id}`} accessibilityLabel={label} aria-current={on || undefined} onPress={onPress} over={{ backgroundColor: on ? W.tint : W.hover }} style={[s.row, on && s.rowOn]}>
        <View style={[s.bar, { backgroundColor: type?.color ?? W.line }]} />
        <View style={s.time}>{time}</View>
        <View style={s.main}>
          <Txt weight="semi" numberOfLines={1} style={s.shrink}>{x.title}</Txt>
          {cancelled}
          {roomy && x.subtype !== '' && <Txt size={13} color={W.faint} numberOfLines={1} style={s.sub}>{x.subtype}</Txt>}
        </View>
        {!narrow && <View style={s.type}>{type ? <Tag small name={type.name} color={type.color} /> : <Txt size={13} color={W.faint}>No type</Txt>}</View>}
        <Txt size={13} numberOfLines={1} color={venue ? W.ink : W.faint} style={narrow ? s.venueNarrow : s.venue}>{venue ?? 'No venue'}</Txt>
        {!narrow && <Txt size={13} numberOfLines={1} color={people.length ? W.ink : W.faint} style={s.people}>{people.length ? people.slice(0, 2).join(', ') + (people.length > 2 ? ` and ${people.length - 2} more` : '') : 'No speaker'}</Txt>}
        {!narrow && <View style={s.copyRoom} />}
      </Press>
      {/* Next to the row and not in it: a button inside a button cannot be reached with the keyboard. */}
      {!narrow && <View style={s.copy}><IconBtn icon="copy" label={`Copy ${x.title}`} color={W.faint} over={{ backgroundColor: W.line }} onPress={onCopy} /></View>}
    </View>
  );
}

const s = StyleSheet.create({
  both: { flex: 1, flexDirection: 'row', minHeight: 0 },
  grow: { flex: 1, minWidth: 0 },
  side: { width: 480, borderLeftWidth: 1, borderLeftColor: W.line, ...web({ boxShadow: '-6px 0 18px rgba(27,34,41,.05)' }) },
  over: { ...StyleSheet.absoluteFill, zIndex: 10, backgroundColor: C.white },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 24 },
  toolsLow: { paddingHorizontal: 16, flexDirection: 'column', flexWrap: 'nowrap' },
  search: { flexDirection: 'row', gap: 8, flexGrow: 1, minWidth: 220, maxWidth: '100%' },
  searchWide: { maxWidth: 340 },
  searchBox: { flex: 1, paddingLeft: 34, minWidth: 0 },
  searchLow: { height: 36 },
  searchIcon: { position: 'absolute', left: 11, top: 0, bottom: 0, justifyContent: 'center', zIndex: 1, pointerEvents: 'none' },
  picks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  picksLow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 24, height: 38 },
  countLow: { paddingHorizontal: 16 },
  clear: { height: 32, justifyContent: 'center' },
  list: { paddingBottom: 60 },
  day: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 34, paddingHorizontal: 24, backgroundColor: W.wash, borderTopWidth: 1, borderBottomWidth: 1, borderColor: W.line },
  dayLow: { paddingHorizontal: 16 },
  rowBox: { justifyContent: 'center' },
  row: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 16, paddingLeft: 24, paddingRight: 20, borderBottomWidth: 1, borderBottomColor: W.line },
  heads: { height: 30, borderBottomWidth: 0 },
  rowOn: { backgroundColor: W.tint },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 },
  time: { width: 148, flexDirection: 'row' },
  from: { width: 64 },
  digits: web({ fontVariantNumeric: 'tabular-nums' }) as object,
  main: { flex: 5, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 9 },
  shrink: { flexShrink: 1 },
  sub: { flexShrink: 3 },
  type: { width: 126 },
  venue: { flex: 2, minWidth: 0 },
  venueNarrow: { width: 150 },
  people: { flex: 3, minWidth: 0 },
  copyRoom: { width: 24 },
  copy: { position: 'absolute', right: 12 },
  card: { flexDirection: 'row', gap: 12, minHeight: 64, paddingVertical: 11, paddingLeft: 18, paddingRight: 16, borderBottomWidth: 1, borderBottomColor: W.line },
  cardTime: { width: 72 },
  cardText: { flex: 1, minWidth: 0, gap: 2 },
});
