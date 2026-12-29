import type { EventSession } from '@academy/shared';
import type { ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { pageUrl } from '@/components/frame';
import { Simple } from '@/components/sessions';
import { Avatar, H, QrCode, T } from '@/components/ui';
import { C, useWide } from '@/design';

export function Profile({ name, plain, title, website, about, path, sessions, children }: {
  name: string; plain: string; title: string; website?: string; about: string; path: string; sessions?: EventSession[]; children?: ReactNode;
}) {
  const wide = useWide();
  return (
    <View style={s.gap}>
      <View style={[s.top, wide && s.topWide]}>
        <Avatar name={plain} size={128} />
        <View style={s.words}>
          <T accessibilityRole="header" weight="bold" size={28}>{name}</T>
          {title !== '' && <T size={17} color={C.soft}>{title}</T>}
          {website && <Pressable accessibilityRole="link" onPress={() => Linking.openURL(/^https?:/.test(website) ? website : `https://${website}`)}><T color={C.link}>{website}</T></Pressable>}
          {children}
        </View>
        <QrCode text={pageUrl(path)} size={140} />
      </View>
      {about !== '' && <View><H size={18}>About</H><T style={s.about}>{about}</T></View>}
      {sessions && (
        <View><H size={18}>Sessions</H>{sessions.length ? <Simple sessions={sessions} /> : <T color={C.soft}>No sessions listed.</T>}</View>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  gap: { gap: 28 },
  top: { gap: 18 },
  topWide: { flexDirection: 'row', alignItems: 'center', gap: 24 },
  words: { flex: 1, gap: 4 },
  about: { maxWidth: 680 },
});
