import type { SessionView } from '@academy/shared';
import { StyleSheet, View } from 'react-native';

import { Go, T } from '@/components/ui';
import { clock, detailsOf, ROOMS, TRACKS } from '@/content/demo-event';
import { C } from '@/design';
import { forEveryone, statusText } from '@/lib/schedule';

const TONES = {
  in: { back: C.blue, front: C.white },
  wait: { back: C.sun, front: C.ink },
  low: { back: C.ink, front: C.white },
  plain: { back: 'transparent', front: C.ink },
};

function Status({ view }: { view: SessionView }) {
  const { text, tone } = statusText(view);
  return (
    <View style={[s.status, tone !== 'plain' && s.pill, { backgroundColor: TONES[tone].back }]}>
      <T size={14} weight="bold" color={TONES[tone].front}>{text}</T>
    </View>
  );
}

export function SessionCard({ view, showTime }: { view: SessionView; showTime?: boolean }) {
  const { session } = view;
  const info = detailsOf(session.id);
  const track = info.track && TRACKS[info.track];
  const room = ROOMS[session.roomId ?? ''] ?? 'Room to be announced';
  const full = Math.min(1, session.confirmedCount / session.capacity);
  return (
    <Go href={`/sessions/${session.id}`} style={[s.card, { backgroundColor: track ? track.tint : '#E9ECF8' }]}>
      <View style={s.top}>
        <View style={s.words}>
          <T weight="bold" size={20} style={s.title}>{session.title}</T>
          <T size={15}>{info.speaker}</T>
          <T size={15} color={C.soft}>{showTime ? `${clock(session.startsAt)}, ${room}` : room}</T>
        </View>
        <View style={[s.door, { backgroundColor: track ? track.strong : C.blue }]}>
          <View style={s.doorIn} />
        </View>
      </View>
      <View style={s.bottom}>
        <Status view={view} />
        {!forEveryone(view) && (
          <View style={s.bar}>
            <View style={[s.fill, { width: `${full * 100}%` }]} />
          </View>
        )}
      </View>
    </Go>
  );
}

const s = StyleSheet.create({
  card: { flexGrow: 1, flexShrink: 1, flexBasis: 330, borderRadius: 18, padding: 18, gap: 18, justifyContent: 'space-between' },
  top: { flexDirection: 'row', gap: 14 },
  words: { flex: 1, gap: 2 },
  title: { lineHeight: 25, marginBottom: 4 },
  door: { width: 38, height: 50, borderTopLeftRadius: 20, borderTopRightRadius: 20, alignItems: 'center', justifyContent: 'flex-end' },
  doorIn: { width: 18, height: 32, borderTopLeftRadius: 10, borderTopRightRadius: 10, backgroundColor: '#FFFFFFB3' },
  bottom: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 30 },
  status: { borderRadius: 8 },
  pill: { paddingHorizontal: 10, paddingVertical: 4 },
  bar: { width: 84, height: 6, borderRadius: 3, backgroundColor: '#10163A26', overflow: 'hidden' },
  fill: { height: 6, backgroundColor: C.ink },
});
