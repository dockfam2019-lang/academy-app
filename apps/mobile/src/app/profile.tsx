import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Frame } from '@/components/frame';
import { Button, Field, H, T } from '@/components/ui';
import { C } from '@/design';
import { save } from '@/lib/demo-api';
import { myself, useEvent, useStore } from '@/lib/store';

export default function EditProfile() {
  return <Frame>{() => <Body />}</Frame>;
}
function Body() {
  const me = myself(useEvent());
  const { reload, setBox } = useStore();
  const [form, setForm] = useState(me);
  const [saving, setSaving] = useState(false);
  if (!form) return <H>There is no profile to edit</H>;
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
      <H>Edit profile</H>
      {([['name', 'Name'], ['title', 'Title'], ['website', 'Website'], ['about', 'About me']] as const).map(([key, label]) => (
        <View key={key}><T size={14} weight="semi">{label}</T><Field label={label} multiline={key === 'about'} value={form[key]} onChangeText={(v) => setForm({ ...form, [key]: v })} /></View>
      ))}
      <H size={18}>Privacy</H>
      {[true, false].map((isPrivate) => (
        <Pressable key={String(isPrivate)} accessibilityRole="radio" aria-checked={form.isPrivate === isPrivate} onPress={() => setForm({ ...form, isPrivate })} style={[s.choice, form.isPrivate === isPrivate && s.on]}>
          <T weight="semi">{isPrivate ? 'Private' : 'Shared'}</T><T size={14} color={C.soft}>{isPrivate ? 'Only you can see your profile.' : 'Other attendees can find your profile.'}</T>
        </Pressable>
      ))}
      <Button title={saving ? 'Saving...' : 'Save'} disabled={saving} onPress={send} />
    </View>
  );
}
const s = StyleSheet.create({ form: { maxWidth: 520, gap: 14 }, choice: { borderWidth: 1, borderColor: C.edge, borderRadius: 6, padding: 12 }, on: { backgroundColor: C.fill, borderColor: C.ink } });
