import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Field, Select, T } from '@/components/ui';
import { C } from '@/design';
import { dayName } from '@/lib/format';
import { daysOf, NO_FILTERS, useEvent, useStore } from '@/lib/store';

export function Filters() {
  const view = useEvent();
  const { filters: f, setFilters } = useStore();
  const [open, setOpen] = useState(f.type);
  const words = (key: 'audience' | 'subject') => [...new Set(view.sessions.flatMap((s) => s[key]))].sort().map((v) => ({ value: v, label: v }));
  const { mine: _mine, ...used } = f;
  const any = Object.values(used).some(Boolean);
  return (
    <View style={s.box}>
      <Field label="Search schedule or people" placeholder="Schedule or people" value={f.search} onChangeText={(search) => setFilters({ search })} />
      <Select label="Date" any="All dates" value={f.date} options={daysOf(view).map((d) => ({ value: d, label: dayName(d) }))} onChange={(date) => setFilters({ date })} />
      <Select label="Venue" any="All venues" value={f.venue} options={view.venues.map((v) => ({ value: v.id, label: v.name }))} onChange={(venue) => setFilters({ venue })} />
      <Select label="Audience" any="All audiences" value={f.audience} options={words('audience')} onChange={(audience) => setFilters({ audience })} />
      <Select label="Subject" any="All subjects" value={f.subject} options={words('subject')} onChange={(subject) => setFilters({ subject })} />
      <Pressable accessibilityRole="button" aria-pressed={f.popular} onPress={() => setFilters({ popular: !f.popular })} style={[s.type, s.popular, f.popular && s.on]}>
        <T size={14} weight="semi">Popular (has sign-ups)</T>
      </Pressable>
      <T weight="semi" size={15} style={s.head}>Type</T>
      {view.types.map((t) => (
        <View key={t.id}>
          <Pressable accessibilityRole="button" aria-pressed={f.type === t.id} style={[s.type, f.type === t.id && s.on]}
            onPress={() => { const same = f.type === t.id; setOpen(same ? '' : t.id); setFilters({ type: same ? '' : t.id, subtype: '' }); }}>
            <View style={[s.dot, { backgroundColor: t.color }]} />
            <T size={14} style={s.grow}>{t.name}</T>
            <T size={13} color={C.soft}>{view.sessions.filter((x) => x.typeId === t.id).length}</T>
          </Pressable>
          {open === t.id && t.subtypes.map((name) => (
            <Pressable key={name} accessibilityRole="button" aria-pressed={f.subtype === name} style={[s.type, s.sub, f.subtype === name && s.on]} onPress={() => setFilters({ subtype: f.subtype === name ? '' : name })}>
              <T size={14}>{name}</T>
            </Pressable>
          ))}
        </View>
      ))}
      {any && <Button quiet title="Clear filters" onPress={() => { setOpen(''); setFilters({ ...NO_FILTERS, mine: f.mine }); }} />}
    </View>
  );
}

const s = StyleSheet.create({
  box: { gap: 8 },
  head: { marginTop: 10 },
  type: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, borderRadius: 6 },
  popular: { borderWidth: 1, borderColor: C.edge },
  sub: { marginLeft: 24 },
  on: { backgroundColor: C.fill },
  dot: { width: 16, height: 16, borderRadius: 4 },
  grow: { flex: 1 },
});
