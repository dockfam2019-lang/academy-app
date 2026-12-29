// The ways a list of sessions can look.
import type { EventSession } from '@academy/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { A, Avatar, Button, Go, T } from '@/components/ui';
import { C, useWide } from '@/design';
import { clock, dayKey, dayName, year } from '@/lib/format';
import { fullName, groupBy, useEvent, useStore } from '@/lib/store';

export function useLabels() {
  const view = useEvent();
  const zone = view.event.timeZone;
  return {
    zone,
    color: (s: EventSession) => view.types.find((t) => t.id === s.typeId)?.color ?? C.fill,
    type: (s: EventSession) => view.types.find((t) => t.id === s.typeId)?.name ?? '',
    venue: (s: EventSession) => view.venues.find((v) => v.id === s.venueId)?.name ?? '',
    when: (s: EventSession) => `${dayName(dayKey(s.startsAt, zone))}, ${year(dayKey(s.startsAt, zone))} ${clock(s.startsAt, zone)} - ${clock(s.endsAt, zone)} ${view.event.zoneLabel}`,
  };
}

/** The round button that adds a session to My Schedule or takes it off. */
export function AddButton({ session, size = 28 }: { session: EventSession; size?: number }) {
  const { toggle, busy } = useStore();
  const on = session.me?.status === 'confirmed';
  const label = session.me ? (on ? 'Remove from my schedule' : 'Leave the waitlist') : 'Add to my schedule';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${session.title}`} disabled={busy !== null || session.status === 'cancelled'} onPress={() => toggle(session)} hitSlop={8}
      style={[s.round, { width: size, height: size, borderRadius: size / 2 }, on && s.roundOn, busy === session.id && s.dim]}>
      {on ? <View style={s.tick} /> : session.me ? <T weight="bold" size={12}>{session.me.waitlistPosition ?? ''}</T> : (
        <><View style={s.plusA} /><View style={s.plusB} /></>
      )}
    </Pressable>
  );
}

export function SeatNote({ session }: { session: EventSession }) {
  const left = session.capacity - session.confirmedCount;
  const text = session.status === 'cancelled' ? 'Cancelled'
    : session.me?.status === 'waitlisted' ? `Number ${session.me.waitlistPosition} on the waitlist`
    : session.limited ? (left > 0 ? `${left} ${left === 1 ? 'seat' : 'seats'} left` : `Full${session.waitlistCount ? `, ${session.waitlistCount} waiting` : ''}`)
    : '';
  return text ? <T size={13} weight="semi" color={session.status === 'cancelled' ? C.bad : C.ink}>{text}</T> : null;
}

export function Pill({ session, note }: { session: EventSession; note?: string }) {
  const { color } = useLabels();
  return (
    <View style={[s.pill, { backgroundColor: color(session) }]}>
      <AddButton session={session} />
      <Go href={`/sessions/${session.id}`} style={s.pillGo}>
        <T weight="semi" size={15} style={[s.pillText, session.status === 'cancelled' && s.struck]}>{session.title}</T>
        {note && <T size={13}>{note}</T>}
        <SeatNote session={session} />
      </Go>
    </View>
  );
}

export function Simple({ sessions, days = true }: { sessions: EventSession[]; days?: boolean }) {
  const { zone } = useLabels();
  const wide = useWide();
  return groupBy(sessions, (x) => dayKey(x.startsAt, zone)).map(([day, list]) => (
    <View key={day} style={s.day}>
      {days && <T accessibilityRole="header" weight="bold" size={20} style={s.dayHead}>{dayName(day)}</T>}
      {groupBy(list, (x) => String(x.startsAt)).map(([start, items]) => (
        <View key={start} style={s.slot}>
          <T size={wide ? 15 : 14} weight="semi" style={wide ? s.timeWide : s.time}>{clock(Number(start), zone)}</T>
          <View style={s.pills}>{items.map((x) => <Pill key={x.id} session={x} />)}</View>
        </View>
      ))}
    </View>
  ));
}

export function Card({ session }: { session: EventSession }) {
  const label = useLabels();
  const view = useEvent();
  const venue = label.venue(session);
  return (
    <View style={s.card}>
      <View style={[s.cardTop, { backgroundColor: label.color(session) }]}>
        <View style={s.cardAdd}><AddButton session={session} /></View>
        <Go href={`/sessions/${session.id}`}><T weight="semi" size={18} style={[s.cardTitle, session.status === 'cancelled' && s.struck]}>{session.title}</T></Go>
      </View>
      <View style={s.cardBody}>
        <T size={13}>{label.when(session)}</T>
        {venue !== '' && <T size={13} weight="semi">{venue}</T>}
        <SeatNote session={session} />
        {session.description !== '' && <T size={15} style={s.about}>{session.description}</T>}
        <PeopleRow session={session} />
        <T size={13} style={s.about}>{[label.type(session), session.subtype].filter(Boolean).join(' > ')}</T>
        {session.audience.length > 0 && <T size={13}>{`Audience: ${session.audience.join(', ')}`}</T>}
        {session.subject.length > 0 && <T size={13}>{`Subject: ${session.subject.join(', ')}`}</T>}
      </View>
    </View>
  );

  function PeopleRow({ session: x }: { session: EventSession }) {
    return groupBy(x.people, (p) => p.role).map(([role, list]) => (
      <View key={role} style={s.about}>
        <T size={13} weight="semi" color={C.soft}>{{ speaker: 'Speakers', moderator: 'Moderators', artist: 'Artists' }[role]}</T>
        <View style={s.people}>
          {list.map((p) => {
            const person = view.people.find((q) => q.id === p.id);
            return person && (
              <Go key={p.id} href={`/person/${p.id}`} style={s.who}>
                <Avatar name={person.name} />
                <View style={s.whoText}><T size={14} weight="semi" color={C.link}>{fullName(person)}</T><T size={13} color={C.soft}>{person.title}</T></View>
              </Go>
            );
          })}
        </View>
      </View>
    ));
  }
}

export function Expanded({ sessions }: { sessions: EventSession[] }) {
  const { zone } = useLabels();
  return groupBy(sessions, (x) => dayKey(x.startsAt, zone)).map(([day, list]) => (
    <View key={day} style={s.day}>
      <T accessibilityRole="header" weight="bold" size={20} style={s.dayHead}>{dayName(day)}</T>
      {list.map((x) => <Card key={x.id} session={x} />)}
    </View>
  ));
}

export function ByVenue({ sessions }: { sessions: EventSession[] }) {
  const { zone, venue, color } = useLabels();
  return groupBy(sessions, (x) => dayKey(x.startsAt, zone)).map(([day, list]) => (
    <View key={day} style={s.day}>
      <T accessibilityRole="header" weight="bold" size={20} style={s.dayHead}>{dayName(day)}</T>
      {groupBy(list, (x) => venue(x) || 'No venue listed').sort(([a], [b]) => a.localeCompare(b)).map(([name, items]) => (
        <View key={name} style={s.venue}>
          <T weight="semi" size={17} style={s.venueHead}>{name}</T>
          {items.map((x) => (
            <View key={x.id} style={s.line}>
              <View style={[s.dot, { backgroundColor: color(x) }]} />
              <T size={14} style={s.lineTime}>{clock(x.startsAt, zone)}</T>
              <View style={s.grow}><A href={`/sessions/${x.id}`}>{x.title}</A></View>
              <AddButton session={x} size={24} />
            </View>
          ))}
        </View>
      ))}
    </View>
  ));
}

const QUARTER = 900_000;
const ROW = 32;
const LANE = 168;
// Keeps the room names and times in view while the grid scrolls. This is web
// only; the iPhone app needs its own version of the grid.
const stick = (edge: object) => ({ position: 'sticky', zIndex: 2, ...edge }) as unknown as ViewStyle;
export function Grid({ sessions, days }: { sessions: EventSession[]; days: string[] }) {
  const { zone, venue, color } = useLabels();
  const [picked, setPicked] = useState(days[0] ?? '');
  const [big, setBig] = useState(false);
  const day = days.includes(picked) ? picked : days[0];
  const list = sessions.filter((x) => dayKey(x.startsAt, zone) === day);
  const from = Math.min(...list.map((x) => x.startsAt)) - QUARTER;
  const to = Math.max(...list.map((x) => x.endsAt));
  const y = (ms: number) => ((ms - from) / QUARTER) * ROW;

  // Several sessions can share a room, so each room gets as many lanes as it needs.
  const columns = groupBy(list, (x) => venue(x) || 'No venue listed').sort(([a], [b]) => a.localeCompare(b)).map(([name, items]) => {
    const ends: number[] = [];
    const placed = items.map((x) => {
      let lane = ends.findIndex((end) => end <= x.startsAt);
      if (lane < 0) lane = ends.length;
      ends[lane] = x.endsAt;
      return { x, lane };
    });
    return { name, placed, width: ends.length * LANE };
  });
  const ticks = list.length ? Array.from({ length: Math.ceil((to - from) / QUARTER) + 1 }, (_, i) => from + i * QUARTER) : [];

  return (
    <View>
      <View style={s.gridTop}>
        <View style={s.gridDays}>
          {days.map((d) => <Pressable key={d} accessibilityRole="button" aria-pressed={d === day} onPress={() => setPicked(d)} style={[s.dayTab, d === day && s.dayTabOn]}><T size={14} weight="semi">{dayName(d)}</T></Pressable>)}
        </View>
        <Button quiet title={big ? 'Shrink' : 'Expand'} onPress={() => setBig(!big)} />
      </View>
      {list.length === 0 ? <T style={s.about}>Nothing on this day matches your filters.</T> : (
        <View style={[s.grid, { maxHeight: big ? undefined : 640 }]}>
            <View style={[s.row, s.wide]}>
              <View style={[s.ticks, stick({ left: 0, zIndex: 3 })]}>
                <View style={[s.colHead, stick({ top: 0 })]} />
                {ticks.map((t) => <T key={t} size={12} color={C.soft} style={s.tickText}>{clock(t, zone)}</T>)}
              </View>
                {columns.map((col) => (
                  <View key={col.name} style={[s.col, { width: col.width }]}>
                    <View style={[s.colHead, stick({ top: 0 })]}><T size={13} weight="semi" numberOfLines={2} style={s.colName}>{col.name}</T></View>
                    <View style={{ height: ticks.length * ROW }}>
                      {ticks.map((t) => <View key={t} style={s.rule} />)}
                      {col.placed.map(({ x, lane }) => (
                        <View key={x.id} style={[s.block, { left: lane * LANE + 2, top: y(x.startsAt) + 1, height: y(x.endsAt) - y(x.startsAt) - 2, backgroundColor: color(x) }]}>
                          <AddButton session={x} size={20} />
                          <Go href={`/sessions/${x.id}`} style={s.blockGo} label={x.title}>
                            <T size={12} weight="semi" numberOfLines={Math.max(1, Math.floor((y(x.endsAt) - y(x.startsAt) - 6) / 16))} style={s.blockText}>{x.title}</T>
                          </Go>
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
            </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  round: { backgroundColor: C.white, borderWidth: 2, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  roundOn: { backgroundColor: C.ink },
  dim: { opacity: 0.4 },
  plusA: { position: 'absolute', width: '45%', height: 2, backgroundColor: C.ink },
  plusB: { position: 'absolute', width: 2, height: '45%', backgroundColor: C.ink },
  tick: { width: 6, height: 11, borderRightWidth: 2, borderBottomWidth: 2, borderColor: C.white, transform: [{ rotate: '45deg' }], marginTop: -3 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 6, paddingHorizontal: 10, minHeight: 44 },
  pillGo: { flex: 1, paddingVertical: 8 },
  pillText: { lineHeight: 20 },
  struck: { textDecorationLine: 'line-through' },
  day: { marginBottom: 32 },
  dayHead: { borderBottomWidth: 1, borderBottomColor: C.line, paddingBottom: 8, marginBottom: 12 },
  slot: { flexDirection: 'row', marginBottom: 14 },
  time: { width: 66, paddingTop: 10 },
  timeWide: { width: 92, paddingTop: 9 },
  pills: { flex: 1, gap: 6 },
  card: { marginBottom: 18, borderRadius: 6, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  cardTop: { padding: 14, paddingLeft: 55, minHeight: 54, justifyContent: 'center' },
  cardAdd: { position: 'absolute', left: 14, top: 13 },
  cardTitle: { lineHeight: 25 },
  cardBody: { padding: 16 },
  about: { marginTop: 12 },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10, width: 240 },
  whoText: { flex: 1 },
  venue: { marginBottom: 20 },
  venueHead: { marginBottom: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, borderBottomWidth: 1, borderBottomColor: '#EEEEEE' },
  lineTime: { width: 64 },
  grow: { flex: 1 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  gridTop: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', marginBottom: 12 },
  gridDays: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dayTab: { minHeight: 44, paddingHorizontal: 14, borderRadius: 6, justifyContent: 'center' },
  dayTabOn: { backgroundColor: C.fill },
  grid: { borderWidth: 1, borderColor: C.line, borderRadius: 6, overflow: 'scroll' },
  row: { flexDirection: 'row' },
  wide: { alignSelf: 'flex-start' },
  ticks: { width: 62, backgroundColor: C.white, borderRightWidth: 1, borderRightColor: C.line },
  tickText: { height: ROW, lineHeight: 16, textAlign: 'right', paddingRight: 6, marginTop: 0 },
  col: { borderRightWidth: 1, borderRightColor: C.line },
  colHead: { height: 44, justifyContent: 'center', paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: '#F6F6F6' },
  colName: { lineHeight: 17 },
  rule: { height: ROW, borderTopWidth: 1, borderTopColor: '#EEEEEE' },
  block: { position: 'absolute', width: LANE - 5, borderRadius: 4, padding: 5, flexDirection: 'row', gap: 6, overflow: 'hidden' },
  blockGo: { flex: 1, alignSelf: 'stretch' },
  blockText: { lineHeight: 16 },
});
