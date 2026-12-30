// What every page shares: top bar, banner, menu, white panel and footer.
import type { EventView } from '@academy/shared';
import { type Href, usePathname, useRouter } from 'expo-router';
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner, BannerStrip } from '@/components/banner';
import { Torch } from '@/components/torch';
import { Avatar, Button, Field, Go, Icon, IconButton, QrCode, Sheet, T } from '@/components/ui';
import { dateRange, statusLine } from '@/components/words';
import { BAR, C, MAX, stick, ui, useWide } from '@/design';
import { DEMO_USER_ID, save } from '@/lib/demo-api';
import { myself, useEvent, useStore } from '@/lib/store';

type Tab = [name: string, href: Href & string];
/** The menu. A directory with nobody in it is left out, except for organizers. */
function tabsFor(view: EventView): Tab[] {
  const kind = (k: string) => view.people.filter((p) => p.kind === k).length;
  const all: [...Tab, number][] = [
    ['About', '/', 1], ['Schedule', '/schedule', 1],
    ['Speakers', '/directory/speakers', kind('speaker')], ['Artists', '/directory/artists', kind('artist')],
    ['Exhibitors', '/directory/exhibitors', view.exhibitors.length], ['Sponsors', '/directory/sponsors', view.sponsors.length],
    ['Attendees', '/directory/attendees', view.users.filter((u) => !u.isPrivate).length], ['Search', '/search', 1],
  ];
  return all.filter(([, , count]) => count > 0 || view.organizer).map(([name, href]) => [name, href]);
}
export const pageUrl = (path: string) => (Platform.OS === 'web' ? `${window.location.origin}${path}` : path);

// Remembers how far each page was scrolled, so the browser's Back button
// returns you to the same place in a long schedule.
const scrolled = new Map<string, number>();
let cameBack = false;
if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('popstate', () => { cameBack = true; });

export function Frame({ children, side, title }: { children: () => ReactNode; side?: () => ReactNode; title?: string }) {
  const { state, reload } = useStore();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  if (state.kind === 'none') {
    return (
      <View style={s.wait}>
        <Torch height={210} />
        <T weight="script" size={34} color={C.gold}>Coming soon</T>
        {state.organizer && <Go href="/organize"><T color={C.white} weight="semi" style={s.under}>Start your event</T></Go>}
      </View>
    );
  }
  if (state.kind !== 'ready') {
    return (
      <View style={s.wait}>
        <Torch height={96} />
        {state.kind === 'loading' ? <ActivityIndicator color={C.white} accessibilityLabel="Loading" /> : (
          <><T color={C.white} size={18} accessibilityRole="alert">We could not load the event.</T><Button title="Try again" onPress={reload} /></>
        )}
      </View>
    );
  }
  const { event, organizer } = state.view;
  // These two pages do their own checks: one is for organizers, one lets people in.
  const open = path.startsWith('/organize') || path.startsWith('/join');
  if (!event.published && !organizer && !open) return <ComingSoon event={event} />;
  return <Loaded side={side} title={title} top={insets.top}>{children}</Loaded>;
}

/** All a visitor sees before the organizer opens the site. */
function ComingSoon({ event }: { event: EventView['event'] }) {
  usePageTitle(event.name);
  return (
    <ScrollView style={[s.page, s.dark]} contentContainerStyle={s.soon}>
      <Torch height={210} />
      <T accessibilityRole="header" aria-level={1} {...ui('balance')} weight="heavy" size={event.name.length > 50 ? 30 : 44} color={C.white} style={s.soonName}>{event.name}</T>
      <T {...ui('balance')} size={18} color={C.pale} style={s.centered}>{dateRange(event)}</T>
      <T weight="script" size={34} color={C.gold} style={s.soonScript}>Coming soon</T>
    </ScrollView>
  );
}

function usePageTitle(title: string) {
  useEffect(() => { if (Platform.OS === 'web') document.title = title; }, [title]);
}

