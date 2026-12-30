// The ways a list of sessions can look: Simple, Expanded, Grid and By Venue.
import type { EventSession } from '@academy/shared';
import { type ReactNode, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Avatar, Button, Go, Icon, IconButton, T } from '@/components/ui';
import { length, plural, shortDay } from '@/components/words';
import { BAR, C, DAYBAR, inkOn, stick, tint, ui, useWide } from '@/design';
import { clock, dayKey, dayName, year } from '@/lib/format';
import { fullName, groupBy, useEvent, useStore } from '@/lib/store';

const PLAIN = '#C9C9D1'; // for a session without a type
export const NO_VENUE = 'No venue listed';

/** Turns the ids in a session into words and colours. */
export function useLabels() {
  const view = useEvent();
  const zone = view.event.timeZone;
  const typeOf = (s: EventSession) => view.types.find((t) => t.id === s.typeId);
  return {
    zone,
    color: (s: EventSession) => typeOf(s)?.color ?? PLAIN,
    type: (s: EventSession) => typeOf(s)?.name ?? '',
    venue: (s: EventSession) => view.venues.find((v) => v.id === s.venueId)?.name ?? '',
    people: (s: EventSession) => s.people.flatMap(({ id, role }) => {
      const person = view.people.find((p) => p.id === id);
      return person ? [{ ...person, role }] : [];
    }),
    time: (s: EventSession) => `${clock(s.startsAt, zone)} to ${clock(s.endsAt, zone)}`,
    when: (s: EventSession) => `${dayName(dayKey(s.startsAt, zone))}, ${year(dayKey(s.startsAt, zone))} ${clock(s.startsAt, zone)} - ${clock(s.endsAt, zone)} ${view.event.zoneLabel}`,
  };
}

const isFull = (s: EventSession) => s.limited && s.confirmedCount >= s.capacity;
/** Two names and how many more. */
const shortNames = (names: string[]) => (names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', '));

/**
 * The round button that adds a session to My Schedule or takes it off.
 * `size` is the circle; `hit` is how big the part you can press is.
 */
