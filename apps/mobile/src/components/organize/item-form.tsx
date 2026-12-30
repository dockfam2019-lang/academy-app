// The form for a person, venue, type, sponsor or exhibitor, and for the event itself.
import { type ReactNode, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { C, useWide } from '@/design';
import { EVENT_PARTS, type FieldInfo, fieldsOf, type Form, fromForm, KINDS, type ListKind, newId, splitList, toForm } from '@/lib/records';
import { useEvent } from '@/lib/store';

import { Btn, Choice, DateInput, Head, Icon, IconBtn, inkOn, Input, Note, Pick, Press, Row, Toggle, Txt, W } from './kit';
import { TagBox } from './suggest';
import { explain, useDraft, useSaver, useSplit, useWork } from './work';

const COLORS = ['#B7CDFF', '#9EDF7D', '#44F4C4', '#FFBC57', '#EFC8FE', '#F3827F', '#8FD8F5', '#F7E06B', '#F5A9C9', '#C9B79C', '#A9B4F5', '#C4CCD4'];
const ZONES = [
  { value: 'America/New_York', label: 'Eastern' }, { value: 'America/Chicago', label: 'Central' }, { value: 'America/Denver', label: 'Mountain' },
  { value: 'America/Phoenix', label: 'Mountain, no daylight saving (Arizona)' }, { value: 'America/Los_Angeles', label: 'Pacific' }, { value: 'America/Anchorage', label: 'Alaska' }, { value: 'Pacific/Honolulu', label: 'Hawaii' },
];

/** The short name of a zone on a date, such as MDT in summer and MST in winter. */
function shortZone(zone: string, day: string) {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' }).formatToParts(Date.parse(`${day}T12:00:00Z`)).find((p) => p.type === 'timeZoneName')?.value ?? '';
  } catch { return ''; }
}

function FieldBox({ field, form, set, wrong, first, onEnter }: { field: FieldInfo; form: Form; set: (change: Form) => void; wrong?: string; first?: boolean; onEnter?: () => void }) {
  const value = form[field.key] ?? '';
  const change = (v: string) => set({ [field.key]: v });
  let box: ReactNode;
  switch (field.kind) {
    case 'yesno': return <Toggle label={field.label} note={field.hint} value={value === 'yes'} onChange={(v) => change(v ? 'yes' : 'no')} />;
    case 'pick': box = <Choice label={field.label} value={value} onChange={change} options={field.options!.map((o) => ({ value: o, label: o === 'speaker' ? 'Speakers' : o === 'artist' ? 'Artists' : o }))} />; break;
    case 'tags': box = <TagBox label={field.label} value={splitList(value)} known={[]} onChange={(v) => change(v.join('; '))} placeholder="Add a subtype" />; break;
    case 'date': box = <DateInput label={field.label} value={value} onChange={change} min={field.key === 'endsOn' ? form.startsOn : undefined} />; break;
    case 'zone': box = <Pick label={field.label} value={value} onChange={(v) => set({ timeZone: v, zoneLabel: shortZone(v, form.startsOn) })} options={ZONES.some((z) => z.value === value) ? ZONES : [{ value, label: value }, ...ZONES]} />; break;
    case 'color': box = (
      <View style={s.colors}>
        {COLORS.map((c) => <Press key={c} accessibilityRole="radio" accessibilityLabel={`Color ${c}`} aria-checked={c.toLowerCase() === value.toLowerCase()} onPress={() => change(c)} style={[s.swatch, { backgroundColor: c }, c.toLowerCase() === value.toLowerCase() && s.swatchOn]}>{c.toLowerCase() === value.toLowerCase() && <Icon name="check" color={inkOn(c)} />}</Press>)}
        <Input label="Color code" value={value} onChangeText={change} problem={Boolean(wrong)} style={s.code} />
      </View>
    ); break;
    default: box = <Input label={field.label} multiline={field.kind === 'long'} autoFocus={first} placeholder={field.hint} value={value} onChangeText={change} problem={Boolean(wrong)} onSubmitEditing={onEnter} />;
  }
  return <Row label={field.label} problem={wrong}>{box}</Row>;
}

