import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Frame } from '@/components/frame';
import { Profile } from '@/components/profile';
import { A, Button, H, T } from '@/components/ui';
import { C } from '@/design';
import { DEMO_USER_ID, save } from '@/lib/demo-api';
import { myself, useEvent, useStore } from '@/lib/store';

export default function AttendeePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Frame>{() => <Body id={id} />}</Frame>;
}
function Body({ id }: { id: string }) {
  const view = useEvent();
  const { reload, setBox } = useStore();
  const [saving, setSaving] = useState(false);
  const user = view.users.find((u) => u.id === id);
  const me = myself(view);
  if (!user) return <><H>This profile is private</H><T>Only people who choose to share their profile can be seen here.</T></>;
  const mine = id === DEMO_USER_ID;
  const known = me?.contacts.includes(id);
  async function contact() {
    if (!me) return;
    setSaving(true);
    const { id: _id, ...data } = me;
    const result = await save('PUT', `/me/${me.id}`, { ...data, contacts: known ? me.contacts.filter((c) => c !== id) : [...me.contacts, id] });
    setSaving(false);
    if (result.ok) await reload();
    else setBox({ title: 'Not saved', body: 'Please try again.' });
  }
  return (
    <Profile name={user.name} plain={user.name} title={user.title} website={user.website} about={user.about} path={`/attendee/${id}`} sessions={mine ? view.sessions.filter((x) => x.me) : undefined}>
      {mine ? <><T size={14} color={C.soft}>{user.isPrivate ? 'Private: only you can see this page.' : 'Shared: other attendees can see this page.'}</T><A href="/profile">Edit profile and privacy</A></>
        : me && <Button quiet={known} disabled={saving} title={known ? 'Remove from my contacts' : 'Add to my contacts'} onPress={contact} />}
    </Profile>
  );
}
