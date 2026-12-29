import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { SessionCard } from '@/components/session-card';
import { Button, Heading, Page, T, WaitForSchedule, Wrap } from '@/components/ui';
import { clock, detailsOf, EVENT, TRACK_IDS, TRACKS } from '@/content/demo-event';
import { C, F, useWide } from '@/design';
import { bySlot, forEveryone, useSchedule } from '@/lib/schedule';

export default function ScheduleScreen() {
  const wide = useWide();
  const router = useRouter();
  const { state } = useSchedule();
  const { track } = useLocalSearchParams<{ track?: string }>();
  const [search, setSearch] = useState('');

  if (state.kind !== 'ready') return <Page><WaitForSchedule /></Page>;

  const words = search.trim().toLowerCase();
  const shown = state.sessions.filter((v) => {
    const info = detailsOf(v.session.id);
    if (track && info.track !== track) return false;
    return !words || `${v.session.title} ${info.speaker}`.toLowerCase().includes(words);
  });

  return (
    <Page>
      <Wrap>
        <Heading title="Schedule" note={EVENT.day} />
        <TextInput
          accessibilityLabel="Search classes or speakers"
          placeholder="Search classes or speakers"
          placeholderTextColor={C.soft}
          value={search}
          onChangeText={setSearch}
          style={s.search}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {[undefined, ...TRACK_IDS].map((id) => {
            const on = track === id;
            return (
              <Pressable
                key={id ?? 'all'}
                accessibilityRole="button"
                aria-pressed={on}
                onPress={() => router.setParams({ track: id })}
                style={[s.chip, { backgroundColor: on ? C.ink : id ? TRACKS[id].tint : '#E9ECF8' }]}>
                <T weight="bold" size={15} color={on ? C.white : C.ink}>{id ? TRACKS[id].short : 'All classes'}</T>
              </Pressable>
            );
          })}
        </ScrollView>

        {shown.length === 0 && (
          <View style={s.none}>
            <T size={18}>No classes match that.</T>
            <Button quiet title="Show all classes" onPress={() => { setSearch(''); router.setParams({ track: undefined }); }} />
          </View>
        )}

        {bySlot(shown).map(({ startsAt, items }) => (
          <View key={startsAt} style={[s.slot, wide && s.slotWide]}>
            <View style={wide ? s.timeWide : s.time}>
              <T accessibilityRole="header" weight="heavy" size={wide ? 34 : 26}>{clock(startsAt)}</T>
              <T size={15} color={C.soft}>{forEveryone(items[0]) ? 'Everyone together' : `Until ${clock(items[0].session.endsAt)}`}</T>
            </View>
            <View style={s.cards}>{items.map((v) => <SessionCard key={v.session.id} view={v} />)}</View>
          </View>
        ))}
      </Wrap>
    </Page>
  );
}

const s = StyleSheet.create({
  search: { height: 52, borderWidth: 2, borderColor: C.ink, borderRadius: 12, paddingHorizontal: 16, fontSize: 17, fontFamily: F.text, color: C.ink, backgroundColor: C.white },
  chips: { gap: 8, paddingVertical: 14 },
  chip: { height: 44, paddingHorizontal: 16, borderRadius: 10, justifyContent: 'center' },
  none: { gap: 16, alignItems: 'flex-start', paddingVertical: 32 },
  slot: { borderTopWidth: 2, borderTopColor: C.ink, paddingTop: 16, marginTop: 18, gap: 14 },
  slotWide: { flexDirection: 'row', gap: 28, paddingTop: 22, marginTop: 28 },
  time: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  timeWide: { width: 160 },
  cards: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
});
