// What every page shares: top bar, banner, menu, white panel and footer.
import { type Href, usePathname, useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner } from '@/components/banner';
import { Avatar, Button, Field, Go, QrCode, Sheet, T } from '@/components/ui';
import { C, MAX, useWide } from '@/design';
import { DEMO_USER_ID, save } from '@/lib/demo-api';
import { dayName } from '@/lib/format';
import { myself, useEvent, useStore } from '@/lib/store';

const TABS: [string, Href & string][] = [
  ['About', '/'], ['Schedule', '/schedule'], ['Speakers', '/directory/speakers'], ['Artists', '/directory/artists'],
  ['Exhibitors', '/directory/exhibitors'], ['Sponsors', '/directory/sponsors'], ['Attendees', '/directory/attendees'], ['Search', '/search'],
];
export const pageUrl = (path: string) => (Platform.OS === 'web' ? `${window.location.origin}${path}` : path);

export function Frame({ children, side }: { children: () => ReactNode; side?: () => ReactNode }) {
  const { state, reload } = useStore();
  const insets = useSafeAreaInsets();
  if (state.kind !== 'ready') {
    return (
      <View style={s.wait}>
        {state.kind === 'loading' ? <ActivityIndicator color={C.white} accessibilityLabel="Loading" /> : (
          <><T color={C.white} accessibilityRole="alert">We could not load the event.</T><Button title="Try again" onPress={reload} /></>
        )}
      </View>
    );
  }
  return <Loaded side={side} top={insets.top}>{children}</Loaded>;
}

function Loaded({ children, side, top }: { children: () => ReactNode; side?: () => ReactNode; top: number }) {
  const wide = useWide();
  const view = useEvent();
  const path = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [account, setAccount] = useState(false);
  const [qr, setQr] = useState(false);
  const [share, setShare] = useState(false);
  const { event } = view;
  const me = myself(view);
  const now = Date.now();
  const first = Math.min(...view.sessions.map((x) => x.startsAt));
  const last = Math.max(...view.sessions.map((x) => x.endsAt));
  const status = now > last ? `${event.name} has ended` : now >= first ? `${event.name} is happening now` : `${event.name} starts ${dayName(event.startsOn)}`;
  const isOn = (href: string) => (href === '/' ? path === '/' : path.startsWith(href) || (href === '/schedule' && path.startsWith('/sessions')));
  const go = (href: Href) => { setMenu(false); setAccount(false); router.push(href); };

  const tabs = TABS.map(([name, href]) => (
    <Go key={href} href={href} onPress={() => setMenu(false)} style={[s.tab, isOn(href) && s.tabOn]}><T size={14} weight="semi" color={C.nav}>{name}</T></Go>
  ));
  const tools = (
    <>
      <Tool title="Print" onPress={() => { setMenu(false); if (Platform.OS === 'web') setTimeout(() => window.print(), 300); }} />
      <Tool title="Calendar" onPress={() => go('/calendar')} />
      <Tool title="Share" onPress={() => { setMenu(false); setShare(true); }} />
    </>
  );

  return (
    <ScrollView style={s.page} contentContainerStyle={{ paddingTop: top }} nativeID="page">
      <View style={s.bar} nativeID="topbar">
        <View style={s.barIn}>
          <Go href="/"><T weight="bold" size={16} color={C.white}>The Academy</T></Go>
          {wide && <T size={14} color={C.white} numberOfLines={1} style={s.status}>{status}</T>}
          <View style={s.right}>
            <Pressable accessibilityRole="button" onPress={() => setQr(true)} style={s.barButton}><T size={14} weight="semi" color={C.white}>QR code</T></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="My account" onPress={() => setAccount(true)} style={s.hit}><Avatar name={me?.name ?? 'Guest'} size={36} /></Pressable>
          </View>
        </View>
      </View>
      {!wide && <T size={14} color={C.white} style={s.statusLow}>{status}</T>}

      <View style={[s.panel, wide && s.panelWide]}>
        <View nativeID="banner"><Banner event={event} /></View>
        <View style={s.nav} nativeID="nav" role="navigation">
          {wide ? <><View style={s.tabs}>{tabs}</View><View style={s.tabs}>{tools}</View></> : (
            <Button quiet title="Menu" onPress={() => setMenu(true)} />
          )}
        </View>
        <View style={[s.body, wide && s.bodyWide]}>
          <View style={s.main}>{children()}</View>
          {side && wide && <View style={s.side} nativeID="side">{side()}</View>}
        </View>
      </View>
      <Footer />

      <Sheet open={menu} title="Menu" onClose={() => setMenu(false)}>{tabs}<View style={s.toolsLow}>{tools}</View></Sheet>
      <Sheet open={account} title={me?.name ?? 'Guest'} onClose={() => setAccount(false)}>
        <T size={14} color={C.soft}>Everyone shares this sample account until sign-in is built.</T>
        {([['My profile', `/attendee/${DEMO_USER_ID}`], ['Edit profile and privacy', '/profile'], ['My contacts', '/contacts'], ['Organizer pages', '/organize']] as const).map(([name, href]) => (
          <Pressable key={href} accessibilityRole="button" onPress={() => go(href as Href)} style={s.item}><T weight="semi">{name}</T></Pressable>
        ))}
      </Sheet>
      <Sheet open={qr} title="My QR code" onClose={() => setQr(false)}>
        <T size={15}>Someone can scan this with their phone camera to open your profile.</T>
        <QrCode text={pageUrl(`/attendee/${DEMO_USER_ID}`)} size={260} />
      </Sheet>
      <ShareSheet open={share} onClose={() => setShare(false)} title={event.name} path={path} />
    </ScrollView>
  );
}