export function ItemForm({ kind, id, onClose }: { kind: ListKind; id: string; onClose: () => void }) {
  const view = useEvent();
  const split = useSplit();
  const wide = useWide();
  const { say, go } = useWork();
  const { put, reload, remove } = useSaver();
  const isNew = id === 'new';
  const [saveId, setSaveId] = useState(() => (isNew ? newId(kind) : id)); // one id per form, so saving again never adds a second one
  const { draft, set, reset, markSaved, restored } = useDraft<Form>(`${kind}:${id}`, () => toForm(kind, id, view));
  const [saving, setSaving] = useState('');
  const [problem, setProblem] = useState<{ text: string; field?: string } | null>(null);
  const [round, setRound] = useState(0);
  const { one } = KINDS[kind];

  async function send(another: boolean) {
    if (saving) return;
    const made = fromForm(kind, draft, view);
    if ('problem' in made) return setProblem({ text: made.problem, field: made.field });
    setProblem(null);
    setSaving(another ? 'another' : 'save');
    const result = await put(kind, saveId, made.data);
    if (!result.ok) { setSaving(''); return setProblem({ text: explain(result) }); }
    say(isNew ? `${draft.name.trim()} added` : 'Saved');
    if (another) {
      // The next sponsor is often in the same tier, the next person often from the same place.
      const keep = { person: ['kind', 'organization'], sponsor: ['tier'] }[kind as string] ?? [];
      reset({ ...toForm(kind, 'new', view), ...Object.fromEntries(keep.map((key) => [key, draft[key] ?? ''])) });
      setSaveId(newId(kind));
      setRound((n) => n + 1);
      setSaving('');
      await reload();
      return;
    }
    await reload();
    const clean = markSaved(draft);
    setSaving('');
    if (clean && (isNew || !split)) onClose();
  }

  return (
    <View style={s.form}>
      <View style={[s.top, !wide && s.topLow]}>
        {!split && <IconBtn icon="left" label="Back to the list" onPress={onClose} />}
        <Txt size={17} weight="bold" accessibilityRole="header" style={s.grow}>{isNew ? `New ${one}` : `Edit ${one}`}</Txt>
        {!isNew && <IconBtn icon="trash" label={`Delete this ${one}`} color={W.bad} over={{ backgroundColor: W.badWash }} onPress={() => remove(kind, id, draft.name, () => { reset(draft); onClose(); }, (text) => setProblem({ text }))} />}
        {split && <IconBtn icon="close" label="Close" onPress={onClose} />}
      </View>
      <ScrollView key={round} style={s.grow} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        {restored && <Note tone="calm" icon="clock">You left this form before saving. What you typed is still here.</Note>}
        {fieldsOf(kind).map((f) => <FieldBox key={f.key} field={f} form={draft} first={isNew && f.key === 'name'} wrong={problem?.field === f.key ? problem.text : undefined} set={(c) => { set(c); setProblem(null); }} onEnter={() => send(isNew)} />)}
        {isNew && (kind === 'venue' || kind === 'person') && (
          <Press onPress={() => go({ kind: 'import', show: kind, from: 'names' })} over={{ backgroundColor: W.hover }} style={s.many}>
            <View style={s.grow}><Txt weight="semi" color={W.purple}>Add many at once</Txt><Txt size={13} color={W.soft}>Paste a list with one name on each line.</Txt></View><Icon name="right" color={W.purple} />
          </Press>
        )}
      </ScrollView>
      <View style={[s.foot, !wide && s.footLow]}>
        {problem && <Note tone="bad">{problem.text}</Note>}
        <View style={s.buttons}>
          {isNew
            ? <><Btn title="Save and add another" look="main" busy={saving === 'another'} disabled={saving !== ''} onPress={() => send(true)} grow={!wide} /><Btn title="Save" busy={saving === 'save'} disabled={saving !== ''} onPress={() => send(false)} /></>
            : <Btn title="Save changes" look="main" busy={saving !== ''} onPress={() => send(false)} grow={!wide} />}
        </View>
      </View>
    </View>
  );
}

