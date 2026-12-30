import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Chips, Filters, useActive } from '@/components/filters';
import { Frame } from '@/components/frame';
import { ByVenue, Expanded, Grid, Simple } from '@/components/sessions';
import { Button, Empty, Select, Sheet, T, Tabs } from '@/components/ui';
import { plural } from '@/components/words';
import { C, ui, useWide } from '@/design';
import { filterSessions, NO_FILTERS, useEvent, useStore } from '@/lib/store';

const VIEWS = [{ value: 'simple', label: 'Simple' }, { value: 'expanded', label: 'Expanded' }, { value: 'grid', label: 'Grid' }, { value: 'venue', label: 'By Venue' }];

export default function Schedule() {
  const { view: param } = useLocalSearchParams<{ view?: string }>();
  const mode = VIEWS.some((v) => v.value === param) ? param! : 'simple';
  const { state } = useStore();
  const empty = state.kind === 'ready' && state.view.sessions.length === 0;
  // The grid needs the whole width, so its filters open in a window instead.
  return <Frame title="Schedule" side={mode === 'grid' || empty ? undefined : () => <Filters />}>{() => <Body mode={mode} />}</Frame>;
}

function Body({ mode }: { mode: string }) {
  const view = useEvent();
  const wide = useWide();
  const router = useRouter();
  const { filters, setFilters } = useStore();
  const active = useActive().length;
  const [drawer, setDrawer] = useState(false);
  const list = filterSessions(view, filters);
  const count = view.sessions.filter((x) => x.me).length;
  const total = plural(list.length, 'session');

  if (view.sessions.length === 0) {
    return <Empty icon="calendar" title="The schedule is on its way"><T color={C.soft} style={s.center}>Sessions will appear here as they are added.</T></Empty>;
  }
  return (
    <View>
      <View style={s.top} {...ui('noprint')}>
        <View style={!wide && s.whole}>
          <Tabs value={filters.mine ? 'mine' : 'all'} onChange={(v) => setFilters({ mine: v === 'mine' })} options={[{ value: 'all', label: 'Event Schedule' }, { value: 'mine', label: 'My Schedule', count }]} />
        </View>
        <View style={wide ? s.view : s.grow}><Select label="View" value={mode} options={VIEWS} onChange={(v) => router.setParams({ view: v })} /></View>
        {(!wide || mode === 'grid') && <Button quiet icon="filter" title={active ? `Filters (${active})` : 'Filters'} onPress={() => setDrawer(true)} />}
        {wide && <T size={14} color={C.soft} style={s.note}>{`${total}. All times are ${view.event.zoneLabel}.`}</T>}
      </View>
      <Chips />
      {!wide && <T size={13} color={C.soft} style={s.noteLow}>{`${total}. All times are ${view.event.zoneLabel}.`}</T>}

      <View style={mode === 'grid' ? s.gap : undefined}>
        {list.length === 0 ? (
          filters.mine && count === 0 ? (
            <Empty icon="calendar" title="Your schedule is empty">
              <T color={C.soft} style={s.center}>Press the round button next to a session to add it here.</T>
              <View style={s.act}><Button title="Browse the event schedule" onPress={() => setFilters({ ...NO_FILTERS })} /></View>
            </Empty>
          ) : (
            <Empty icon="search" title="No sessions match your filters">
              <T color={C.soft} style={s.center}>Remove a filter to see more.</T>
              <View style={s.act}><Button title="Clear filters" onPress={() => setFilters({ ...NO_FILTERS, mine: filters.mine })} /></View>
            </Empty>
          )
        ) : mode === 'expanded' ? <Expanded sessions={list} />
          : mode === 'grid' ? <Grid sessions={list} />
          : mode === 'venue' ? <ByVenue sessions={list} />
          : <Simple sessions={list} />}
      </View>

      <Sheet open={drawer} title="Filters" onClose={() => setDrawer(false)}>
        <Filters />
        <View style={s.act}><Button title={`Show ${total}`} onPress={() => setDrawer(false)} /></View>
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  whole: { width: '100%' },
  grow: { flex: 1 },
  view: { width: 142 },
  note: { marginLeft: 'auto' },
  noteLow: { marginTop: 10 },
  gap: { marginTop: 14 },
  center: { textAlign: 'center' },
  act: { marginTop: 8 },
});
