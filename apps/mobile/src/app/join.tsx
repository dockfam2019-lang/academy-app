// The private link a teacher gets: /join#key. The part after # never leaves the
// browser by itself, and it is taken out of the address bar right away.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Gate, keyFrom } from '@/components/organize/events';
import { isWeb, Txt, W } from '@/components/organize/kit';
import { C } from '@/design';
import { signIn } from '@/lib/demo-api';
import { useStore } from '@/lib/store';

export default function Join() {
  const router = useRouter();
  const { reload } = useStore();
  const [key] = useState(() => (isWeb ? keyFrom(window.location.hash) : ''));
  const [failed, setFailed] = useState<'BAD_KEY' | 'NO_ANSWER' | null>(null);

  useEffect(() => {
    if (isWeb) window.history.replaceState(window.history.state, '', '/join');
    if (!key) return setFailed('BAD_KEY');
    let on = true;
    void signIn(key).then(async (result) => {
      if (!on) return;
      if (!result.ok) return setFailed(result.error === 'NO_ANSWER' ? 'NO_ANSWER' : 'BAD_KEY');
      await reload();
      router.replace('/organize');
    });
    return () => { on = false; };
  }, []);

  if (failed) return <Gate failed={failed} />;
  return <View style={s.wait}><ActivityIndicator color={W.purple} /><Txt color={W.soft}>Opening your workspace</Txt></View>;
}

const s = StyleSheet.create({ wait: { flex: 1, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', gap: 12 } });
