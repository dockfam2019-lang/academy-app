// The schedule's filters: the panel itself, and a chip for each one that is on.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Icon, SearchField, Select, T } from '@/components/ui';
import { C, ui } from '@/design';
import { dayName } from '@/lib/format';
import { daysOf, type Filters as Values, NO_FILTERS, taken, useEvent, useStore } from '@/lib/store';

/** The filters that are on, in words, and what to change to turn each one off. */
export function useActive() {
  const view = useEvent();
  const { filters: f } = useStore();
  const list: [text: string, off: Partial<Values>][] = [];
  if (f.search.trim()) list.push([`"${f.search.trim()}"`, { search: '' }]);
  if (f.date) list.push([dayName(f.date), { date: '' }]);
  if (f.type) list.push([view.types.find((t) => t.id === f.type)?.name ?? 'Type', { type: '', subtype: '' }]);
  if (f.subtype) list.push([f.subtype, { subtype: '' }]);
  if (f.venue) list.push([view.venues.find((v) => v.id === f.venue)?.name ?? 'Venue', { venue: '' }]);
  if (f.audience) list.push([`Audience: ${f.audience}`, { audience: '' }]);
  if (f.subject) list.push([`Subject: ${f.subject}`, { subject: '' }]);
  if (f.popular) list.push(['Popular', { popular: false }]);
  return list;
}

export function Chips() {
  const { filters, setFilters } = useStore();
  const active = useActive();
  if (active.length === 0) return null;
  return (
    <View style={s.chips} {...ui('noprint')}>
      {active.map(([text, off]) => (
        <Pressable key={text} accessibilityRole="button" accessibilityLabel={`Remove filter: ${text}`} onPress={() => setFilters(off)} style={s.chipHit}>
          <View style={s.chip} {...ui('press')}><T size={13} weight="semi" color={C.purple} numberOfLines={1} style={s.chipText}>{text}</T><Icon name="close" size={14} color={C.purple} /></View>
        </Pressable>
      ))}
      <Pressable accessibilityRole="button" onPress={() => setFilters({ ...NO_FILTERS, mine: filters.mine })} style={s.chipHit}><T size={13} weight="semi" color={C.link} {...ui('text')}>Clear all</T></Pressable>
    </View>
  );
}

export function Filters() {
  const view = useEvent();
  const { filters: f, setFilters } = useStore();
  const [open, setOpen] = useState(f.type);
  const active = useActive().length > 0;
  const words = (key: 'audience' | 'subject') => [...new Set(view.sessions.flatMap((x) => x[key]))].sort().map((v) => ({ value: v, label: v }));
  const [days, audiences, subjects] = [daysOf(view), words('audience'), words('subject')];
  const popular = view.sessions.some((x) => taken(x) > 0);
  const count = (id: string) => view.sessions.filter((x) => x.typeId === id).length;
  const types = view.types.filter((t) => count(t.id) > 0);
  return (
    <View style={s.box}>
      <SearchField label="Search schedule or people" placeholder="Schedule or people" value={f.search} onChangeText={(search) => setFilters({ search })} />
      {types.length > 0 && <T weight="semi" size={14} style={s.head}>Type</T>}
      {types.map((t) => {
        const on = f.type === t.id;
        return (
          <View key={t.id}>
            <Pressable accessibilityRole="button" aria-pressed={on} {...ui('press')} style={[s.type, on && s.on]}
              onPress={() => { setOpen(on ? '' : t.id); setFilters({ type: on ? '' : t.id, subtype: '' }); }}>
              <View style={[s.dot, { backgroundColor: t.color }]}>{on && <Icon name="check" size={14} color={C.ink} />}</View>
              <T size={15} weight={on ? 'semi' : 'text'} style={s.grow}>{t.name}</T>
              <T size={13} color={C.soft}>{count(t.id)}</T>
            </Pressable>
            {open === t.id && t.subtypes.map((name) => (
              <Pressable key={name} accessibilityRole="button" aria-pressed={f.subtype === name} {...ui('press')} style={[s.type, s.sub, f.subtype === name && s.on]} onPress={() => setFilters({ subtype: f.subtype === name ? '' : name })}>
                <T size={14} weight={f.subtype === name ? 'semi' : 'text'}>{name}</T>
              </Pressable>
            ))}
          </View>
        );
      })}
      <T weight="semi" size={14} style={s.head}>When and where</T>
      {days.length > 1 && <Select label="Date" any="All dates" value={f.date} options={days.map((d) => ({ value: d, label: dayName(d) }))} onChange={(date) => setFilters({ date })} />}
      <Select label="Venue" any="All venues" value={f.venue} options={view.venues.map((v) => ({ value: v.id, label: v.name }))} onChange={(venue) => setFilters({ venue })} />
      {(audiences.length > 0 || subjects.length > 0) && <T weight="semi" size={14} style={s.head}>Who it is for</T>}
      {audiences.length > 0 && <Select label="Audience" any="All audiences" value={f.audience} options={audiences} onChange={(audience) => setFilters({ audience })} />}
      {subjects.length > 0 && <Select label="Subject" any="All subjects" value={f.subject} options={subjects} onChange={(subject) => setFilters({ subject })} />}
      {(popular || f.popular) && (
        <Pressable accessibilityRole="checkbox" aria-checked={f.popular} onPress={() => setFilters({ popular: !f.popular })} {...ui('press')} style={[s.type, f.popular && s.on]}>
          <View style={[s.check, f.popular && s.checkOn]}>{f.popular && <Icon name="check" size={14} color={C.white} />}</View>
          <T size={15}>Popular (has sign-ups)</T>
        </Pressable>
      )}
      {active && <Button quiet title="Clear filters" onPress={() => { setOpen(''); setFilters({ ...NO_FILTERS, mine: f.mine }); }} />}
    </View>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, alignItems: 'center', marginTop: 4 },
  chipHit: { minHeight: 44, justifyContent: 'center', maxWidth: '100%' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 32, borderRadius: 16, paddingHorizontal: 12, backgroundColor: C.lilac },
  chipText: { flexShrink: 1 },
  box: { gap: 6 },
  head: { marginTop: 12, marginBottom: 2 },
  type: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, borderRadius: 6 },
  sub: { marginLeft: 26, minHeight: 44 },
  on: { backgroundColor: C.lilac },
  dot: { width: 20, height: 20, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  check: { width: 20, height: 20, borderRadius: 4, borderWidth: 1.5, borderColor: C.edge, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: C.purple, borderColor: C.purple },
  grow: { flex: 1 },
});
