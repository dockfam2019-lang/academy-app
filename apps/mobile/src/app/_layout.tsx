import { useFonts } from 'expo-font';
import { Slot } from 'expo-router';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { Button, Sheet, T } from '@/components/ui';
import { SHEET } from '@/design';
import { EventProvider, useStore } from '@/lib/store';

export default function RootLayout() {
  const [ready, failed] = useFonts({
    Inter400: require('../../assets/fonts/Inter-400.ttf'),
    Inter600: require('../../assets/fonts/Inter-600.ttf'),
    Inter700: require('../../assets/fonts/Inter-700.ttf'),
    Inter900: require('../../assets/fonts/Inter-900.ttf'),
    Kaushan400: require('../../assets/fonts/KaushanScript-400.ttf'),
  });
  // Hover, keyboard focus and print styles, which only a browser needs.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.documentElement.lang = 'en';
    const style = document.createElement('style');
    style.textContent = SHEET;
    document.head.append(style);
    return () => style.remove();
  }, []);
  if (!ready && !failed) return null;
  return (
    <EventProvider>
      <Slot />
      <MessageBox />
    </EventProvider>
  );
}

/** Questions and messages, such as "You already have something at this time". */
function MessageBox() {
  const { box, setBox } = useStore();
  const close = () => setBox(null);
  return (
    <Sheet open={box !== null} title={box?.title ?? ''} onClose={close}>
      {box?.body && <T style={{ marginBottom: 12 }}>{box.body}</T>}
      {box?.content}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {box?.yes && <Button title={box.yes} onPress={() => { close(); box.onYes?.(); }} />}
        <Button quiet title={box?.yes ? 'Cancel' : 'OK'} onPress={close} />
      </View>
    </Sheet>
  );
}