const Tool = ({ title, onPress }: { title: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={s.tool}><T size={14} weight="semi" color={C.nav}>{title}</T></Pressable>
);

export function ShareSheet({ open, onClose, title, path }: { open: boolean; onClose: () => void; title: string; path: string }) {
  const [copied, setCopied] = useState(false);
  const url = pageUrl(path);
  const [u, t] = [encodeURIComponent(url), encodeURIComponent(title)];
  const places: [string, string][] = [
    ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${u}`], ['X', `https://twitter.com/intent/tweet?url=${u}&text=${t}`],
    ['LinkedIn', `https://www.linkedin.com/sharing/share-offsite/?url=${u}`], ['WhatsApp', `https://wa.me/?text=${t}%20${u}`],
    ['Telegram', `https://t.me/share/url?url=${u}&text=${t}`],
  ];
  return (
    <Sheet open={open} title="Share" onClose={() => { setCopied(false); onClose(); }}>
      {places.map(([name, href]) => <Pressable key={name} accessibilityRole="link" onPress={() => Linking.openURL(href)} style={s.item}><T weight="semi">{name}</T></Pressable>)}
      {Platform.OS === 'web' && <Button title={copied ? 'Link copied' : 'Copy link'} onPress={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false))} />}
    </Sheet>
  );
}

function Footer() {
  const { setBox } = useStore();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', reply: '', text: '' });
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  async function send() {
    if (!form.name.trim() || !form.text.trim()) return setProblem('Add your name and a message.');
    setSending(true);
    const result = await save('POST', '/contact', form);
    setSending(false);
    if (!result.ok) return setProblem('Your message was not sent. Please try again.');
    setOpen(false);
    setForm({ name: '', reply: '', text: '' });
    setBox({ title: 'Message sent', body: 'The event planner can read it on the organizer pages.' });
  }
  return (
    <View style={s.foot} nativeID="foot">
      <Pressable accessibilityRole="button" onPress={() => { setProblem(''); setOpen(true); }} style={s.hit}><T size={15} color={C.white} style={s.under}>Contact the event planner</T></Pressable>
      <Sheet open={open} title="Contact the event planner" onClose={() => setOpen(false)}>
        <Field label="Your name" placeholder="Your name" value={form.name} onChangeText={(name) => setForm({ ...form, name })} />
        <Field label="How to reach you" placeholder="How to reach you (optional)" value={form.reply} onChangeText={(reply) => setForm({ ...form, reply })} />
        <Field multiline label="Message" placeholder="Message" value={form.text} onChangeText={(text) => setForm({ ...form, text })} />
        {problem !== '' && <T color={C.bad} accessibilityRole="alert">{problem}</T>}
        <Button title={sending ? 'Sending...' : 'Send'} disabled={sending} onPress={send} />
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.black },
  wait: { flex: 1, backgroundColor: C.black, alignItems: 'center', justifyContent: 'center', gap: 16 },
  bar: { backgroundColor: C.slate },
  barIn: { width: '100%', maxWidth: MAX, alignSelf: 'center', height: 56, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  status: { flex: 1, textAlign: 'center' },
  statusLow: { textAlign: 'center', padding: 10 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barButton: { height: 36, borderWidth: 1, borderColor: '#FFFFFF80', borderRadius: 6, paddingHorizontal: 12, justifyContent: 'center' },
  hit: { minHeight: 44, justifyContent: 'center' },
  panel: { width: '100%', maxWidth: MAX, alignSelf: 'center', backgroundColor: C.white, borderTopLeftRadius: 6, borderTopRightRadius: 6, overflow: 'hidden', minHeight: 600 },
  panelWide: { marginTop: 20 },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line },
  tabs: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  tab: { paddingVertical: 11, paddingHorizontal: 14, borderRadius: 6 },
  tabOn: { backgroundColor: C.fill },
  tool: { height: 38, borderWidth: 1, borderColor: C.edge, borderRadius: 6, paddingHorizontal: 10, justifyContent: 'center' },
  toolsLow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  body: { padding: 16, paddingBottom: 48 },
  bodyWide: { flexDirection: 'row', gap: 32, padding: 20, paddingBottom: 64 },
  main: { flex: 1, minWidth: 0 },
  side: { width: 262 },
  item: { minHeight: 44, justifyContent: 'center' },
  foot: { alignItems: 'center', padding: 24 },
  under: { textDecorationLine: 'underline' },
});
