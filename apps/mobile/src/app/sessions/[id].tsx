import type { EventSession } from '@academy/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { IconName } from '@/components/icon-names';
import { Frame, ShareSheet } from '@/components/frame';
import { Back } from '@/components/profile';
import { Notes, People, Row, useLabels } from '@/components/sessions';
import { Avatar, Button, Empty, GoButton, H, Icon, T } from '@/components/ui';
import { length } from '@/components/words';
import { C, inkOn, tint, ui, useWide } from '@/design';
import { dayKey, dayName, year } from '@/lib/format';
import { type Filters, myself, NO_FILTERS, taken, useEvent, useStore } from '@/lib/store';

export default function SessionPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Frame title="Session">{() => <Body key={id} id={id} />}</Frame>;
}

function Body({ id }: { id: string }) {
  const view = useEvent();
  const wide = useWide();
  const router = useRouter();
  const label = useLabels();
  const { toggle, busy, setFilters } = useStore();
  const [share, setShare] = useState(false);
  const session = view.sessions.find((x) => x.id === id);
  if (!session) return <Empty icon="calendar" title="We could not find that session"><GoButton href="/schedule" title="Back to the schedule" /></Empty>;

  const me = myself(view);
  const on = session.me?.status === 'confirmed';
  const full = session.limited && session.confirmedCount >= session.capacity;
  const action = busy === id ? 'Saving...' : on ? 'Remove from My Schedule' : session.me ? 'Leave the waitlist' : full ? 'Join the waitlist' : 'Add to My Schedule';
  const [color, type, venue] = [label.color(session), label.type(session), label.venue(session)];
  const day = dayKey(session.startsAt, label.zone);
  const off = session.status === 'cancelled';
  const others = view.sessions.filter((x) => x.id !== id && x.status !== 'cancelled');
  const again = others.filter((x) => x.title === session.title);
  const same = others.filter((x) => x.title !== session.title && x.startsAt === session.startsAt).slice(0, 4);
  const alike = others.filter((x) => x.title !== session.title && session.typeId && x.typeId === session.typeId && x.startsAt !== session.startsAt && (!session.subtype || x.subtype === session.subtype))
    .filter((x, i, all) => all.findIndex((y) => y.title === x.title) === i).slice(0, 4);
  const open = (f: Partial<Filters>) => { setFilters({ ...NO_FILTERS, ...f }); router.push('/schedule'); };

  return (
    <View>
      <View style={[s.head, wide && s.headWide, { backgroundColor: off ? C.wash : tint(color, 0.2), borderTopColor: off ? C.fill : color }]}>
        <Back href="/schedule" name="Schedule" />
        <View style={[s.band, { backgroundColor: off ? C.fill : color }]}><T size={14} weight="semi" color={off ? C.ink : inkOn(color)}>{[type || 'Session', session.subtype].filter(Boolean).join(' > ')}</T></View>
        <T accessibilityRole="header" aria-level={1} weight="bold" size={wide ? 34 : 26} style={[s.title, off && s.struck]} {...ui('balance')}>{session.title}</T>
        <T size={wide ? 18 : 16} style={s.when}>{`${dayName(day)}, ${year(day)}, ${label.time(session)} ${view.event.zoneLabel}`}</T>
        <Notes session={session} all />
        <View style={s.buttons} {...ui('noprint')}>
          {!off && <Button quiet={Boolean(session.me)} icon={session.me ? undefined : 'plus'} disabled={busy !== null} title={action} onPress={() => toggle(session)} />}
          <Button quiet icon="share" title="Share" onPress={() => setShare(true)} />
        </View>
      </View>

      <View style={[s.columns, wide && s.columnsWide]}>
        <View style={wide ? s.main : undefined}>
          <T size={17} color={session.description ? C.ink : C.soft} style={s.about}>{session.description || 'No description yet.'}</T>
          <People session={session} />
        </View>
        <View style={[s.side, wide && s.sideWide]}>
          <Fact icon="clock" title={label.time(session)} note={`${dayName(day)}, ${length(session)}`} />
          <Fact icon="pin" title={venue || 'Place to be announced'} note={venue ? 'See everything here' : undefined} onPress={venue && session.venueId ? () => open({ venue: session.venueId! }) : undefined} />
          {type !== '' && <Fact icon="tag" title={type} note={session.subtype || undefined} onPress={() => open({ type: session.typeId!, subtype: session.subtype })} />}
          {(session.audience.length > 0 || session.subject.length > 0) && <Fact icon="book" title={session.audience.length ? `Audience: ${session.audience.join(', ')}` : `Subject: ${session.subject.join(', ')}`} note={session.audience.length && session.subject.length ? `Subject: ${session.subject.join(', ')}` : undefined} />}
          <Fact icon="people" title={`Attendees (${taken(session)})`} note="Attendees are private unless they choose to share their profile." />
          {session.me && me && <View style={s.me}><Avatar name={me.name} size={40} /><T size={15} weight="semi" style={s.grow}>{on ? 'You are going' : `You are number ${session.me.waitlistPosition} on the waitlist`}</T></View>}
          <T size={13} color={C.soft} style={s.closed}>The feedback form for this session is closed.</T>
        </View>
      </View>

      <Related title={again.length === 1 ? 'Also offered at another time' : `Also offered at ${again.length} other times`} list={again} />
      <Related title="At the same time" list={same} />
      <Related title="More like this" list={alike} />
      <ShareSheet open={share} onClose={() => setShare(false)} title={session.title} path={`/sessions/${id}`} />
    </View>
  );
}

