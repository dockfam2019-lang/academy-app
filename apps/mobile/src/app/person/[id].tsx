import { useLocalSearchParams } from 'expo-router';

import { Frame } from '@/components/frame';
import { Profile } from '@/components/profile';
import { H } from '@/components/ui';
import { fullName, useEvent } from '@/lib/store';

export default function PersonPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Frame>{() => <Body id={id} />}</Frame>;
}
function Body({ id }: { id: string }) {
  const { people, sessions } = useEvent();
  const p = people.find((x) => x.id === id);
  if (!p) return <H>We could not find that person</H>;
  return <Profile name={fullName(p)} plain={p.name} title={[p.title, p.organization].filter(Boolean).join(', ')} website={p.website} about={p.bio} path={`/person/${id}`} sessions={sessions.filter((x) => x.people.some((q) => q.id === id))} />;
}
