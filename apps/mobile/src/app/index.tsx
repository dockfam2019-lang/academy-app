// The landing page: what the event is, when, where, and the ways into it.
import { type Href, useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { IconName } from '@/components/icon-names';
import { Frame } from '@/components/frame';
import { NO_VENUE, useLabels } from '@/components/sessions';
import { Avatar, Go, GoButton, Icon, T } from '@/components/ui';
import { dateRange, plural, weekday } from '@/components/words';
import { bleed, C, ui, useWide } from '@/design';
import { clock, dayKey, dayName } from '@/lib/format';
import { daysOf, type Filters, fullName, NO_FILTERS, useEvent, useStore } from '@/lib/store';

export default function About() {
  return <Frame>{() => <Welcome />}</Frame>;
}

/** Opens the schedule with only these filters on. */
function useOpenSchedule() {
  const { setFilters } = useStore();
  const router = useRouter();
  return (filters: Partial<Filters>) => { setFilters({ ...NO_FILTERS, ...filters }); router.push('/schedule'); };
}

function Welcome() {
  const view = useEvent();
  const { event, sessions } = view;
  const wide = useWide();
  const speakers = view.people.filter((p) => p.kind === 'speaker').length;
  const numbers = ([
    [sessions.length, sessions.length === 1 ? 'session' : 'sessions', '/schedule'], [speakers, speakers === 1 ? 'speaker' : 'speakers', '/directory/speakers'],
    [new Set(sessions.map((x) => x.venueId).filter(Boolean)).size, 'venues', '/schedule?view=venue'], [daysOf(view).length, daysOf(view).length === 1 ? 'day' : 'days', '/schedule'],
  ] as [number, string, Href][]).filter(([n]) => n > 0);
  const pad = wide ? s.padWide : s.pad;
  return (
    <View>
      <View style={[pad, s.intro, wide && s.introWide]}>
        <View style={[s.lead, wide && s.grow]}>
          <T accessibilityRole="header" aria-level={1} weight="heavy" size={wide ? (event.name.length > 60 ? 30 : 42) : event.name.length > 60 ? 24 : 30} style={s.name} {...ui('balance')}>{event.name}</T>
          {event.tagline !== '' && <T size={wide ? 20 : 18} color={C.soft}>{event.tagline}</T>}
          {event.about !== '' && <T size={17} style={s.about}>{event.about}</T>}
          <View style={s.buttons}>
            <GoButton href="/schedule" title="See the schedule" />
            <GoButton quiet href="/calendar" icon="calendar" title="Add to your calendar" />
          </View>
        </View>
        <View style={[s.facts, wide && s.factsWide]}>
          <Fact icon="calendar" title={dateRange(event, true)} note={event.startsOn === event.endsOn ? weekday(event.startsOn) : `${weekday(event.startsOn)} to ${weekday(event.endsOn)}, times in ${event.zoneLabel}`} />
          {event.location !== '' && <Fact icon="pin" title={event.location} />}
          {numbers.length > 0 && (
            <View style={s.numbers}>
              {numbers.map(([n, name, href]) => (
                <Go key={name} href={href} style={s.number} look="link"><T weight="heavy" size={30} style={s.digits}>{n}</T><T {...ui('title')} size={14} color={C.soft}>{name}</T></Go>
              ))}
            </View>
          )}
        </View>
      </View>

      {event.verse !== '' && (
        <View style={[s.verse, wide && s.verseWide, bleed(C.slate)]} {...ui('onblack')}>
          {/* Each part up to a semicolon starts a new line, so it reads in whole thoughts. */}
          <View style={s.verseLines}>
            {(event.verse.match(/[^;]+;?/g) ?? []).map((part) => <T key={part} size={wide ? 28 : 20} color={C.white} style={[s.verseText, { lineHeight: wide ? 45 : 33 }]} {...ui('balance')}>{part.trim()}</T>)}
          </View>
          {event.verseRef !== '' && <T weight="script" size={wide ? 30 : 24} color={C.gold}>{event.verseRef}</T>}
        </View>
      )}

      {sessions.length > 0 ? <><Days /><Types /></> : (
        <View style={[pad, s.none]}>
          <T accessibilityRole="header" aria-level={2} weight="bold" size={24}>The schedule is on its way</T>
          <T size={17} color={C.soft}>Sessions will appear here as they are added.</T>
        </View>
      )}
      <Sponsors />
      <Attendees />
    </View>
  );
}

const Fact = ({ icon, title, note }: { icon: IconName; title: string; note?: string }) => (
  <View style={s.fact}>
    <View style={s.factIcon}><Icon name={icon} size={22} color={C.purple} /></View>
    <View style={s.grow}><T weight="bold" size={18} style={s.factTitle}>{title}</T>{note !== undefined && <T size={14} color={C.soft}>{note}</T>}</View>
  </View>
);

/** A part of the page with its own heading and a link to see more. */
function Part({ title, more, href, children }: { title: string; more?: string; href?: Href; children: React.ReactNode }) {
  const wide = useWide();
  return (
    <View style={[wide ? s.padWide : s.pad, s.part]}>
      <View style={s.partTop}>
        <T accessibilityRole="header" aria-level={2} weight="bold" size={wide ? 28 : 24} style={s.partTitle}>{title}</T>
        {more && href && <Go href={href} style={s.more} look="link"><T {...ui('title')} size={15} weight="semi" color={C.link}>{more}</T><Icon name="right" size={16} color={C.link} /></Go>}
      </View>
      {children}
    </View>
  );
}

/** Each day's keynotes, or its first sessions if it has none. */
function Days() {
  const view = useEvent();
  const wide = useWide();
  const label = useLabels();
  const open = useOpenSchedule();
  const keynotes = new Set(view.types.filter((t) => /keynote/i.test(t.name)).map((t) => t.id));
  const days = daysOf(view);
  return (
    <Part title={days.length > 1 ? 'Day by day' : 'The day'} more="Full schedule" href="/schedule">
      <View style={[s.days, wide && s.daysWide]}>
        {days.map((day) => {
          const all = view.sessions.filter((x) => dayKey(x.startsAt, label.zone) === day && x.status !== 'cancelled');
          const main = all.filter((x) => x.typeId && keynotes.has(x.typeId));
          const list = (main.length ? main : all).slice(0, 5);
          return (
            <View key={day} style={[s.dayBox, wide && s.dayBoxWide]}>
              <View style={s.dayTop}>
                <T accessibilityRole="header" aria-level={3} weight="bold" size={20}>{dayName(day)}</T>
                {all.length > 0 && <T size={14} color={C.soft}>{`${plural(all.length, 'session')}, ${clock(Math.min(...all.map((x) => x.startsAt)), label.zone)} to ${clock(Math.max(...all.map((x) => x.endsAt)), label.zone)}`}</T>}
              </View>
              {list.map((x) => (
                <Go key={x.id} href={`/sessions/${x.id}`} style={s.high} look="link">
                  <T weight="bold" size={14} style={s.highTime}>{clock(x.startsAt, label.zone)}</T>
                  <View style={[s.highBar, { backgroundColor: label.color(x) }]} />
                  <View style={s.grow}>
                    <T {...ui('title')} weight="semi" size={16} style={s.highTitle}>{x.title}</T>
                    <T size={14} color={C.soft}>{[label.venue(x) || NO_VENUE, label.people(x).length > 0 && (label.people(x).length > 2 ? plural(label.people(x).length, 'speaker') : label.people(x).map(fullName).join(' and '))].filter(Boolean).join('  ·  ')}</T>
                  </View>
                </Go>
              ))}
              <Pressable accessibilityRole="button" onPress={() => open({ date: day })} {...ui('press')} style={s.dayMore}><T size={15} weight="semi" color={C.link}>{`All of ${weekday(day)}`}</T><Icon name="right" size={16} color={C.link} /></Pressable>
            </View>
          );
        })}
      </View>
    </Part>
  );
}

function Types() {
  const view = useEvent();
  const wide = useWide();
  const open = useOpenSchedule();
  const types = view.types.map((t) => ({ ...t, count: view.sessions.filter((x) => x.typeId === t.id).length })).filter((t) => t.count > 0);
  if (types.length < 2) return null;
  return (
    <Part title="Find your kind of session">
      <View style={s.types}>
        {types.map((t) => (
          <Pressable key={t.id} accessibilityRole="button" onPress={() => open({ type: t.id })} {...ui('lift')} style={[s.typeBox, { flexBasis: wide ? 300 : 150 }]}>
            <View style={[s.typeBar, { backgroundColor: t.color }]} />
            <View style={s.typeText}><T {...ui('title')} weight="semi" size={17}>{t.name}</T><T size={14} color={C.soft}>{plural(t.count, 'session')}</T></View>
          </Pressable>
        ))}
      </View>
    </Part>
  );
}

function Sponsors() {
  const { sponsors } = useEvent();
  const wide = useWide();
  if (sponsors.length === 0) return null;
  const size = { Platinum: wide ? 28 : 22, Gold: wide ? 20 : 18, Silver: 16, Bronze: 15 };
  return (
    <Part title="With thanks to our sponsors" more="All sponsors" href="/directory/sponsors">
      {(['Platinum', 'Gold', 'Silver', 'Bronze'] as const).map((tier) => {
        const list = sponsors.filter((x) => x.tier === tier);
        return list.length > 0 && (
          <View key={tier} style={[s.tier, wide && s.tierWide]}>
            <T size={14} weight="semi" color={C.soft} style={s.tierName}>{tier}</T>
            <View style={s.tierList}>{list.map((x) => <Go key={x.id} href={`/org/${x.id}`} look="link" style={s.sponsor}><T {...ui('title')} weight="bold" size={size[tier]} style={s.sponsorName}>{x.name}</T></Go>)}</View>
          </View>
        );
      })}
    </Part>
  );
}

function Attendees() {
  const users = useEvent().users.filter((u) => !u.isPrivate);
  if (users.length === 0) return null;
  return (
    <Part title="Recently active attendees" more="All attendees" href="/directory/attendees">
      <View style={s.faces}>{users.slice(0, 12).map((u) => <Go key={u.id} href={`/attendee/${u.id}`} label={u.name}><Avatar name={u.name} size={56} /></Go>)}</View>
    </Part>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  pad: { paddingHorizontal: 16 },
  padWide: { paddingHorizontal: 24 },
  intro: { paddingTop: 28, paddingBottom: 36, gap: 28 },
  introWide: { flexDirection: 'row', gap: 56, paddingTop: 44, paddingBottom: 52 },
  lead: { gap: 10 },
  name: { letterSpacing: -1, lineHeight: undefined },
  about: { maxWidth: 600, marginTop: 4, lineHeight: 29 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  facts: { gap: 16 },
  factsWide: { width: 372, borderLeftWidth: 1, borderLeftColor: C.line, paddingLeft: 40 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  factIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.lilac, alignItems: 'center', justifyContent: 'center' },
  factTitle: { lineHeight: 24 },
  numbers: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: C.line, paddingTop: 16, marginTop: 4 },
  number: { minWidth: 44, minHeight: 44 },
  digits: { letterSpacing: -0.8 },
  verse: { backgroundColor: C.slate, alignItems: 'center', gap: 20, paddingHorizontal: 24, paddingVertical: 44 },
  verseWide: { paddingVertical: 60 },
  verseLines: { gap: 8 },
  verseText: { maxWidth: 860, textAlign: 'center' },
  none: { paddingVertical: 56, gap: 6 },
  part: { paddingTop: 48, paddingBottom: 8, gap: 18 },
  partTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16 },
  partTitle: { letterSpacing: -0.5 },
  more: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  days: { gap: 20 },
  daysWide: { flexDirection: 'row', flexWrap: 'wrap', gap: 24 },
  dayBox: { borderWidth: 1, borderColor: C.line, borderRadius: 8, overflow: 'hidden' },
  dayBoxWide: { flexGrow: 1, flexBasis: 440 },
  dayTop: { backgroundColor: C.wash, paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line },
  high: { flexDirection: 'row', gap: 12, paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#EEEEF1' },
  highTime: { width: 62, lineHeight: 22 },
  highBar: { width: 5, borderRadius: 3, alignSelf: 'stretch' },
  highTitle: { lineHeight: 22 },
  dayMore: { minHeight: 50, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 'auto' },
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  typeBox: { flexGrow: 1, flexDirection: 'row', borderWidth: 1, borderColor: C.line, borderRadius: 8, overflow: 'hidden', minHeight: 72 },
  typeBar: { width: 14 },
  typeText: { flex: 1, paddingHorizontal: 14, paddingVertical: 10, justifyContent: 'center' },
  tier: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 12 },
  tierWide: { flexDirection: 'row', alignItems: 'center' },
  tierName: { width: 130 },
  tierList: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: 36 },
  sponsor: { minWidth: 44, minHeight: 44, justifyContent: 'center' },
  sponsorName: { letterSpacing: -0.3, lineHeight: undefined },
  faces: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 56 },
});