export function AddButton({ session, size = 28, hit = 44 }: { session: EventSession; size?: number; hit?: number }) {
  const { toggle, busy } = useStore();
  const on = session.me?.status === 'confirmed';
  const label = session.me ? (on ? 'Remove from my schedule' : 'Leave the waitlist') : 'Add to my schedule';
  const cancelled = session.status === 'cancelled';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${session.title}`} {...{ title: label }} disabled={busy !== null || cancelled} onPress={() => toggle(session)} style={[s.hit, { width: hit, height: hit, borderRadius: hit / 2 }]}>
      <View {...ui('add')} style={[s.round, { width: size, height: size, borderRadius: size / 2 }, on && s.roundOn, session.me?.status === 'waitlisted' && s.roundWait, (busy === session.id || cancelled) && s.dim]}>
        {on ? <Icon name="check" size={size * 0.68} color={C.white} />
          : session.me ? <T weight="bold" size={size * 0.46} color={C.purple}>{session.me.waitlistPosition ?? ''}</T>
          : <Icon name="plus" size={size * 0.68} color={C.ink} />}
      </View>
    </Pressable>
  );
}

/** Small labels for anything out of the ordinary: added, full, cancelled, on now. */
export function Notes({ session, all }: { session: EventSession; all?: boolean }) {
  const now = Date.now();
  const left = session.capacity - session.confirmedCount;
  const list: [text: string, look: 'on' | 'wait' | 'bad' | 'plain'][] = [];
  if (session.status === 'cancelled') list.push(['Cancelled', 'bad']);
  else {
    if (session.startsAt <= now && now < session.endsAt) list.push(['On now', 'on']);
    if (session.me?.status === 'confirmed') list.push(['Added', 'on']);
    if (session.me?.status === 'waitlisted') list.push([`Number ${session.me.waitlistPosition} on the waitlist`, 'wait']);
    else if (isFull(session)) list.push([`Full${session.waitlistCount ? `, ${session.waitlistCount} waiting` : ''}`, 'bad']);
    else if (session.limited) list.push([`${plural(left, 'seat')} left`, 'plain']);
    if (all && session.ticket) list.push(['Needs a ticket', 'plain']);
    if (all && session.pinned) list.push(['Set by the organizer', 'plain']);
  }
  if (list.length === 0) return null;
  return (
    <View style={s.notes}>
      {list.map(([text, look]) => (
        <View key={text} style={[s.note, look === 'on' && s.noteOn, look === 'wait' && s.noteWait, look === 'bad' && s.noteBad]}>
          <T size={12} weight="semi" color={look === 'on' ? C.white : look === 'wait' ? C.purple : look === 'bad' ? C.bad : C.nav}>{text}</T>
        </View>
      ))}
    </View>
  );
}

/** One session on one line. The colour at the left is its type. */
export function Row({ session, when }: { session: EventSession; when?: boolean }) {
  const label = useLabels();
  const wide = useWide();
  const color = label.color(session);
  const venue = label.venue(session);
  const off = session.status === 'cancelled';
  const about = [label.type(session), shortNames(label.people(session).map(fullName))].filter(Boolean).join('  ·  ');
  const day = dayKey(session.startsAt, label.zone);
  const time = when ? `${shortDay(day)}, ${label.time(session)}` : `${wide ? '' : 'Until '}${wide ? label.time(session) : clock(session.endsAt, label.zone)}`;
  return (
    <View {...ui('row')} style={[s.line, { backgroundColor: off ? C.wash : tint(color, 0.13) }, session.me && s.lineMine]}>
      <View style={[s.cap, { backgroundColor: off ? C.fill : color }]}><AddButton session={session} /></View>
      <Go href={`/sessions/${session.id}`} style={[s.lineGo, wide && s.lineWide]}>
        <View style={wide ? s.lineMain : undefined}>
          <View style={s.titleRow}>
            <T {...ui('title')} weight="semi" size={16} style={[s.title, off && s.struck]}>{session.title}</T>
            <Notes session={session} />
          </View>
          {wide && about !== '' && <T size={13} color="#4A4A52" numberOfLines={1}>{about}</T>}
        </View>
        <View style={wide ? s.lineSide : s.lineUnder}>
          {venue !== '' && <T size={wide ? 14 : 13} weight="semi" numberOfLines={wide ? 1 : undefined}>{venue}</T>}
          <T size={13} color="#4A4A52">{time}</T>
        </View>
        {!wide && about !== '' && <T size={13} color="#4A4A52" numberOfLines={1}>{about}</T>}
      </Go>
    </View>
  );
}

/** Scrolls the page to a day. */
function jump(day: string) {
  if (Platform.OS !== 'web') return;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.getElementById(`day-${day}`)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
}

/** The sessions split into days. Each heading stays in view and can jump to the other days. */
function Days({ sessions, children, plain }: { sessions: EventSession[]; children: (list: EventSession[]) => ReactNode; plain?: boolean }) {
  const { zone } = useLabels();
  const wide = useWide();
  const days = groupBy(sessions, (x) => dayKey(x.startsAt, zone));
  return days.map(([day, list]) => (
    <View key={day} style={s.day} nativeID={plain ? undefined : `day-${day}`} {...ui('day')}>
      <View style={[s.dayHead, !plain && stick({ top: BAR, zIndex: 6 })]} {...ui('sticky')}>
        <T accessibilityRole="header" aria-level={2} weight="bold" size={wide ? 21 : 18} numberOfLines={1} style={s.dayName}>{dayName(day)}</T>
        {(wide || days.length < 2) && <T size={14} color={C.soft}>{plural(list.length, 'session')}</T>}
        {!plain && days.length > 1 && (
          <ScrollView horizontal {...ui('noprint nobar')} showsHorizontalScrollIndicator={false} style={s.jumps} contentContainerStyle={s.jumpsIn}>
            {days.map(([other]) => (
              <Pressable key={other} accessibilityRole="button" accessibilityLabel={`Jump to ${dayName(other)}`} aria-current={other === day ? 'date' : undefined} onPress={() => jump(other)} {...ui('press')} style={[s.jump, other === day && s.jumpOn]}>
                <T size={13} weight="semi" color={C.nav}>{shortDay(other)}</T>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>
      {children(list)}
    </View>
  ));
}

/** Everything that starts at one time, with the time beside it. The time stays in view too. */
function Slots({ list, plain }: { list: EventSession[]; plain?: boolean }) {
  const { zone } = useLabels();
  const wide = useWide();
  return groupBy(list, (x) => String(x.startsAt)).map(([start, items]) => {
    const [, digits, half] = clock(Number(start), zone).match(/^([\d:]+)(\w+)$/) ?? [];
    return (
      <View key={start} style={s.slot}>
        <View style={wide ? s.rail : s.railLow}>
          <View style={!plain && stick({ top: BAR + DAYBAR + 6, zIndex: 1 })} {...ui('sticky')}>
            <T weight="bold" size={wide ? 18 : 15} style={s.digits}>{digits}<T weight="semi" size={wide ? 13 : 12} color={C.soft}>{` ${half}`}</T></T>
            {wide && items.length > 2 && <T size={12} color={C.soft}>{`${items.length} sessions`}</T>}
          </View>
        </View>
        <View style={s.lines}>{items.map((x) => <Row key={x.id} session={x} />)}</View>
      </View>
    );
  });
}

/** `plain` leaves out the headings that stay in view, for a short list inside another page. */
export function Simple({ sessions, plain }: { sessions: EventSession[]; plain?: boolean }) {
  return <Days sessions={sessions} plain={plain}>{(list) => <Slots list={list} plain={plain} />}</Days>;
}

/** The people in a session, each a link to their page. */
export function People({ session }: { session: EventSession }) {
  const label = useLabels();
  return groupBy(label.people(session), (p) => p.role).map(([role, list]) => (
    <View key={role} style={s.group}>
      <T size={13} weight="semi" color={C.soft}>{{ speaker: 'Speakers', moderator: 'Moderators', artist: 'Artists' }[role]}</T>
      <View style={s.people}>
        {list.map((person) => (
          <Go key={person.id} href={`/person/${person.id}`} style={s.who} look="link">
            <Avatar name={person.name} size={44} />
            <View style={s.grow}><T {...ui('title')} size={14} weight="semi" color={C.link}>{fullName(person)}</T>{person.title !== '' && <T size={13} color={C.soft}>{person.title}</T>}</View>
          </Go>
        ))}
      </View>
    </View>
  ));
}

export function Card({ session }: { session: EventSession }) {
  const label = useLabels();
  const wide = useWide();
  const color = label.color(session);
  const off = session.status === 'cancelled';
  const venue = label.venue(session);
  const facts = [
    [label.type(session), session.subtype].filter(Boolean).join(' > '),
    session.audience.length > 0 && `Audience: ${session.audience.join(', ')}`,
    session.subject.length > 0 && `Subject: ${session.subject.join(', ')}`,
  ].filter(Boolean);
  return (
    <View {...ui('row')} style={s.card}>
      <View style={[s.cardTop, { backgroundColor: off ? C.fill : color }]}>
        <AddButton session={session} />
        <Go href={`/sessions/${session.id}`} style={s.cardGo}><T {...ui('title')} weight="semi" size={18} color={off ? C.ink : inkOn(color)} style={[s.cardTitle, off && s.struck]}>{session.title}</T></Go>
      </View>
      <View style={[s.cardBody, wide && s.cardWide]}>
        <View style={wide ? s.cardMain : undefined}>
          {session.description !== '' && <T size={15}>{session.description}</T>}
          <People session={session} />
        </View>
        <View style={wide ? s.cardSide : s.cardFacts}>
          <Notes session={session} all />
          <T size={14} weight="semi">{label.time(session)}</T>
          {venue !== '' && <T size={14} weight="semi">{venue}</T>}
          {facts.map((fact) => <T key={String(fact)} size={13} color={C.soft}>{fact}</T>)}
        </View>
      </View>
    </View>
  );
}

export function Expanded({ sessions }: { sessions: EventSession[] }) {
  return <Days sessions={sessions}>{(list) => list.map((x) => <Card key={x.id} session={x} />)}</Days>;
}

export function ByVenue({ sessions }: { sessions: EventSession[] }) {
  const { zone, venue, color, type } = useLabels();
  const wide = useWide();
  const box = ([name, items]: [string, EventSession[]]) => (
    <View key={name} style={s.venue}>
      <View style={s.venueHead}>
        <Icon name="pin" size={18} color={C.purple} />
        <T accessibilityRole="header" aria-level={3} weight="bold" size={16} style={s.grow}>{name}</T>
        <T size={13} color={C.soft}>{items.length}</T>
      </View>
      {items.map((x) => (
        <View key={x.id} style={s.item}>
          <View style={[s.stripe, { backgroundColor: color(x) }]} />
          <T size={13} weight="semi" style={s.itemTime}>{clock(x.startsAt, zone)}</T>
          <Go href={`/sessions/${x.id}`} style={s.itemGo} look="link">
            <T {...ui('title')} size={14} weight="semi" style={[s.title, x.status === 'cancelled' && s.struck]}>{x.title}</T>
            {type(x) !== '' && <T size={12} color={C.soft}>{type(x)}</T>}
            <Notes session={x} />
          </Go>
          <AddButton session={x} size={26} />
        </View>
      ))}
    </View>
  );
  return (
    <Days sessions={sessions}>
      {(list) => {
        const venues = groupBy(list, (x) => venue(x) || NO_VENUE).sort(([a], [b]) => a.localeCompare(b));
        if (!wide) return venues.map(box);
        // Two columns: each venue goes under whichever column is shorter so far.
        const columns: { size: number; venues: typeof venues }[] = [{ size: 0, venues: [] }, { size: 0, venues: [] }];
        for (const v of venues) {
          const column = columns[0].size <= columns[1].size ? columns[0] : columns[1];
          column.venues.push(v);
          column.size += v[1].length + 1.2;
        }
        return <View style={s.columns}>{columns.map((c, i) => <View key={i} style={s.column}>{c.venues.map(box)}</View>)}</View>;
      }}
    </Days>
  );
}

// ---- Grid: rooms across, time down. ----
const QUARTER = 900_000; // 15 minutes
const ROW = 34; // how tall 15 minutes is
const HEAD = 48;

export function Grid({ sessions }: { sessions: EventSession[] }) {
  const { zone } = useLabels();
  const days = [...new Set(sessions.map((x) => dayKey(x.startsAt, zone)))];
  const [picked, setPicked] = useState(days[0] ?? '');
  const [big, setBig] = useState(false);
  const wide = useWide();
  const { height } = useWindowDimensions();
  const day = days.includes(picked) ? picked : days[0];
  const list = sessions.filter((x) => dayKey(x.startsAt, zone) === day);
  const bar = (
    <View style={s.gridTop}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} {...ui('nobar')} style={s.gridDays} contentContainerStyle={s.gridDaysIn}>
        {days.map((d) => (
          <Pressable key={d} accessibilityRole="button" aria-pressed={d === day} onPress={() => setPicked(d)} {...ui('press')} accessibilityLabel={dayName(d)} style={[s.dayTab, d === day && s.dayTabOn]}><T size={15} weight="semi" color={d === day ? C.white : C.nav}>{wide ? dayName(d) : shortDay(d)}</T></Pressable>
        ))}
      </ScrollView>
      {big ? <IconButton icon="close" label="Shrink" onPress={() => setBig(false)} /> : wide ? <Button quiet icon="expand" title="Expand" onPress={() => setBig(true)} /> : <IconButton icon="expand" label="Expand" onPress={() => setBig(true)} />}
    </View>
  );
  return (
    <View>
      <View {...ui('screen')}>{bar}<Table list={list} height={Math.max(420, height - BAR - 40)} /></View>
      {/* The grid is far wider than paper, so a printout gets the list instead. */}
      <View {...ui('printonly')}><Simple plain sessions={list} /></View>
      <Modal visible={big} animationType="none" onRequestClose={() => setBig(false)}>
        <View style={s.full}>{bar}<Table list={list} height={height - 84} /></View>
      </Modal>
    </View>
  );
}

function Table({ list, height }: { list: EventSession[]; height: number }) {
  const { zone, venue, color, people } = useLabels();
  const wide = useWide();
  const lane = wide ? 184 : 150; // how wide one session is
  const from = Math.floor(Math.min(...list.map((x) => x.startsAt)) / QUARTER) * QUARTER - QUARTER;
  const to = Math.max(...list.map((x) => x.endsAt));
  const y = (ms: number) => ((ms - from) / QUARTER) * ROW;
  const ticks = Array.from({ length: Math.ceil((to - from) / QUARTER) + 1 }, (_, i) => from + i * QUARTER);
  const onHour = (t: number) => clock(t, zone).includes(':00');

  // Several sessions can share a room, so each room gets as many lanes as it needs.
  const columns = groupBy(list, (x) => venue(x) || NO_VENUE).sort(([a], [b]) => a.localeCompare(b)).map(([name, items]) => {
    const ends: number[] = [];
    const placed = items.map((x) => {
      let at = ends.findIndex((end) => end <= x.startsAt);
      if (at < 0) at = ends.length;
      ends[at] = x.endsAt;
      return { x, at };
    });
    return { name, placed, width: ends.length * lane };
  });

  return (
    <View nativeID="grid" {...ui('thin')} style={[s.grid, { maxHeight: height }]}>
      <View style={s.gridIn}>
        <View style={[s.ticks, stick({ left: 0, zIndex: 4 })]}>
          <View style={[s.colHead, stick({ top: 0 })]} />
          {ticks.map((t) => <View key={t} style={s.tick}><T size={12} weight={onHour(t) ? 'bold' : 'text'} color={onHour(t) ? C.ink : C.soft}>{clock(t, zone)}</T></View>)}
        </View>
        {columns.map((col) => (
          <View key={col.name} style={[s.col, { width: col.width }]}>
            <View style={[s.colHead, stick({ top: 0, zIndex: 3 })]}><T size={13} weight="bold" numberOfLines={2} style={s.colName}>{col.name}</T></View>
            <View style={{ height: ticks.length * ROW }}>
              {ticks.map((t) => <View key={t} style={[s.rule, onHour(t) && s.ruleHour]} />)}
              {col.placed.map(({ x, at }) => {
                const tall = y(x.endsAt) - y(x.startsAt) - 3;
                const off = x.status === 'cancelled';
                const small = tall < 44;
                const lines = Math.max(1, Math.min(4, Math.floor((tall - 10) / 16)));
                const names = shortNames(people(x).map((p) => p.name));
                return (
                  <View key={x.id} {...ui('row')} style={[s.block, { left: at * lane + 3, top: y(x.startsAt) + 2, width: lane - 7, height: tall, backgroundColor: off ? C.wash : tint(color(x), 0.42), borderLeftColor: off ? C.edge : color(x) }, x.me && s.blockMine]}>
                    <AddButton session={x} size={small ? 20 : 24} hit={Math.min(tall, small ? 30 : 36)} />
                    <Go href={`/sessions/${x.id}`} style={[s.blockGo, small && s.blockLow]} label={x.title}>
                      <T {...ui('title')} size={12} weight="semi" numberOfLines={lines} style={[s.blockText, off && s.struck]}>{x.title}</T>
                      {off ? <T size={12} weight="semi" color={C.bad}>Cancelled</T> : lines > 2 && names !== '' && <T size={12} color="#3F3F46" numberOfLines={1}>{names}</T>}
                      {tall > 120 && <T size={12} color="#3F3F46">{length(x)}</T>}
                    </Go>
                  </View>
                );
              })}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  hit: { alignItems: 'center', justifyContent: 'center' },
  round: { backgroundColor: C.white, borderWidth: 2, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  roundOn: { backgroundColor: C.purple, borderColor: C.purple },
  roundWait: { borderColor: C.purple },
  dim: { opacity: 0.4 },
  struck: { textDecorationLine: 'line-through', color: C.soft },
  title: { lineHeight: 21, flexShrink: 1 },

  notes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  note: { borderRadius: 4, paddingHorizontal: 7, paddingVertical: 1, backgroundColor: C.white, borderWidth: 1, borderColor: '#B9B9C1' },
  noteOn: { backgroundColor: C.purple, borderColor: C.purple },
  noteWait: { borderColor: C.purple },
  noteBad: { borderColor: C.bad },

  line: { flexDirection: 'row', borderRadius: 6, borderWidth: 1, borderColor: 'transparent', overflow: 'hidden', minHeight: 60 },
  lineMine: { borderColor: C.purple },
  cap: { width: 48, alignItems: 'center', justifyContent: 'center' },
  lineGo: { flex: 1, minWidth: 0, paddingVertical: 9, paddingHorizontal: 12, justifyContent: 'center' },
  lineWide: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 14 },
  lineMain: { flex: 1, minWidth: 0 },
  lineSide: { width: 186 },
  lineUnder: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, marginTop: 3 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 3 },

  day: { marginBottom: 28 },
  dayHead: { height: DAYBAR, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.white, borderBottomWidth: 1, borderBottomColor: C.line, marginBottom: 12 },
  dayName: { letterSpacing: -0.3, flexShrink: 0 },
  jumps: { flexGrow: 1, flexShrink: 1 },
  jumpsIn: { gap: 4, flexGrow: 1, justifyContent: 'flex-end', alignItems: 'center' },
  jump: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 10, borderRadius: 6 },
  jumpOn: { backgroundColor: C.fill },

  slot: { flexDirection: 'row', marginBottom: 14 },
  rail: { width: 92, paddingTop: 8 },
  railLow: { width: 64, paddingTop: 8 },
  digits: { lineHeight: 24 },
  lines: { flex: 1, minWidth: 0, gap: 6 },

  group: { marginTop: 14 },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6, marginHorizontal: -6 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10, width: 236, padding: 6, borderRadius: 6 },

  card: { marginBottom: 14, borderRadius: 6, borderWidth: 1, borderColor: C.line, overflow: 'hidden', backgroundColor: C.white },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, minHeight: 54 },
  cardGo: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', paddingVertical: 8, paddingRight: 8 },
  cardTitle: { lineHeight: 24 },
  cardBody: { padding: 16, gap: 14 },
  cardWide: { flexDirection: 'row', gap: 28, padding: 18 },
  cardMain: { flex: 1, minWidth: 0 },
  cardSide: { width: 200, gap: 4 },
  cardFacts: { gap: 4, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 12 },

  columns: { flexDirection: 'row', gap: 18, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
  venue: { marginBottom: 18, borderWidth: 1, borderColor: C.line, borderRadius: 6, overflow: 'hidden' },
  venueHead: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.wash, paddingHorizontal: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.line },
  item: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderBottomWidth: 1, borderBottomColor: '#EEEEF1', marginBottom: -1 },
  stripe: { width: 5, alignSelf: 'stretch' },
  itemTime: { width: 76, paddingLeft: 9 },
  itemGo: { flex: 1, minWidth: 0, alignSelf: 'stretch', justifyContent: 'center', paddingVertical: 7, gap: 1 },

  gridTop: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'space-between', marginBottom: 10 },
  gridDays: { flex: 1 },
  gridDaysIn: { gap: 6 },
  dayTab: { minHeight: 44, paddingHorizontal: 16, borderRadius: 6, justifyContent: 'center', borderWidth: 1, borderColor: '#B9B9C1' },
  dayTabOn: { backgroundColor: C.slate, borderColor: C.slate },
  full: { flex: 1, backgroundColor: C.white, padding: 12 },
  grid: { borderWidth: 1, borderColor: '#C9C9D1', borderRadius: 6, overflow: 'scroll', backgroundColor: C.white },
  gridIn: { flexDirection: 'row', alignSelf: 'flex-start' },
  ticks: { width: 66, backgroundColor: C.white, borderRightWidth: 1, borderRightColor: '#C9C9D1' },
  tick: { height: ROW, alignItems: 'flex-end', paddingRight: 8, paddingTop: 1 },
  col: { borderRightWidth: 1, borderRightColor: C.line },
  colHead: { height: HEAD, justifyContent: 'center', paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: '#C9C9D1', backgroundColor: C.wash },
  colName: { lineHeight: 17 },
  rule: { height: ROW, borderTopWidth: 1, borderTopColor: '#F2F2F5' },
  ruleHour: { borderTopColor: '#D5D5DB' },
  block: { position: 'absolute', borderRadius: 4, borderWidth: 1, borderColor: 'transparent', borderLeftWidth: 5, flexDirection: 'row', overflow: 'hidden' },
  blockMine: { borderColor: C.purple },
  blockGo: { flex: 1, minWidth: 0, alignSelf: 'stretch', paddingVertical: 6, paddingRight: 6 },
  blockLow: { justifyContent: 'center', paddingVertical: 0 },
  blockText: { lineHeight: 16 },
});
