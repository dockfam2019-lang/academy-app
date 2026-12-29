import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Frame } from '@/components/frame';
import { A, Button, Field, Go, H, Select, T } from '@/components/ui';
import { C } from '@/design';
import { loadMessages, type Message, save, type Saved } from '@/lib/demo-api';
import { fieldsOf, type Form, fromCsv, fromForm, itemsOf, type Kind, KINDS, newId, toCsv, toForm } from '@/lib/records';
import { fullName, useEvent, useStore } from '@/lib/store';

const WHY: Record<string, string> = {
  BELOW_CONFIRMED: 'More people than that already have a seat.', ALREADY_CANCELLED: 'A cancelled session cannot be opened again. Make a new one.',
  IN_USE: 'Something still uses this. For a session with sign-ups, set its status to cancelled.', NOT_FOUND: 'Editing is switched off here.', NO_ANSWER: 'We did not get an answer. Check your connection and try again.',
};
const explain = (r: Extract<Saved, { ok: false }>) => WHY[r.error] ?? (r.fields?.length ? `Check: ${r.fields.join(', ')}.` : 'Please try again.');

export default function Organize() {
  const { kind, id } = useLocalSearchParams<{ kind?: string; id?: string }>();
  const known = kind && kind in KINDS ? (kind as Kind) : null;
  return <Frame>{() => (!known ? <Home /> : id ? <Edit key={`${known}${id}`} kind={known} id={id} /> : <List key={known} kind={known} />)}</Frame>;
}

function Home() {
  const view = useEvent();
  const [messages, setMessages] = useState<Message[] | null>(null);
  useEffect(() => { let on = true; loadMessages().then((m) => on && setMessages(m)); return () => { on = false; }; }, []);
  return (
    <View>
      <H>Organizer pages</H>
      <T color={C.soft} style={s.gap}>Change anything here and it shows on the site right away. Once sign-in is built, only organizers will see this.</T>
      {(Object.keys(KINDS) as Kind[]).map((k) => (
        <Go key={k} href={k === 'event' ? `/organize?kind=event&id=${view.event.id}` : `/organize?kind=${k}`} style={s.row}>
          <T weight="semi" size={17} color={C.link}>{KINDS[k].many}</T>{k !== 'event' && <T color={C.soft}>{itemsOf(k, view).length}</T>}
        </Go>
      ))}
      <View style={s.part}>
        <H size={18}>Messages to the event planner</H>
        {messages?.length === 0 && <T color={C.soft}>No messages yet.</T>}
        {messages?.map((m) => <View key={m.id} style={s.message}><T weight="semi">{m.name}{m.reply ? ` (${m.reply})` : ''}</T><T>{m.text}</T></View>)}
      </View>
    </View>
  );
}

