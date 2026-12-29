import { useLocalSearchParams } from 'expo-router';

import { DemoSession } from '@/components/demo-session';

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // The key makes the page start fresh when the address changes to another session.
  return <DemoSession key={id} sessionId={id} />;
}