export function EventForm() {
  const view = useEvent();
  const wide = useWide();
  const { say } = useWork();
  const { put, reload } = useSaver();
  const { draft, changed, set, markSaved, restored } = useDraft<Form>(`event:${view.event.id}`, () => toForm('event', view.event.id, view));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<{ text: string; field?: string } | null>(null);
  const moved = view.sessions.length > 0 && draft.timeZone !== view.event.timeZone;

  async function send() {
    const made = fromForm('event', draft, view);
    if ('problem' in made) return setProblem({ text: made.problem, field: made.field });
    setProblem(null);
    setSaving(true);
    const result = await put('event', view.event.id, made.data);
    if (result.ok) { await reload(); markSaved(draft); say('Saved'); } else setProblem({ text: explain(result) });
    setSaving(false);
  }
  return (
    <View style={s.grow}>
      <Head title="Event details" note={wide ? 'What the whole event is called, when it is, and what the first page says.' : undefined} />
      <ScrollView style={s.grow} contentContainerStyle={[s.event, !wide && s.eventLow]}>
        {restored && <Note tone="calm" icon="clock">You left this page before saving. What you typed is still here.</Note>}
        {EVENT_PARTS.map((part) => (
          <View key={part.title} style={[s.part, wide && s.partWide]}>
            <View style={wide && s.partHead}><Txt size={15} weight="bold">{part.title}</Txt>{part.note !== '' && <Txt size={13} color={W.soft}>{part.note}</Txt>}</View>
            <View style={[s.partBody, wide && s.grow]}>
              {part.fields.filter((f) => f.key !== 'endsOn').map((f) => f.key === 'startsOn' ? (
                <View key="days" style={s.pair}>
                  {part.fields.filter((x) => x.kind === 'date').map((x) => <View key={x.key} style={s.grow}><FieldBox field={x} form={draft} set={(c) => { set(c); setProblem(null); }} wrong={problem?.field === x.key ? problem.text : undefined} /></View>)}
                </View>
              ) : <FieldBox key={f.key} field={f} form={draft} set={(c) => { set(c); setProblem(null); }} wrong={problem?.field === f.key ? problem.text : undefined} />)}
              {part.title === 'Name and dates' && moved && <Note>Your sessions keep their moment in time, so their clock times will look different in the new time zone.</Note>}
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={[s.foot, !wide && s.footLow]}>
        {problem && <Note tone="bad">{problem.text}</Note>}
        <View style={s.buttons}><Btn title="Save changes" look="main" busy={saving} disabled={!changed} onPress={send} grow={!wide} />{changed && <Txt size={13} color={W.soft}>You have unsaved changes.</Txt>}</View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  form: { flex: 1, backgroundColor: C.white },
  grow: { flex: 1, minWidth: 0 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 60, paddingLeft: 22, paddingRight: 14, borderBottomWidth: 1, borderBottomColor: W.line },
  topLow: { paddingHorizontal: 4 },
  body: { padding: 22, gap: 18, paddingBottom: 40 },
  many: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: W.line, borderRadius: 8, padding: 13, marginTop: 4 },
  foot: { borderTopWidth: 1, borderTopColor: W.line, paddingHorizontal: 22, paddingVertical: 13, gap: 10, backgroundColor: C.white },
  footLow: { paddingHorizontal: 14 },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  swatch: { width: 38, height: 38, borderRadius: 7, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#0000001F' },
  swatchOn: { borderWidth: 2, borderColor: W.ink },
  code: { width: 104 },
  event: { paddingHorizontal: 24, paddingBottom: 48, maxWidth: 980 },
  eventLow: { paddingHorizontal: 16 },
  part: { gap: 14, paddingVertical: 26, borderTopWidth: 1, borderTopColor: W.line },
  partWide: { flexDirection: 'row', gap: 40 },
  partHead: { width: 230, gap: 2 },
  partBody: { gap: 16 },
  pair: { flexDirection: 'row', gap: 12 },
});
