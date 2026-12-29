import { StyleSheet, View } from 'react-native';

import { Arches } from '@/components/arches';
import { SessionCard } from '@/components/session-card';
import { Go, Page, T, WaitForSchedule, Wrap } from '@/components/ui';
import { clock, detailsOf, EVENT, TRACK_IDS, TRACKS } from '@/content/demo-event';
import { C, useWide } from '@/design';
import { cancelled, forEveryone, seatsLeft, useSchedule } from '@/lib/schedule';

export default function HomeScreen() {
  const wide = useWide();
  const { state } = useSchedule();
  const sessions = state.kind === 'ready' ? state.sessions : [];
  const classes = sessions.filter((v) => !forEveryone(v) && !cancelled(v));
  const mine = classes.filter((v) => v.me?.status === 'confirmed');
  const filling = classes
    .filter((v) => !v.me && seatsLeft(v) > 0)
    .sort((a, b) => seatsLeft(a) - seatsLeft(b))
    .slice(0, 3);

  return (
    <Page>
      <View style={s.hero}>
        <Wrap style={wide ? s.heroWide : s.heroTall}>
          <View style={[s.heroWords, wide && s.heroWordsWide]}>
            {!wide && <T weight="heavy" size={18} color={C.white}>The Academy</T>}
            <T accessibilityRole="header" weight="heavy" size={wide ? 76 : 50} color={C.white}>{EVENT.name}</T>
            <T size={18} color={C.white}>{`${EVENT.day}\n${EVENT.place}`}</T>
            <View style={s.heroLinks}>
              <Go href="/schedule" style={s.cta}><T weight="bold" size={17}>Choose your classes</T></Go>
            </View>
          </View>
          <View style={wide ? s.artWide : undefined}><Arches height={wide ? 400 : 230} /></View>
        </Wrap>
      </View>

      {state.kind !== 'ready' ? (
        <WaitForSchedule />
      ) : (
        <Wrap>
          <Go href="/agenda" style={[s.day, wide && s.dayWide]}>
            <View style={s.dayWords}>
              <T weight="heavy" size={26}>{mine.length === 0 ? 'Your day is wide open' : mine.length === 1 ? 'You have 1 class' : `You have ${mine.length} classes`}</T>
              <T size={16}>{mine.length === 0 ? 'Pick a class for each hour and it shows up here.' : `First up: ${mine[0].session.title}, ${clock(mine[0].session.startsAt)}`}</T>
            </View>
            <T weight="bold" size={16} style={s.under}>See my day</T>
          </Go>

          <T accessibilityRole="header" weight="heavy" size={30} style={s.h2}>Four kinds of classes</T>
          <View style={s.grid}>
            {TRACK_IDS.map((id) => (
              <Go key={id} href={`/schedule?track=${id}`} style={[s.track, { backgroundColor: TRACKS[id].strong }]}>
                <T weight="heavy" size={24}>{TRACKS[id].name}</T>
                <T weight="medium" size={15}>{`${classes.filter((v) => detailsOf(v.session.id).track === id).length} classes`}</T>
              </Go>
            ))}
          </View>

          {filling.length > 0 && (
            <>
              <T accessibilityRole="header" weight="heavy" size={30} style={s.h2}>Almost full</T>
              <View style={s.grid}>{filling.map((v) => <SessionCard key={v.session.id} view={v} showTime />)}</View>
            </>
          )}
        </Wrap>
      )}
    </Page>
  );
}

const s = StyleSheet.create({
  hero: { backgroundColor: C.blue, overflow: 'hidden' },
  heroWide: { flexDirection: 'row', alignItems: 'flex-end', gap: 40, paddingTop: 36 },
  heroTall: { paddingTop: 24, gap: 32 },
  heroWords: { gap: 18 },
  heroWordsWide: { flex: 1, paddingBottom: 76 },
  heroLinks: { flexDirection: 'row', marginTop: 6 },
  cta: { backgroundColor: C.sun, minHeight: 54, paddingHorizontal: 24, borderRadius: 12, justifyContent: 'center' },
  artWide: { flex: 1 },
  day: { marginTop: 28, borderWidth: 2, borderColor: C.ink, borderRadius: 18, padding: 20, gap: 14 },
  dayWide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dayWords: { gap: 6, flexShrink: 1 },
  under: { textDecorationLine: 'underline' },
  h2: { marginTop: 48, marginBottom: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  track: { flexGrow: 1, flexBasis: 150, minHeight: 148, borderRadius: 18, padding: 18, justifyContent: 'space-between', gap: 12 },
});
