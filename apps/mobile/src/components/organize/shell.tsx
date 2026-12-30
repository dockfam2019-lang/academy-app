// The frame of the workspace: the dark sidebar, the top bar on phones, and the open page.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { C, useWide } from '@/design';
import { loadMessages, type Message, signOut } from '@/lib/demo-api';
import { dayShort } from '@/lib/format';
import { KINDS, type ListKind, rowsOf } from '@/lib/records';
import { useEvent, useStore } from '@/lib/store';

import { EventsDialog, Gate, StartEvent } from './events';
import { Import } from './import';
import { EventForm } from './item-form';
import { Btn, CSS, Empty, Head, Icon, IconBtn, type IconName, isWeb, Panel, Press, Txt, W } from './kit';
import { Items } from './lists';
import { Overview } from './overview';
import { Sessions } from './sessions';
import { explain, useWork } from './work';

const LISTS: ListKind[] = ['person', 'venue', 'type', 'sponsor', 'exhibitor'];
const ICON: Record<string, IconName> = { '': 'home', session: 'calendar', person: 'people', venue: 'pin', type: 'tag', sponsor: 'star', exhibitor: 'shop', event: 'gear', messages: 'mail' };

export function Workspace() {
  const { state, reload } = useStore();
  useEffect(() => {
    if (!isWeb) return;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    const title = document.title;
    document.title = 'Event workspace';
    return () => { style.remove(); document.title = title; };
  }, []);
  // Coming back to this tab: another tab may have changed the event since.
  useEffect(() => {
    if (!isWeb) return;
    const back = () => { if (document.visibilityState === 'visible') void reload(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  });

  if (state.kind === 'loading') return <View style={s.wait}><ActivityIndicator color={W.purple} accessibilityLabel="Loading" /></View>;
  if (state.kind === 'failed') return <View style={s.wait}><Txt size={16} accessibilityRole="alert">The event could not be loaded.</Txt><Btn title="Try again" look="main" onPress={reload} /></View>;
  if (state.kind === 'none') return state.organizer ? <View style={s.work}><StartEvent /></View> : <Gate />;
  if (!state.view.organizer) return <Gate />;
  return <Loaded key={state.view.event.id} />;
}

function Loaded() {
  const wide = useWide();
  const insets = useSafeAreaInsets();
  const view = useEvent();
  const { place, go } = useWork();
  const [menu, setMenu] = useState(false);
  const [events, setEvents] = useState(false);
  const [messages, setMessages] = useState<Message[] | null | 'wait'>('wait');
  const readMessages = () => loadMessages().then(setMessages);
  useEffect(() => { let on = true; void loadMessages().then((m) => { if (on) setMessages(m); }); return () => { on = false; }; }, []);

  const kind = place.kind ?? '';
  let page;
  if (kind === 'session') page = <Sessions />;
  else if (kind === 'event') page = <EventForm />;
  else if (kind === 'messages') page = <Messages messages={messages} onAgain={() => { setMessages('wait'); void readMessages(); }} />;
  else if (kind === 'start') page = <StartEvent onCancel={() => go({})} />;
  else if (kind === 'import') { const of = (place.show === 'session' || LISTS.includes(place.show as ListKind) ? place.show : 'session') as ListKind | 'session'; page = <Import key={`${of}${place.from}`} kind={of} names={place.from === 'names'} />; }
  else if (LISTS.includes(kind as ListKind)) page = <Items key={kind} kind={kind as ListKind} />;
  else page = <Overview onEvents={() => setEvents(true)} />;

  const nav = <Sidebar messages={Array.isArray(messages) ? messages.length : 0} onGo={() => setMenu(false)} onEvents={() => { setMenu(false); setEvents(true); }} />;
  return (
    <View style={[s.app, !wide && s.appLow]} nativeID="organize">
      {wide ? <View style={s.side} nativeID="sidebar">{nav}</View> : (
        <View style={[s.bar, { paddingTop: insets.top }]} nativeID="sidebar">
          <IconBtn icon="menu" label="Menu" color={C.white} over={{ backgroundColor: W.slateHigh }} onPress={() => setMenu(true)} />
          <Txt weight="semi" size={15} color={C.white} numberOfLines={1} style={s.grow}>{view.event.name}</Txt>
          <Status open={view.event.published} />
        </View>
      )}
      <View style={s.work}>{page}</View>
      <Modal visible={menu && !wide} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <View style={s.drawerShade}>
          <View style={[s.drawer, { paddingTop: insets.top }]}>{nav}</View>
          <Pressable accessibilityLabel="Close the menu" style={s.grow} onPress={() => setMenu(false)} />
        </View>
      </Modal>
      <EventsDialog open={events} onClose={() => setEvents(false)} />
    </View>
  );
}

const Status = ({ open }: { open: boolean }) => (
  <View style={[s.status, { backgroundColor: open ? '#BFE8CF' : '#FFE3A8' }]}><Txt size={12} weight="semi" color={open ? '#0F4A2B' : '#5C3A00'}>{open ? 'Live' : 'Hidden'}</Txt></View>
);

function Sidebar({ messages, onGo, onEvents }: { messages: number; onGo: () => void; onEvents: () => void }) {
  const view = useEvent();
  const router = useRouter();
  const wide = useWide();
  const { place, go, ask, isUnsaved, setUnsaved } = useWork();
  const { reload } = useStore();
  const { event } = view;
  const now = place.kind === 'import' ? place.show : (place.kind ?? '');

  const link = (kind: string, name: string, count?: number) => {
    const on = now === kind;
    return (
      <Press key={kind} accessibilityLabel={name} aria-current={on ? 'page' : undefined} onPress={() => { onGo(); go({ kind }); }} over={{ backgroundColor: W.slateHigh }} style={[s.link, !wide && s.linkTouch, on && s.linkOn]}>
        <Icon name={ICON[kind]} color={on ? C.white : W.slateText} /><Txt weight={on ? 'semi' : 'text'} color={on ? C.white : W.slateText} style={s.grow}>{name}</Txt>
        {count !== undefined && <Txt size={13} color={on ? C.white : '#93A0AC'}>{count}</Txt>}
      </Press>
    );
  };
  async function leave() {
    const result = await signOut();
    if (!result.ok) return ask({ title: 'You are still signed in', body: explain(result), yes: 'Try again', onYes: leave });
    await reload();
    router.replace('/');
  }
  const out = () => ask({ title: 'Sign out?', body: `${isUnsaved() ? 'What you changed on this page is not saved and will be lost. ' : ''}You will need your private link to get back in.`, yes: 'Sign out', onYes: () => { setUnsaved(false); void leave(); } });

  return (
    <ScrollView contentContainerStyle={s.sideIn}>
      <Press accessibilityLabel="Switch event" onPress={onEvents} over={{ backgroundColor: W.slateHigh }} style={s.event}>
        <View style={s.eventName}><Txt size={15} weight="bold" color={C.white} numberOfLines={3} style={s.grow}>{event.name}</Txt><Icon name="swap" size={16} color={W.slateText} /></View>
        <View style={s.eventNote}><Status open={event.published} /><Txt size={12} color={W.slateText}>{event.startsOn === event.endsOn ? dayShort(event.startsOn) : `${dayShort(event.startsOn).split(', ')[1]} to ${dayShort(event.endsOn).split(', ')[1]}`}</Txt></View>
      </Press>
      <View style={s.links} role="navigation">
        {link('', 'Overview')}
        {link('session', 'Sessions', view.sessions.length)}
        {LISTS.map((k) => link(k, KINDS[k].many, rowsOf(k, view).length))}
        <View style={s.rule} />
        {link('event', 'Event details')}
        {link('messages', 'Messages', messages)}
      </View>
      <View style={s.bottom}>
        <Press accessibilityRole="link" onPress={() => { onGo(); if (isWeb) window.open('/', '_blank', 'noopener'); else void Linking.openURL('/'); }} over={{ backgroundColor: W.slateHigh }} style={[s.link, !wide && s.linkTouch]}><Icon name="out" color={W.slateText} /><Txt color={W.slateText}>View site</Txt></Press>
        <Press onPress={() => { onGo(); out(); }} over={{ backgroundColor: W.slateHigh }} style={[s.link, !wide && s.linkTouch]}><Icon name="exit" color={W.slateText} /><Txt color={W.slateText}>Sign out</Txt></Press>
      </View>
    </ScrollView>
  );
}

function Messages({ messages, onAgain }: { messages: Message[] | null | 'wait'; onAgain: () => void }) {
  const wide = useWide();
  return (
    <View style={s.grow}>
      <Head title="Messages" note="What people wrote with “Contact the event planner” on the site." />
      {messages === 'wait' ? <ActivityIndicator color={W.purple} /> : !messages ? (
        <Empty icon="alert" title="The messages could not be loaded" text="Check your connection and try again."><Btn title="Try again" onPress={onAgain} /></Empty>
      ) : messages.length === 0 ? <Empty icon="mail" title="No messages yet" text="When someone writes to you from the site, you will find it here." /> : (
        <ScrollView contentContainerStyle={[s.messages, !wide && s.messagesLow]}>
          {messages.map((m) => (
            <Panel key={m.id} style={s.message}>
              <View style={s.from}><Txt weight="semi" size={15}>{m.name}</Txt>{m.reply !== '' && <Txt size={13} color={W.soft} selectable>{m.reply}</Txt>}</View>
              <Txt size={15} selectable>{m.text}</Txt>
            </Panel>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  app: { flex: 1, flexDirection: 'row', backgroundColor: C.white },
  appLow: { flexDirection: 'column' },
  grow: { flex: 1, minWidth: 0 },
  wait: { flex: 1, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', gap: 16 },
  work: { flex: 1, minWidth: 0, backgroundColor: C.white, overflow: 'hidden' },
  side: { width: 236, backgroundColor: C.slate },
  sideIn: { flexGrow: 1, padding: 10 },
  event: { borderRadius: 8, padding: 10, gap: 9 },
  eventName: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  eventNote: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { borderRadius: 4, paddingHorizontal: 7, paddingVertical: 1 },
  links: { marginTop: 14, gap: 2 },
  link: { height: 36, borderRadius: 6, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 11 },
  linkTouch: { height: 46 },
  linkOn: { backgroundColor: W.slateHigh },
  rule: { height: 1, backgroundColor: W.slateHigh, marginVertical: 8, marginHorizontal: 10 },
  bottom: { marginTop: 'auto', paddingTop: 16, gap: 2 },
  bar: { backgroundColor: C.slate, minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4, paddingRight: 14 },
  drawerShade: { flex: 1, flexDirection: 'row', backgroundColor: '#1B2229A6' },
  drawer: { width: 286, backgroundColor: C.slate },
  messages: { paddingHorizontal: 24, paddingBottom: 48, gap: 12, maxWidth: 820 },
  messagesLow: { paddingHorizontal: 16 },
  message: { padding: 16, gap: 8 },
  from: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 10 },
});