function List({ kind }: { kind: Kind }) {
  const view = useEvent();
  const { reload, setBox } = useStore();
  const [search, setSearch] = useState('');
  const [working, setWorking] = useState('');
  const all = itemsOf(kind, view);
  const list = all.filter((x) => `${x.name} ${x.note}`.toLowerCase().includes(search.trim().toLowerCase()));

  function download() {
    const keys = fieldsOf(kind, view).map((f) => f.key);
    const rows = all.map((x) => { const form = toForm(kind, x.id, view); return [x.id, ...keys.map((k) => form[k] ?? '')]; });
    const url = URL.createObjectURL(new Blob([`﻿${toCsv([['id', ...keys], ...rows])}`], { type: 'text/csv' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: `${kind}s.csv` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function upload() {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.csv,text/csv' });
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      // Check every row first, so a mistake in row 50 does not leave half a file saved.
      const rows = fromCsv(await file.text()).map((form, i) => ({ row: i + 2, id: form.id || newId(form.title || form.name || ''), made: fromForm(kind, form, view) }));
      const wrong = rows.flatMap((r) => ('problem' in r.made ? [`Row ${r.row}: ${r.made.problem}`] : []));
      if (rows.length === 0 || wrong.length) return setBox({ title: 'Nothing was imported', body: rows.length ? wrong.slice(0, 5).join('\n') : 'The file has no rows.' });
      let done = 0;
      for (const r of rows) {
        setWorking(`Saving ${done + 1} of ${rows.length}`);
        const result = 'data' in r.made ? await save('PUT', `/admin/${kind}/${r.id}`, r.made.data) : null;
        if (result && !result.ok) { setWorking(''); await reload(); return setBox({ title: `Stopped at row ${r.row}`, body: `${done} rows were saved. ${explain(result)}` }); }
        done += 1;
      }
      setWorking('');
      await reload();
      setBox({ title: 'Import finished', body: `${done} rows were saved.` });
    };
    input.click();
  }
  return (
    <View>
      <A href="/organize">Organizer pages</A>
      <H>{KINDS[kind].many}</H>
      <View style={s.tools}>
        <Go href={`/organize?kind=${kind}&id=new`} style={s.add}><T weight="semi" size={15} color={C.white}>{`Add a ${KINDS[kind].one}`}</T></Go>
        {Platform.OS === 'web' && <><Button quiet title="Download CSV" onPress={download} /><Button quiet title={working || 'Import CSV'} disabled={working !== ''} onPress={upload} /></>}
      </View>
      {all.length > 12 && <Field label="Find" placeholder="Find" value={search} onChangeText={setSearch} style={s.find} />}
      {list.map((x) => <Go key={x.id} href={`/organize?kind=${kind}&id=${x.id}`} style={s.item}><T weight="semi" color={C.link}>{x.name}</T>{x.note !== '' && <T size={14} color={C.soft}>{x.note}</T>}</Go>)}
    </View>
  );
}

function Edit({ kind, id }: { kind: Kind; id: string }) {
  const view = useEvent();
  const router = useRouter();
  const { reload, setBox } = useStore();
  const isNew = id === 'new';
  const [form, setForm] = useState<Form>(() => toForm(kind, id, view));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const back = kind === 'event' ? '/organize' : (`/organize?kind=${kind}` as const);
  const set = (key: string, value: string) => setForm((now) => ({ ...now, [key]: value }));

  async function send() {
    const made = fromForm(kind, form, view);
    if ('problem' in made) return setProblem(made.problem);
    setSaving(true);
    setProblem('');
    const result = await save('PUT', `/admin/${kind}/${isNew ? newId(form.title || form.name || '') : id}`, made.data);
    setSaving(false);
    if (!result.ok) return setProblem(explain(result));
    await reload();
    router.push(back);
    if (result.clashes) setBox({ title: 'Saved, with a time clash', body: `${result.clashes} ${result.clashes === 1 ? 'person now has' : 'people now have'} two sessions at the same time.` });
  }
  const remove = () => setBox({
    title: `Delete this ${KINDS[kind].one}?`, body: 'This cannot be undone.', yes: 'Delete',
    onYes: async () => {
      const result = await save('DELETE', `/admin/${kind}/${id}`);
      if (!result.ok) return setProblem(explain(result));
      await reload();
      router.push(back);
    },
  });

  return (
    <View style={s.form}>
      <A href={back}>{kind === 'event' ? 'Organizer pages' : KINDS[kind].many}</A>
      <H>{isNew ? `Add a ${KINDS[kind].one}` : kind === 'event' ? 'Event details' : `Edit ${KINDS[kind].one}`}</H>
      {fieldsOf(kind, view).map((f) => (
        <View key={f.key} style={s.field}>
          <T size={14} weight="semi">{f.label}</T>
          {f.kind === 'people' ? <PeoplePicker value={form[f.key] ?? ''} onChange={(v) => set(f.key, v)} />
            : f.options ? <Select label={f.label} value={form[f.key] ?? f.options[0]} options={f.options.map((o) => ({ value: o, label: o ? o[0].toUpperCase() + o.slice(1) : 'None' }))} onChange={(v) => set(f.key, v)} />
            : <Field label={f.label} multiline={f.kind === 'long'} placeholder={f.hint} value={form[f.key] ?? ''} onChangeText={(v) => set(f.key, v)} />}
        </View>
      ))}
      {problem !== '' && <T color={C.bad} weight="semi" accessibilityRole="alert">{problem}</T>}
      <View style={s.tools}>
        <Button title={saving ? 'Saving...' : 'Save'} disabled={saving} onPress={send} />
        {!isNew && kind !== 'event' && <Button bad title="Delete" disabled={saving} onPress={remove} />}
      </View>
    </View>
  );
}

function PeoplePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { people } = useEvent();
  const [search, setSearch] = useState('');
  const picked = value.split(';').map((x) => x.trim()).filter(Boolean);
  const idOf = (entry: string) => entry.split(' ')[0];
  const words = search.trim().toLowerCase();
  const found = words ? people.filter((p) => fullName(p).toLowerCase().includes(words) && !picked.some((e) => idOf(e) === p.id)).slice(0, 6) : [];
  const roles = ['speaker', 'moderator', 'artist'];
  const roleOf = (entry: string) => entry.match(/\((\w+)\)$/)?.[1] ?? 'speaker';
  return (
    <View style={s.people}>
      {picked.map((entry) => {
        const p = people.find((x) => x.id === idOf(entry));
        const next = roles[(roles.indexOf(roleOf(entry)) + 1) % roles.length];
        return (
          <View key={entry} style={s.person}>
            <T size={15} style={s.grow}>{p ? fullName(p) : entry}</T>
            <Pressable accessibilityRole="button" accessibilityLabel={`Change role, now ${roleOf(entry)}`} onPress={() => onChange(picked.map((e) => (e === entry ? `${idOf(e)} (${next})` : e)).join('; '))} style={s.small}><T size={14} color={C.link}>{roleOf(entry)}</T></Pressable>
            <Pressable accessibilityRole="button" onPress={() => onChange(picked.filter((e) => e !== entry).join('; '))} style={s.small}><T size={14} color={C.bad}>Remove</T></Pressable>
          </View>
        );
      })}
      <Field label="Add a person" placeholder="Type a name to add someone" value={search} onChangeText={setSearch} />
      {found.map((p) => <Pressable key={p.id} accessibilityRole="button" onPress={() => { onChange([...picked, p.id].join('; ')); setSearch(''); }} style={s.small}><T size={15} color={C.link}>{`Add ${fullName(p)}`}</T></Pressable>)}
    </View>
  );
}

const s = StyleSheet.create({
  gap: { marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 52, borderBottomWidth: 1, borderBottomColor: C.line },
  part: { marginTop: 32 },
  message: { borderBottomWidth: 1, borderBottomColor: C.line, paddingVertical: 12 },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  add: { backgroundColor: C.purple, borderRadius: 6, minHeight: 44, paddingHorizontal: 18, justifyContent: 'center' },
  find: { maxWidth: 320, marginBottom: 12 },
  item: { minHeight: 52, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: '#EEEEEE', paddingVertical: 8 },
  form: { maxWidth: 640, gap: 14 },
  field: { gap: 4 },
  people: { gap: 6 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 1, borderBottomColor: '#EEEEEE' },
  grow: { flex: 1 },
  small: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
});
