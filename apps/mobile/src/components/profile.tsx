// The page of one person, sponsor or exhibitor.
import type { EventSession } from '@academy/shared';
import type { ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { pageUrl } from '@/components/frame';
import { Simple } from '@/components/sessions';
import { Avatar, Go, H, Icon, QrCode, T } from '@/components/ui';
import { plural } from '@/components/words';
import { C, ui, useWide } from '@/design';
import type { Href } from 'expo-router';

type Props = {
  name: string; plain: string; title: string; website?: string; about: string; path: string;
  back: { href: Href; name: string }; sessions?: EventSession[]; children?: ReactNode; more?: ReactNode;
};
export function Profile({ name, plain, title, website, about, path, back, sessions, children, more }: Props) {
  const wide = useWide();
  return (
    <View>
      <View style={[s.head, wide && s.headWide]}>
      <Back href={back.href} name={back.name} />
      <View style={[s.top, wide && s.topWide]}>
        <Avatar name={plain} size={wide ? 128 : 88} />
        <View style={s.words}>
          <T accessibilityRole="header" aria-level={1} weight="bold" size={wide ? 34 : 26} style={s.name}>{name}</T>
          {title !== '' && <T size={18} color={C.soft}>{title}</T>}
          {website && (
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(/^https?:/.test(website) ? website : `https://${website}`)} style={s.site}>
              <T {...ui('text')} size={15} weight="semi" color={C.link}>{website.replace(/^https?:\/\//, '')}</T><Icon name="link" size={16} color={C.link} />
            </Pressable>
          )}
          {children}
        </View>
        {wide && <View style={s.qr}><QrCode text={pageUrl(path)} size={150} /><T size={12} color={C.soft}>Scan for this page</T></View>}
      </View>
      </View>
      {about !== '' && <View style={s.part}><H size={20}>About</H><T size={17} style={s.about}>{about}</T></View>}
      {sessions && sessions.length > 0 && <View style={s.part}><T size={20} weight="bold" accessibilityRole="header" aria-level={2}>{plural(sessions.length, 'session')}</T><Simple plain sessions={sessions} /></View>}
      {more}
      {!wide && <View style={[s.part, s.qrLow]}><QrCode text={pageUrl(path)} size={120} /><T size={14} color={C.soft} style={s.words}>Scan this code to open this page on another phone.</T></View>}
    </View>
  );
}

export const Back = ({ href, name, onPress }: { href: Href; name: string; onPress?: () => void }) => (
  <View {...ui('noprint')} style={s.backRow}><Go href={href} onPress={onPress} look="link" style={s.back}><Icon name="left" size={18} color={C.link} /><T {...ui('title')} size={15} weight="semi" color={C.link}>{name}</T></Go></View>
);

const s = StyleSheet.create({
  // Reaches the edges of the white panel, past the page's own margins.
  head: { backgroundColor: C.wash, marginTop: -16, marginHorizontal: -16, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, borderBottomWidth: 1, borderBottomColor: C.line },
  headWide: { marginTop: -20, marginHorizontal: -24, paddingHorizontal: 24, paddingBottom: 30 },
  backRow: { flexDirection: 'row', marginTop: -6 },
  back: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -4 },
  top: { gap: 16, paddingTop: 8 },
  topWide: { flexDirection: 'row', alignItems: 'center', gap: 28, paddingTop: 12 },
  words: { flex: 1, minWidth: 0, gap: 4 },
  name: { letterSpacing: -0.6 },
  site: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' },
  qr: { alignItems: 'center', backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 8, padding: 8, paddingBottom: 10 },
  qrLow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 16 },
  part: { marginTop: 32 },
  about: { maxWidth: 700 },
});
