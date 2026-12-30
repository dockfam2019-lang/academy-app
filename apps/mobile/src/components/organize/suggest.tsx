// Boxes that help while you type: venues, people, times and tags. All of them
// work with the keyboard alone: arrows move, Enter picks, Tab goes on.
import type { EventView, Person } from '@academy/shared';
import { type ComponentRef, type RefObject, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/ui';
import { C, useWide } from '@/design';
import { lengthText, parseTime, timeText } from '@/lib/format';
import { findPeople, type Role, sameKey } from '@/lib/records';
import { fullName } from '@/lib/store';

import { Btn, Icon, IconBtn, Input, type InputBox, isWeb, Note, Pick, Press, Txt, W, web } from './kit';

type Item = { key: string; label: string; note?: string; create?: boolean };

function SuggestBox({ label, text, onText, items, start, lookAt, onPick, onLeave, onFocus, placeholder, problem, boxRef }: {
  label: string; text: string; onText: (text: string) => void; items: Item[];
  start: number; // the row to highlight before any arrow key, or -1
  lookAt?: number; // the row to scroll to when none is highlighted
  onPick: (item: Item) => void; onLeave?: () => void; onFocus?: () => void; placeholder?: string; problem?: boolean; boxRef?: RefObject<InputBox | null>;
}) {
  const height = useWide() ? 36 : 44;
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(false);
  const [moved, setMoved] = useState<number | null>(null);
  const fresh = useRef(false); // true from getting the focus until the first click
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const active = Math.min(moved ?? start, items.length - 1);

  // Keep the highlighted row in sight.
  const row = active >= 0 ? active : (lookAt ?? 0);
  useEffect(() => {
    if (open) list.current?.scrollTo({ y: Math.max(0, (row - 2) * height), animated: false });
  }, [open, row, height]);

  const choose = (item: Item) => { onPick(item); setOpen(false); setTyped(false); setMoved(null); };
  function key(e: { nativeEvent: { key: string }; preventDefault: () => void }) {
    const name = e.nativeEvent.key;
    if (name === 'ArrowDown' || name === 'ArrowUp') {
      e.preventDefault();
      if (!open) return setOpen(true);
      const from = active < 0 ? (lookAt ?? 0) - (name === 'ArrowDown' ? 1 : 0) : active;
      setMoved(Math.max(0, Math.min(items.length - 1, from + (name === 'ArrowDown' ? 1 : -1))));
    } else if (name === 'Enter' && open) {
      e.preventDefault();
      if (items[active]) choose(items[active]); else setOpen(false);
    } else if (name === 'Escape') setOpen(false);
    else if (name === 'Tab' && open && (typed || moved !== null) && items[active] && !items[active].create) choose(items[active]);
  }
  return (
    <View style={s.box}>
      <Input
        ref={boxRef} label={label} value={text} placeholder={placeholder} problem={problem} autoComplete="off" autoCorrect={false} selectTextOnFocus
        onChangeText={(v) => { onText(v); setOpen(true); setTyped(true); setMoved(null); }} onKeyPress={key}
        onFocus={() => { fresh.current = true; setOpen(true); setTyped(false); setMoved(null); onFocus?.(); }} onBlur={() => { setOpen(false); onLeave?.(); }}
        {...(isWeb ? { onClick: (e: { currentTarget: unknown }) => { setOpen(true); if (fresh.current) (e.currentTarget as HTMLInputElement).select(); fresh.current = false; }, role: 'combobox', 'aria-expanded': open } : {})}
      />
      {open && items.length > 0 && (
        // Pressing the mouse here must not take the focus out of the box above.
        <View style={s.list} {...(isWeb ? { onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } : {})}>
          <ScrollView ref={list} keyboardShouldPersistTaps="handled" style={{ maxHeight: height * 6.5 }}>
            {items.map((item, i) => (
              <Press key={item.key} tabIndex={-1} accessibilityRole="menuitem" onPress={() => choose(item)} over={{ backgroundColor: W.hover }} style={[s.item, { height }, i === active && { backgroundColor: W.tint }]}>
                {item.create && <Icon name="plus" size={15} color={W.purple} />}
                <Txt numberOfLines={1} weight={item.create ? 'semi' : 'text'} color={item.create ? W.purple : W.ink} style={s.itemText}>{item.label}</Txt>
                {item.note && <Txt size={12} color={W.soft} numberOfLines={1}>{item.note}</Txt>}
              </Press>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

/** Items with the typed words in them. Names that begin with the words come first. */
function matching<X extends { name: string }>(items: X[], typed: string, nameOf: (x: X) => string = (x) => x.name) {
  const words = sameKey(typed);
  if (!words) return items;
  const rank = (x: X) => { const n = sameKey(nameOf(x)); return n.startsWith(words) || sameKey(x.name).startsWith(words) ? 0 : n.includes(` ${words}`) ? 1 : n.includes(words) ? 2 : 3; };
  return items.map((x) => ({ x, r: rank(x) })).filter((y) => y.r < 3).sort((a, b) => a.r - b.r).map((y) => y.x);
}

/** Words that are typed but not chosen yet. Nothing is thrown away: you pick, add, or clear them. */
function Unknown({ text, one, busy, onAdd, onClear }: { text: string; one: string; busy: boolean; onAdd: () => void; onClear: () => void }) {
  return (
    <Note>
      <Txt size={13} color={W.warn}>{`"${text}" is not in your list of ${one === 'person' ? 'people' : 'venues'} yet.`}</Txt>
      <View style={s.unknown}><Btn title={`Add this ${one}`} icon="plus" busy={busy} onPress={onAdd} /><Btn title="Clear" look="plain" onPress={onClear} /></View>
    </Note>
  );
}

export function VenueBox({ venues, value, onChange, onCreate, onPending, problem }: {
  venues: EventView['venues']; value: string | null; onChange: (id: string | null) => void;
  onCreate: (name: string) => Promise<string | null>; onPending: (waiting: boolean) => void; problem?: boolean;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const [left, setLeft] = useState(false);
  const [busy, setBusy] = useState(false);
  const chosen = venues.find((v) => v.id === value);
  const exact = typed ? venues.find((v) => sameKey(v.name) === sameKey(typed)) : undefined;
  const found = matching(venues, typed ?? '');
  const items: Item[] = found.map((v) => ({ key: v.id, label: v.name }));
  if (typed?.trim() && !exact) items.push({ key: 'new', label: `Add "${typed.trim()}" as a new venue`, create: true });

  const set = (text: string | null) => { setTyped(text); onPending(Boolean(text?.trim())); };
  async function add(name: string) {
    setBusy(true);
    const id = await onCreate(name.trim());
    setBusy(false);
    if (!id) return setLeft(true);
    set(null);
    onChange(id);
  }
  return (
    <>
      <SuggestBox
        label="Venue" placeholder="Type to find or add a venue" problem={problem} text={typed ?? chosen?.name ?? ''} items={items} start={typed ? 0 : found.findIndex((v) => v.id === value)}
        onText={(text) => { set(text); if (!text) onChange(null); }}
        onPick={(item) => { if (item.create) return void add(typed!); set(null); onChange(item.key); }}
        onFocus={() => setLeft(false)} onLeave={() => { setLeft(true); if (exact) { set(null); onChange(exact.id); } else if (!typed?.trim()) set(null); }}
      />
      {typed?.trim() && left && !exact ? <Unknown text={typed.trim()} one="venue" busy={busy} onAdd={() => add(typed)} onClear={() => set(null)} /> : null}
    </>
  );
}

const ROLES: { value: Role; label: string }[] = [{ value: 'speaker', label: 'Speaker' }, { value: 'moderator', label: 'Moderator' }, { value: 'artist', label: 'Artist' }];
type Picked = { id: string; role: Role };

export function PeopleBox({ people, value, onChange, onCreate, onPending }: {
  people: Person[]; value: Picked[]; onChange: (value: Picked[]) => void; onCreate: (name: string) => Promise<string | null>; onPending: (waiting: boolean) => void;
}) {
  const [typed, setTyped] = useState('');
  const [left, setLeft] = useState(false);
  const [busy, setBusy] = useState(false);
  const free = people.filter((p) => !value.some((q) => q.id === p.id));
  const known = typed.trim() ? findPeople(people, typed) : [];
  const items: Item[] = matching(free, typed, fullName).slice(0, 60).map((p) => ({ key: p.id, label: fullName(p), note: p.title }));
  if (typed.trim() && !known.length) items.push({ key: 'new', label: `Add "${typed.trim()}" as a new person`, create: true });

  const set = (text: string) => { setTyped(text); onPending(Boolean(text.trim())); };
  const add = (id: string) => { set(''); if (!value.some((p) => p.id === id)) onChange([...value, { id, role: 'speaker' }]); };
  async function create() {
    setBusy(true);
    const id = await onCreate(typed.trim());
    setBusy(false);
    if (id) add(id); else setLeft(true);
  }
  return (
    <>
      {value.length > 0 && (
        <View style={s.people}>
          {value.map((entry) => {
            const p = people.find((x) => x.id === entry.id);
            const name = p ? fullName(p) : entry.id;
            return (
              <View key={entry.id} style={s.person}>
                <Avatar name={p?.name ?? '?'} size={26} />
                <Txt numberOfLines={1} style={s.itemText}>{name}</Txt>
                <Pick width={118} label={`Role of ${name}`} value={entry.role} options={ROLES} onChange={(role) => onChange(value.map((e) => (e.id === entry.id ? { ...e, role: role as Role } : e)))} />
                <IconBtn icon="close" label={`Remove ${name}`} onPress={() => onChange(value.filter((e) => e.id !== entry.id))} />
              </View>
            );
          })}
        </View>
      )}
      <SuggestBox
        label="Add a person" placeholder={value.length ? 'Add another person' : 'Type a name to find or add someone'} text={typed} items={items} start={typed.trim() ? 0 : -1} onText={set}
        onPick={(item) => (item.create ? void create() : add(item.key))} onFocus={() => setLeft(false)} onLeave={() => { setLeft(true); if (known.length === 1) add(known[0].id); }}
      />
      {typed.trim() && left && !known.length ? <Unknown text={typed.trim()} one="person" busy={busy} onAdd={create} onClear={() => set('')} /> : null}
    </>
  );
}

/** A time you can type ("9", "9:30", "1pm") or pick. With "after", the list starts there and shows how long it takes. */
export function TimeBox({ label, value, onChange, onFocus, after, problem, boxRef }: { label: string; value: string; onChange: (value: string) => void; onFocus?: () => void; after?: number | null; problem?: boolean; boxRef?: RefObject<InputBox | null> }) {
  const times = after == null
    ? Array.from({ length: 73 }, (_, i) => 360 + i * 15).filter((m) => m < 1440)
    : Array.from({ length: 32 }, (_, i) => after + (i + 1) * 15);
  const now = parseTime(value, after);
  const items: Item[] = times.map((m) => ({ key: String(m), label: timeText(m), note: after == null ? undefined : lengthText(m - after) }));
  return (
    <SuggestBox
      boxRef={boxRef} label={label} placeholder={after === undefined ? '9:00am' : '9:30am'} problem={problem} text={value} onText={onChange} onFocus={onFocus} items={items}
      start={now === null ? -1 : times.findIndex((m) => m % 1440 === now)} lookAt={after == null ? 8 : 0}
      onPick={(item) => onChange(item.label)} onLeave={() => now !== null && onChange(timeText(now))}
    />
  );
}

/** Words to switch on and off, and a box to add one that is not there. */
export function TagBox({ label, value, known, onChange, placeholder }: { label: string; value: string[]; known: string[]; onChange: (value: string[]) => void; placeholder: string }) {
  const [typed, setTyped] = useState('');
  const wide = useWide();
  const all = [...new Set([...known, ...value])];
  function add() {
    const word = typed.trim();
    if (word && !value.some((v) => sameKey(v) === sameKey(word))) onChange([...value, all.find((v) => sameKey(v) === sameKey(word)) ?? word]);
    setTyped('');
  }
  return (
    <View style={s.tags}>
      {all.map((word) => {
        const on = value.includes(word);
        return (
          <Press key={word} accessibilityRole="checkbox" accessibilityLabel={word} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(on ? value.filter((v) => v !== word) : [...value, word])}
            over={{ borderColor: W.faint }} style={[s.tag, !wide && s.tagTouch, on && s.tagOn]}>
            {on && <Icon name="check" size={13} color={W.purple} />}<Txt size={13} weight={on ? 'semi' : 'text'} color={on ? W.purple : W.ink}>{word}</Txt>
          </Press>
        );
      })}
      <View style={s.tagAdd}>
        <Input label={`Add to ${label.toLowerCase()}`} placeholder={placeholder} value={typed} onChangeText={setTyped} onBlur={add} onSubmitEditing={add} style={[s.tagInput, !wide && s.tagTouch]} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: { minWidth: 0 },
  list: { position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4, zIndex: 50, backgroundColor: C.white, borderRadius: 7, borderWidth: 1, borderColor: W.edge, overflow: 'hidden', ...web({ boxShadow: '0 10px 28px rgba(27,34,41,.18)' }) },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11 },
  itemText: { flex: 1, minWidth: 0 },
  unknown: { flexDirection: 'row', gap: 8, marginTop: 8 },
  people: { borderWidth: 1, borderColor: W.line, borderRadius: 6 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 10, paddingRight: 4, paddingVertical: 4 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { height: 32, borderRadius: 6, borderWidth: 1, borderColor: W.edge, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 5 },
  tagOn: { backgroundColor: W.tint, borderColor: W.purple },
  tagTouch: { height: 44 },
  tagAdd: { width: 190 },
  tagInput: { height: 32 },
});
