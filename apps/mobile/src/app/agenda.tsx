import { StyleSheet, View } from 'react-native';

import { SessionCard } from '@/components/session-card';
import { Go, Heading, Page, T, WaitForSchedule, Wrap } from '@/components/ui';
import { clock } from '@/content/demo-event';
import { C, useWide } from '@/design';
import { bySlot, cancelled, forEveryone, seatsLeft, useSchedule } from '@/lib/schedule';

export default function AgendaScreen() {
  const wide = useWide();
  const { state } = useSchedule();
  if (state.kind !== 'ready') return <Page><WaitForSchedule /></Page>;

  const slots = bySlot(state.sessions);
  const picked = state.sessions.filter((v) => v.me?.status === 'confirmed' && !cancelled(v)).length;
  const hours = slots.filter((slot) => !slot.items.every(forEveryone)).length;

  return (
    <Page>
      <Wrap>
        <Heading title="My day" note={`${picked} of ${hours} class hours filled`} />
        {slots.map(({ startsAt, items }) => {
          const mine = items.filter((v) => forEveryone(v) || v.me);
          const hasSeat = mine.some((v) => forEveryone(v) || v.me?.status === 'confirmed');
          const open = items.filter((v) => !v.me && !cancelled(v) && seatsLeft(v) > 0).length;
          return (
            <View key={startsAt} style={s.row}>
              <View style={wide ? s.timeWide : s.time}>
                <T weight="heavy" size={wide ? 26 : 17}>{clock(startsAt)}</T>
              </View>
              <View style={s.items}>
                {mine.map((v) => <SessionCard key={v.session.id} view={v} />)}
                {!hasSeat && (
                  <Go href="/schedule" style={s.empty}>
                    <T weight="bold" size={17}>{mine.length ? 'Want a backup?' : 'Nothing picked yet'}</T>
                    <T size={15} color={C.soft}>{open === 1 ? '1 class has seats at this time' : `${open} classes have seats at this time`}</T>
                  </Go>
                )}
              </View>
            </View>
          );
        })}
      </Wrap>
    </Page>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14, borderTopWidth: 2, borderTopColor: C.ink, paddingVertical: 16 },
  time: { width: 82 },
  timeWide: { width: 160 },
  items: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  empty: { flexGrow: 1, flexShrink: 1, flexBasis: 330, borderWidth: 2, borderStyle: 'dashed', borderColor: C.soft, borderRadius: 18, padding: 18, gap: 2 },
});
