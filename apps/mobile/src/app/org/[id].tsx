import { useLocalSearchParams } from 'expo-router';

import { Frame } from '@/components/frame';
import { Profile } from '@/components/profile';
import { H } from '@/components/ui';
import { useEvent } from '@/lib/store';

export default function OrgPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Frame>{() => <Body id={id} />}</Frame>;
}
function Body({ id }: { id: string }) {
  const { sponsors, exhibitors } = useEvent();
  const sponsor = sponsors.find((x) => x.id === id);
  const exhibitor = exhibitors.find((x) => x.id === id);
  if (sponsor) return <Profile name={sponsor.name} plain={sponsor.name} title={`${sponsor.tier} sponsor`} website={sponsor.website} about={sponsor.description} path={`/org/${id}`} />;
  if (exhibitor) return <Profile name={exhibitor.name} plain={exhibitor.name} title={exhibitor.booth ? `Booth: ${exhibitor.booth}` : 'Exhibitor'} about={exhibitor.description} path={`/org/${id}`} />;
  return <H>We could not find that page</H>;
}
