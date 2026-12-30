import { StyleSheet, View } from 'react-native';

import { Frame } from '@/components/frame';
import { Avatar, Empty, Go, H, Icon, T } from '@/components/ui';
import { C, ui } from '@/design';
import { myself, useEvent } from '@/lib/store';

export default function Contacts() {
  return <Frame title="My contacts">{() => <Body />}</Frame>;
}

function Body() {
  const view = useEvent();
  const me = myself(view);
  const list = view.users.filter((u) => me?.contacts.includes(u.id));
  if (!me) return <Empty icon="people" title="There is no profile here"><T color={C.soft} style={s.center}>Contacts are saved with a profile.</T></Empty>;
  return (
    <View>
      <H size={28}>My contacts</H>
      {list.length === 0 && <Empty icon="people" title="No contacts yet"><T color={C.soft} style={s.center}>Open someone's profile, or scan their QR code with your phone camera, to add them.</T></Empty>}
      <View style={s.list}>
        {list.map((u) => (
          <Go key={u.id} href={`/attendee/${u.id}`} look="lift" style={s.person}>
            <Avatar name={u.name} size={52} />
            <View style={s.grow}><T {...ui('title')} weight="semi" size={17}>{u.name}</T>{u.title !== '' && <T size={14} color={C.soft}>{u.title}</T>}</View>
            <Icon name="right" color={C.soft} />
          </Go>
        ))}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  center: { textAlign: 'center' },
  grow: { flex: 1, minWidth: 0 },
  list: { gap: 10, maxWidth: 640 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderColor: C.line, borderRadius: 8, padding: 14 },
});