function Loaded({ children, side, title, top }: { children: () => ReactNode; side?: () => ReactNode; title?: string; top: number }) {
  const wide = useWide();
  const { height } = useWindowDimensions();
  const view = useEvent();
  const path = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [account, setAccount] = useState(false);
  const [qr, setQr] = useState(false);
  const [share, setShare] = useState(false);
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const { event, organizer } = view;
  const me = myself(view);
  const status = statusLine(view);
  const home = path === '/';
  const tabs = tabsFor(view);
  usePageTitle(title ? `${title} | ${event.name}` : event.name);

  useEffect(() => {
    if (cameBack) page.current?.scrollTo({ y: scrolled.get(path) ?? 0, animated: false });
    cameBack = false;
    // Only when the page opens, not while it is being used.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pages without a tab of their own light up the tab they belong to.
  const homes: Record<string, (p: string) => boolean> = {
    '/schedule': (p) => p.startsWith('/sessions'),
    '/directory/speakers': (p) => view.people.some((x) => x.kind === 'speaker' && p === `/person/${x.id}`),
    '/directory/artists': (p) => view.people.some((x) => x.kind === 'artist' && p === `/person/${x.id}`),
    '/directory/exhibitors': (p) => view.exhibitors.some((x) => p === `/org/${x.id}`),
    '/directory/sponsors': (p) => view.sponsors.some((x) => p === `/org/${x.id}`),
  };
  const isOn = (href: string) => (href === '/' ? home : path.startsWith(href) || homes[href]?.(path) === true);
  const go = (href: Href) => { setMenu(false); setAccount(false); router.push(href); };
  const print = () => { setMenu(false); if (Platform.OS === 'web') setTimeout(() => window.print(), 300); };
  const openShare = () => { setMenu(false); setShare(true); };

  return (
    <ScrollView ref={page} style={s.page} contentContainerStyle={{ paddingTop: top }} nativeID="page" scrollEventThrottle={100} onScroll={(e) => { scrolled.set(path, e.nativeEvent.contentOffset.y); }}>
      {!event.published && organizer && (
        <View nativeID="notice" style={s.notice}>
          {wide && <Icon name="lock" size={16} color={C.ink} />}
          <T size={wide ? 14 : 13} weight="semi">Only organizers can see this site</T>
          <Go href="/organize" style={s.noticeGo}><T size={wide ? 14 : 13} weight="semi" style={s.under}>Organizer pages</T></Go>
        </View>
      )}
      <View style={[s.bar, !wide && stick({ top: 0, zIndex: 30 })]} nativeID="topbar">
        <View style={[s.barIn, !wide && s.barLow]}>
          {!wide && <IconButton dark icon="menu" label="Menu" onPress={() => setMenu(true)} />}
          <Go href="/" style={[s.brand, s.grow]} label={`${wide ? 'The Academy' : event.name}, home`}>
            {wide && <Torch height={34} />}
            <T weight="bold" size={wide ? 17 : 16} color={C.white} numberOfLines={1}>{wide ? 'The Academy' : event.name}</T>
          </Go>
          {wide && <T size={14} color={C.pale} numberOfLines={1} style={s.status}>{status}</T>}
          <View style={[s.right, wide && s.grow]}>
            {!wide && <IconButton dark icon="search" label="Search" onPress={() => go('/search')} />}
            {me && wide && <IconButton dark icon="qr" label="My QR code" onPress={() => setQr(true)} />}
            {(me || organizer) && (
              <Pressable accessibilityRole="button" accessibilityLabel="My account" onPress={() => setAccount(true)} {...ui('dark')} style={s.account}>
                {me ? <Avatar name={me.name} size={36} /> : <Icon name="person" size={24} color={C.white} />}
              </Pressable>
            )}
          </View>
        </View>
      </View>

      <View style={s.panel} nativeID="panel">
        <View nativeID="banner" style={s.middle}>{home ? <Banner event={event} /> : <BannerStrip event={event} />}</View>
        {wide && (
          <View style={[s.nav, stick({ top: 0, zIndex: 20 })]} nativeID="nav" role="navigation">
            <View style={s.navIn}>
            <View style={s.tabs}>
              {tabs.map(([name, href]) => (
                <Go key={href} href={href} look="press" style={[s.tab, isOn(href) && s.tabOn]}><T size={14} weight="semi" color={C.nav}>{name}</T></Go>
              ))}
            </View>
            <View style={s.tools}>
              <IconButton icon="print" label="Print" onPress={print} />
              <IconButton icon="calendar" label="Phone and calendar" onPress={() => go('/calendar')} />
              <IconButton icon="share" label="Share" onPress={openShare} />
            </View>
            </View>
          </View>
        )}
        <View style={[s.middle, s.body, wide && s.bodyWide, home && s.bodyHome]}>
          <View style={s.main} role="main">{children()}</View>
          {side && wide && <View style={[s.side, stick({ top: BAR, zIndex: 1 }), { maxHeight: height - BAR }]} nativeID="side" {...ui('thin')}>{side()}</View>}
        </View>
      </View>
      <Footer tabs={tabs} status={status} />

      <Sheet drawer open={menu} title="Menu" onClose={() => setMenu(false)}>
        <T size={14} color={C.soft} style={s.menuStatus}>{status}</T>
        {tabs.map(([name, href]) => (
          <Go key={href} href={href} onPress={() => setMenu(false)} style={[s.item, isOn(href) && s.tabOn]}><T weight="semi" size={17}>{name}</T></Go>
        ))}
        <View style={s.split} />
        <Item icon="calendar" title="Phone and calendar" onPress={() => go('/calendar')} />
        <Item icon="share" title="Share" onPress={openShare} />
        <Item icon="print" title="Print" onPress={print} />
        {me && <Item icon="qr" title="My QR code" onPress={() => { setMenu(false); setQr(true); }} />}
      </Sheet>
      <Sheet open={account} title={me?.name ?? 'Organizer'} onClose={() => setAccount(false)}>
        {me && <T size={14} color={C.soft}>Everyone shares this sample account until sign-in is built.</T>}
        {me && <Item icon="person" title="My profile" onPress={() => go(`/attendee/${DEMO_USER_ID}`)} />}
        {me && <Item icon="lock" title="Edit profile and privacy" onPress={() => go('/profile')} />}
        {me && <Item icon="people" title="My contacts" onPress={() => go('/contacts')} />}
        {me && <Item icon="qr" title="My QR code" onPress={() => { setAccount(false); setQr(true); }} />}
        {organizer && <Item icon="calendar" title="Organizer pages" onPress={() => go('/organize')} />}
      </Sheet>
      <Sheet open={qr} title="My QR code" onClose={() => setQr(false)}>
        <T size={15}>Someone can scan this with their phone camera to open your profile.</T>
        <View style={s.qr}><QrCode text={pageUrl(`/attendee/${DEMO_USER_ID}`)} size={260} /></View>
      </Sheet>
      <ShareSheet open={share} onClose={() => setShare(false)} title={title ?? event.name} path={path} />
    </ScrollView>
  );
}

/** One line in a menu. */
function Item({ icon, title, onPress }: { icon?: Parameters<typeof Icon>[0]['name']; title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} {...ui('press')} style={s.item}>
      {icon && <Icon name={icon} />}
      <T weight="semi">{title}</T>
    </Pressable>
  );
}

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
      <T weight="semi">{title}</T>
      <View style={s.link}><T size={14} numberOfLines={1} selectable>{url}</T></View>
      {Platform.OS === 'web' && <Button title={copied ? 'Link copied' : 'Copy link'} icon={copied ? 'check' : undefined} onPress={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false))} />}
      <View style={s.split} />
      <View style={s.places}>
        {places.map(([name, href]) => (
          <Pressable key={name} accessibilityRole="link" onPress={() => Linking.openURL(href)} {...ui('press')} style={s.place}><T size={15} weight="semi">{name}</T><Icon name="link" size={16} color={C.soft} /></Pressable>
        ))}
      </View>
    </Sheet>
  );
}

