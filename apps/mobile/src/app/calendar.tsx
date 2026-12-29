import { Linking, Platform, StyleSheet, View } from 'react-native';

import { Frame, pageUrl } from '@/components/frame';
import { Button, H, T } from '@/components/ui';
import { C } from '@/design';
import { calendarUrl } from '@/lib/demo-api';
import { useEvent } from '@/lib/store';

export default function Calendar() {
  return <Frame>{() => <Body />}</Frame>;
}
function Body() {
  const { sessions } = useEvent();
  const mine = sessions.filter((x) => x.me?.status === 'confirmed').length;
  const open = (url: string) => (Platform.OS === 'web' ? window.location.assign(url) : Linking.openURL(url));
  const feed = (m: boolean) => { const url = calendarUrl(m); return url.startsWith('http') ? url : pageUrl(url); };
  return (
    <View style={s.page}>
      <H>Phone and calendar</H>
      <T>Download a calendar file and open it with Apple, Google or Outlook Calendar.</T>
      <View style={s.row}>
        <Button title={`My Schedule (${mine})`} disabled={mine === 0} onPress={() => open(calendarUrl(true))} />
        <Button quiet title={`Full schedule (${sessions.length})`} onPress={() => open(calendarUrl(false))} />
      </View>
      <H size={18}>Keep it in sync</H>
      <T>A downloaded file does not change later. To get updates, add this address in your calendar app as a subscribed calendar.</T>
      <View style={s.box}><T size={14} selectable>{feed(false)}</T></View>
      <T size={14} color={C.soft}>This only works once the app is online. Calendars on other devices cannot reach an app that runs on one computer.</T>
    </View>
  );
}
const s = StyleSheet.create({ page: { gap: 14, maxWidth: 640 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, box: { backgroundColor: '#F2F2F2', borderRadius: 6, padding: 12 } });
