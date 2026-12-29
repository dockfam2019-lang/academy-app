import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Filters } from '@/components/filters';
import { Frame } from '@/components/frame';
import { ByVenue, Expanded, Grid, Simple } from '@/components/sessions';
import { Button, Select, Sheet, T } from '@/components/ui';
import { C, useWide } from '@/design';
import { dayKey } from '@/lib/format';
import { filterSessions, useEvent, useStore } from '@/lib/store';

const VIEWS = [{ value: 'simple', label: 'Simple' }, { value: 'expanded', label: 'Expanded' }, { value: 'grid', label: 'Grid' }, { value: 'venue', label: 'By Venue' }];

export default function Schedule() {
  return <Frame side={() => <Filters />}>{() => <Body />}</Frame>;
}

function Body() {
  const view = useEvent();
  const wide = useWide();
  const router = useRouter();
  const { filters, setFilters } = useStore();
  const { view: param } = useLocalSearchParams<{ view?: string }>();
  const [drawer, setDrawer] = useState(false);
  const mode = VIEWS.some((v) => v.value === param) ? param! : 'simple';
  const list = filterSessions(view, filters);
  const count = view.sessions.filter((x) => x.me).length;

  return (
    <View>
      <View style={s.top}>
        <View style={s.toggle}>
          {[false, true].map((mine) => (
            <Pressable key={String(mine)} accessibilityRole="button" aria-pressed={filters.mine === mine} onPress={() => setFilters({ mine })} style={[s.half, filters.mine === mine && s.halfOn]}>
              <T size={14} weight="semi">{mine ? 'My Schedule' : 'Event Schedule'}</T>
              {mine && <View style={s.badge}><T size={12} weight="bold" color={C.white}>{count}</T></View>}
            </Pressable>
          ))}
        </View>
        <View style={s.view}><Select label="View" value={mode} options={VIEWS} onChange={(v) => router.setParams({ view: v })} /></View>
        {!wide && <Button quiet title="Filters" onPress={() => setDrawer(true)} />}
      </View>
      <T size={14} color={C.soft} style={s.note}>{`${list.length} ${list.length === 1 ? 'session' : 'sessions'}. All times are ${view.event.zoneLabel}.`}</T>

      {list.length === 0 ? (
        <T size={17} style={s.none}>{filters.mine && count === 0 ? 'Your schedule is empty. Press the round button next to a session to add it.' : 'No sessions match your filters.'}</T>
      ) : mode === 'expanded' ? <Expanded sessions={list} />
        : mode === 'grid' ? <Grid sessions={list} days={[...new Set(list.map((x) => dayKey(x.startsAt, view.event.timeZone)))]} />
        : mode === 'venue' ? <ByVenue sessions={list} />
        : <Simple sessions={list} />}

      <Sheet open={drawer} title="Filters" onClose={() => setDrawer(false)}>
        <Filters />
        <Button title={`Show ${list.length} ${list.length === 1 ? 'session' : 'sessions'}`} onPress={() => setDrawer(false)} />
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  toggle: { flexDirection: 'row', borderWidth: 1, borderColor: C.edge, borderRadius: 6, overflow: 'hidden' },
  half: { minHeight: 42, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  halfOn: { backgroundColor: C.fill, borderBottomColor: C.ink },
  badge: { minWidth: 22, height: 22, borderRadius: 11, backgroundColor: C.purple, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  view: { width: 140 },
  note: { marginTop: 12, marginBottom: 16 },
  none: { paddingVertical: 24 },
});