function Footer({ tabs, status }: { tabs: Tab[]; status: string }) {
  const { setBox } = useStore();
  const wide = useWide();
  const { event, writesOpen } = useEvent();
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
    setBox({ title: 'Message sent', body: 'The event planner will be able to read it.' });
  }
  return (
    <View style={s.foot} nativeID="foot" role="contentinfo">
      <View style={[s.footIn, wide && s.footWide]}>
        <View style={s.footMain}>
          <T weight="bold" size={18} color={C.white} {...ui('balance')}>{event.name}</T>
          <T size={14} color={C.pale}>{[dateRange(event, true), event.location].filter(Boolean).join('  |  ')}</T>
          {!wide && <T size={14} color={C.pale}>{status}</T>}
          {writesOpen && (
            <Pressable accessibilityRole="button" onPress={() => { setProblem(''); setOpen(true); }} {...ui('dark')} style={s.contact}><T size={15} weight="semi" color={C.white}>Contact the event planner</T></Pressable>
          )}
        </View>
        <View style={s.footLinks}>
          {tabs.map(([name, href]) => <Go key={href} href={href} style={s.footLink}><T size={14} color={C.white} {...ui('text')}>{name}</T></Go>)}
        </View>
      </View>
      <Sheet open={open} title="Contact the event planner" onClose={() => setOpen(false)}>
        {([['name', 'Your name', 'Your name'], ['reply', 'How to reach you', 'How to reach you (optional)'], ['text', 'Message', 'Message']] as const).map(([key, label, caption]) => (
          <View key={key} style={s.field}><T size={14} weight="semi">{caption}</T><Field label={label} multiline={key === 'text'} value={form[key]} onChangeText={(v) => setForm({ ...form, [key]: v })} /></View>
        ))}
        {problem !== '' && <T color={C.bad} accessibilityRole="alert">{problem}</T>}
        <Button title={sending ? 'Sending...' : 'Send'} disabled={sending} onPress={send} />
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.white },
  dark: { backgroundColor: C.slate },
  wait: { flex: 1, backgroundColor: C.slate, alignItems: 'center', justifyContent: 'center', gap: 24 },
  grow: { flex: 1, minWidth: 0 },
  centered: { textAlign: 'center' },
  soon: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24, paddingVertical: 56, gap: 14 },
  soonName: { textAlign: 'center', maxWidth: 820, letterSpacing: -0.8, marginTop: 20 },
  soonScript: { marginTop: 14, transform: [{ rotate: '-3deg' }] },
  notice: { backgroundColor: C.gold, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 6, paddingHorizontal: 8 },
  noticeGo: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  bar: { backgroundColor: C.slate },
  barIn: { width: '100%', maxWidth: MAX, alignSelf: 'center', height: BAR, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  barLow: { paddingHorizontal: 6, gap: 2 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  status: { flex: 2, textAlign: 'center' },
  right: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  account: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  panel: { backgroundColor: C.white, minHeight: 600 },
  middle: { width: '100%', maxWidth: MAX, alignSelf: 'center' }, // the page fills the window; its contents stay readable
  navIn: { width: '100%', maxWidth: MAX, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 10, paddingRight: 24 },
  nav: { height: BAR, backgroundColor: C.white, justifyContent: 'center', borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line },
  tabs: { flexDirection: 'row', gap: 2, alignItems: 'center' },
  tools: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  tab: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 6 },
  tabOn: { backgroundColor: C.fill },
  body: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 56 },
  bodyWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 32, paddingHorizontal: 24, paddingTop: 20, paddingBottom: 72 },
  bodyHome: { paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 },
  main: { flex: 1, minWidth: 0 },
  side: { width: 278, alignSelf: 'flex-start', overflow: 'scroll', marginTop: -20, paddingTop: 20, paddingBottom: 24, paddingHorizontal: 4 },
  item: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 6, paddingHorizontal: 12, marginHorizontal: -12 },
  menuStatus: { marginBottom: 8 },
  split: { height: 1, backgroundColor: C.line, marginVertical: 8 },
  qr: { alignItems: 'center' },
  link: { backgroundColor: C.wash, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 10 },
  places: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  place: { flexGrow: 1, flexBasis: 140, minHeight: 48, borderWidth: 1, borderColor: C.line, borderRadius: 6, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  foot: { backgroundColor: C.slate },
  footIn: { width: '100%', maxWidth: MAX, alignSelf: 'center', padding: 24, paddingBottom: 48, gap: 24 },
  footWide: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 40 },
  footMain: { gap: 6, flexShrink: 1, maxWidth: 520 },
  footLinks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24, maxWidth: 420 },
  footLink: { minWidth: 44, minHeight: 44, justifyContent: 'center' },
  contact: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: '#FFFFFF80', borderRadius: 6, paddingHorizontal: 16, marginTop: 12 },
  field: { gap: 4 },
  under: { textDecorationLine: 'underline' },
});
