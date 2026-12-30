import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Frame } from '@/components/frame';
import { Avatar, Button, Empty, Field, T } from '@/components/ui';
import { C, ui } from '@/design';
import { save } from '@/lib/demo-api';
import { myself, useEvent, useStore } from '@/lib/store';

export default function EditProfile() {
  return <Frame title="Edit profile">{() => <Body />}</Frame>;
}

function Body() {
  const me = myself(useEvent());
  const { reload, setBox } = useStore();
  const [form, setForm] = useState(me);
  const [saving, setSaving] = useState(false);
  if (!form) return <Empty icon="person" title="There is no profile to edit" />;
  async function send() {
    if (!form) return;
    const { id, ...data } = form;
    if (!data.name.trim()) return setBox({ title: 'Add your name', body: 'Your profile needs a name.' });
    setSaving(true);
    const result = await save('PUT', `/me/${id}`, data);
    setSaving(false);
    if (result.ok) await reload();
    setBox(result.ok ? { title: 'Profile saved' } : { title: 'Not saved', body: 'Please try again.' });
  }
  return (
    <View style={s.form}>
      <View style={s.top}><Avatar name={form.name || '?'} size={72} /><View style={s.grow}><T accessibilityRole="header" aria-level={1} weight="bold" size={28}>Edit profile</T></View></View>
      {([['name', 'Name'], ['title', 'Title'], ['website', 'Website'], ['about', 'About me']] as const).map(([key, label]) => (
        <View key={key} style={s.field}><T size={14} weight="semi">{label}</T><Field label={label} multiline={key === 'about'} value={form[key]} onChangeText={(v) => setForm({ ...form, [key]: v })} /></View>
      ))}
      <View style={s.field}>
        <T size={14} weight="semi">Who can see you</T>
        {[true, false].map((isPrivate) => {
          const on = form.isPrivate === isPrivate;
          return (
            <Pressable key={String(isPrivate)} accessibilityRole="radio" aria-checked={on} onPress={() => setForm({ ...form, isPrivate })} {...ui('press')} style={[s.choice, on && s.on]}>
              <View style={[s.ring, on && s.ringOn]}>{on && <View style={s.dot} />}</View>
              <View style={s.grow}><T weight="semi">{isPrivate ? 'Private' : 'Shared'}</T><T size={14} color={C.soft}>{isPrivate ? 'Only you can see your profile.' : 'Other attendees can find your profile.'}</T></View>
            </Pressable>
          );
        })}
      </View>
      <Button title={saving ? 'Saving...' : 'Save'} disabled={saving} onPress={send} />
    </View>
  );
}
const s = StyleSheet.create({
  form: { maxWidth: 560, gap: 18 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  grow: { flex: 1, minWidth: 0 },
  field: { gap: 6 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderColor: '#B9B9C1', borderRadius: 8, padding: 14 },
  on: { borderColor: C.purple, backgroundColor: C.lilac },
  ring: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.edge, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  ringOn: { borderColor: C.purple },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.purple },
});
