import { useFonts } from 'expo-font';
import { type Href, Stack, usePathname } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Go, T, Wrap } from '@/components/ui';
import { C, useWide } from '@/design';
import { ScheduleProvider } from '@/lib/schedule';

const TABS: { href: Href & string; name: string; full: string }[] = [
  { href: '/', name: 'Home', full: 'Home' },
  { href: '/schedule', name: 'Schedule', full: 'Schedule' },
  { href: '/agenda', name: 'My day', full: 'My day' },
];

export default function RootLayout() {
  const [ready, failed] = useFonts({
    Schibsted400: require('../../assets/fonts/SchibstedGrotesk-400.ttf'),
    Schibsted500: require('../../assets/fonts/SchibstedGrotesk-500.ttf'),
    Schibsted700: require('../../assets/fonts/SchibstedGrotesk-700.ttf'),
    Schibsted800: require('../../assets/fonts/SchibstedGrotesk-800.ttf'),
  });
  const wide = useWide();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  if (!ready && !failed) return null;

  const isOn = (href: string) => (href === '/' ? path === '/' : path.startsWith(href) || (href === '/schedule' && path.startsWith('/sessions')));

  return (
    <ScheduleProvider>
      <View style={[s.app, { paddingTop: insets.top }]}>
        {wide && (
          <View style={s.top}>
            <Wrap style={s.topRow}>
              <Go href="/"><T weight="heavy" size={20} color={C.white}>The Academy</T></Go>
              <View role="navigation" style={s.links}>
                {TABS.map((t) => (
                  <Go key={t.href} href={t.href} style={[s.link, isOn(t.href) && s.linkOn]}>
                    <T weight="bold" color={C.white}>{t.full}</T>
                  </Go>
                ))}
              </View>
            </Wrap>
          </View>
        )}
        <Stack screenOptions={{ headerShown: false, title: 'Academy App', contentStyle: { backgroundColor: C.white } }} />
        {!wide && (
          <View role="navigation" style={[s.tabs, { paddingBottom: insets.bottom }]}>
            {TABS.map((t) => (
              <Go key={t.href} href={t.href} style={s.tab}>
                <View style={[s.mark, isOn(t.href) && s.markOn]} />
                <T size={14} weight="bold" color={isOn(t.href) ? C.blue : C.soft}>{t.name}</T>
              </Go>
            ))}
          </View>
        )}
      </View>
    </ScheduleProvider>
  );
}

const s = StyleSheet.create({
  app: { flex: 1, backgroundColor: C.blue },
  top: { backgroundColor: C.blue },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 68 },
  links: { flexDirection: 'row', gap: 4 },
  link: { height: 44, paddingHorizontal: 16, borderRadius: 10, justifyContent: 'center' },
  linkOn: { backgroundColor: C.night },
  tabs: { flexDirection: 'row', backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line },
  tab: { flex: 1, height: 58, alignItems: 'center', justifyContent: 'center', gap: 4 },
  mark: { width: 16, height: 18, borderTopLeftRadius: 9, borderTopRightRadius: 9, backgroundColor: C.line },
  markOn: { backgroundColor: C.blue },
});
