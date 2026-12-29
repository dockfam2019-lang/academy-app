import { useFonts } from 'expo-font';
import { Slot } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { Button, Sheet, T } from '@/components/ui';
import { EventProvider, useStore } from '@/lib/store';

// On paper, print the whole page and leave out the menus.
const PRINT = `@media print {
  html, body, #root, #root div { overflow: visible !important; height: auto !important; max-height: none !important; }
  #topbar, #nav, #side, #foot, #banner { display: none !important; }
  * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
}`;

export default function RootLayout() {
  const [ready, failed] = useFonts({
    Inter400: require('../../assets/fonts/Inter-400.ttf'),
    Inter600: require('../../assets/fonts/Inter-600.ttf'),
    Inter700: require('../../assets/fonts/Inter-700.ttf'),
    Inter900: require('../../assets/fonts/Inter-900.ttf'),
    Kaushan400: require('../../assets/fonts/KaushanScript-400.ttf'),
  });
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const style = document.createElement('style');
    style.textContent = PRINT;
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

function MessageBox() {
  const { box, setBox } = useStore();
  const close = () => setBox(null);
  return (
    <Sheet open={box !== null} title={box?.title ?? ''} onClose={close}>
      {box?.body && <T style={{ marginBottom: 12 }}>{box.body}</T>}
      {box?.yes && <Button title={box.yes} onPress={() => { close(); box.onYes?.(); }} />}
    </Sheet>
  );
}
