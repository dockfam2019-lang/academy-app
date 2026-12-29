import { Frame } from '@/components/frame';
import { A, H, T } from '@/components/ui';
import { myself, useEvent } from '@/lib/store';

export default function Contacts() {
  return <Frame>{() => <Body />}</Frame>;
}
function Body() {
  const view = useEvent();
  const list = view.users.filter((u) => myself(view)?.contacts.includes(u.id));
  return (
    <>
      <H>My contacts</H>
      {list.map((u) => <A key={u.id} href={`/attendee/${u.id}`} size={18}>{u.name}</A>)}
      {list.length === 0 && <T>No contacts yet. Open someone's profile, or scan their QR code with your phone camera, to add them.</T>}
    </>
  );
}
