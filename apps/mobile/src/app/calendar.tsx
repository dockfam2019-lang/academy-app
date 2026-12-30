import { useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import type { IconName } from '@/components/icon-names';
import { Frame, pageUrl } from '@/components/frame';
import { Button, H, Icon, T } from '@/components/ui';
import { plural } from '@/components/words';
import { C, useWide } from '@/design';
import { calendarUrl } from '@/lib/demo-api';
import { useEvent } from '@/lib/store';

export default function Calendar() {
  return <Frame title="Phone and calendar">{() => <Body />}</Frame>;
}

function Body() {
  const { sessions } = useEvent();
  const wide = useWide();
  const [copied, setCopied] = useState(false);
  const mine = sessions.filter((x) => x.me?.status === 'confirmed').length;
  const open = (url: string) => (Platform.OS === 'web' ? window.location.assign(url) : Linking.openURL(url));
  const path = calendarUrl(false);
  const feed = path.startsWith('http') ? path : pageUrl(path);
  return (
    <View>
      <H size={28}>Phone and calendar</H>
      <T size={17} color={C.soft} style={s.lead}>Put the event in Apple, Google or Outlook Calendar, so your phone reminds you where to be.</T>
      <View style={[s.boxes, wide && s.wide]}>
        <Box icon="calendar" title="Download a calendar file" text="Open the file to add the sessions to your calendar. The file does not change later, so download it again if the schedule moves.">
          <Button title={`My Schedule (${mine})`} disabled={mine === 0} onPress={() => open(calendarUrl(true))} />
          <Button quiet title={`Full schedule (${sessions.length})`} disabled={sessions.length === 0} onPress={() => open(path)} />
          {mine === 0 && <T size={14} color={C.soft}>{sessions.length ? 'Add sessions to your schedule first to download only those.' : 'There are no sessions to download yet.'}</T>}
        </Box>
        <Box icon="link" title="Keep it in sync" text={`Add this address in your calendar app as a subscribed calendar. It follows the full schedule${sessions.length ? `, all ${plural(sessions.length, 'session')}` : ''}.`}>
          <View style={s.address}><T size={14} selectable>{feed}</T></View>
          {Platform.OS === 'web' && <Button quiet icon={copied ? 'check' : undefined} title={copied ? 'Address copied' : 'Copy address'} onPress={() => navigator.clipboard.writeText(feed).then(() => setCopied(true), () => setCopied(false))} />}
          <T size={14} color={C.soft}>This only works once the app is online. Calendars on other devices cannot reach an app that runs on one computer.</T>
        </Box>
      </View>
    </View>
  );
}

const Box = ({ icon, title, text, children }: { icon: IconName; title: string; text: string; children: React.ReactNode }) => (
  <View style={[s.box, useWide() && s.boxWide]}>
    <View style={s.icon}><Icon name={icon} size={22} color={C.purple} /></View>
    <T accessibilityRole="header" aria-level={2} weight="bold" size={19}>{title}</T>
    <T size={15}>{text}</T>
    <View style={s.acts}>{children}</View>
  </View>
);

const s = StyleSheet.create({
  lead: { maxWidth: 620, marginBottom: 24 },
  boxes: { gap: 16 },
  wide: { flexDirection: 'row' },
  box: { borderWidth: 1, borderColor: C.line, borderRadius: 8, padding: 22, gap: 8 },
  boxWide: { flex: 1, minWidth: 0 },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.lilac, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  address: { width: '100%', backgroundColor: C.wash, borderRadius: 6, padding: 12 },
});