function Fact({ icon, title, note, onPress }: { icon: IconName; title: string; note?: string; onPress?: () => void }) {
  const inside: ReactNode = (
    <>
      <Icon name={icon} size={20} color={C.purple} />
      <View style={s.grow}><T {...ui('title')} size={15} weight="semi" style={s.factTitle}>{title}</T>{note !== undefined && <T size={13} color={onPress ? C.link : C.soft}>{note}</T>}</View>
    </>
  );
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} {...ui('link')} style={s.fact}>{inside}</Pressable> : <View style={s.fact}>{inside}</View>;
}

const Related = ({ title, list }: { title: string; list: EventSession[] }) => list.length > 0 && (
  <View style={s.part}><H size={20}>{title}</H><View style={s.rows}>{list.map((x) => <Row when key={x.id} session={x} />)}</View></View>
);

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  // Reaches the edges of the white panel, past the page's own margins.
  head: { gap: 8, marginTop: -16, marginHorizontal: -16, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24, borderTopWidth: 6 },
  headWide: { marginTop: -20, marginHorizontal: -24, paddingHorizontal: 24, paddingBottom: 28 },
  band: { alignSelf: 'flex-start', borderRadius: 4, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 2 },
  title: { letterSpacing: -0.6, maxWidth: 860 },
  struck: { textDecorationLine: 'line-through', color: C.soft },
  when: { color: '#3F3F46' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  columns: { gap: 28, paddingTop: 24 },
  columnsWide: { flexDirection: 'row', gap: 56 },
  main: { flex: 1, minWidth: 0 },
  about: { maxWidth: 700, lineHeight: 29, marginBottom: 8 },
  side: { borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingHorizontal: 18, paddingVertical: 8 },
  sideWide: { width: 330, alignSelf: 'flex-start' },
  fact: { flexDirection: 'row', gap: 14, paddingVertical: 11, minHeight: 44 },
  factTitle: { lineHeight: 21 },
  me: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.lilac, borderRadius: 6, padding: 10, marginVertical: 6 },
  closed: { borderTopWidth: 1, borderTopColor: C.line, paddingVertical: 12, marginTop: 6 },
  part: { marginTop: 36 },
  rows: { gap: 6 },
});
