// The event banner: the organizer's own picture, or one drawn from the event's words.
import type { EventView } from '@academy/shared';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import { C } from '@/design';

export function Banner({ event }: { event: EventView['event'] }) {
  const [width, setWidth] = useState(0);
  const height = Math.max(150, Math.min(340, width * 0.29));
  // Fits the title to the panel, whatever it says.
  const size = Math.min(height * 0.62, (width * 1.56) / Math.max(6, event.bannerTitle.length));
  const at = event.bannerTitle.indexOf('LIGHT');
  const parts = at < 0 ? [event.bannerTitle] : [event.bannerTitle.slice(0, at + 1), event.bannerTitle.slice(at + 2)];
  const Letters = ({ text }: { text: string }) => <T weight="heavy" color={C.pale} size={size} style={{ lineHeight: size * 1.1, letterSpacing: -size * 0.03 }}>{text}</T>;
  return (
    <View accessibilityRole="image" accessibilityLabel={`${event.bannerTitle}. ${event.bannerScript}`} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[s.box, { height }]}>
      {event.bannerUrl ? (
        <Image source={{ uri: event.bannerUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : width > 0 && (
        <>
          <View style={s.row}>
            <Letters text={parts[0]} />
            {parts.length > 1 && <Torch size={size} />}
            {parts.length > 1 && <Letters text={parts[1]} />}
          </View>
          <T weight="script" size={Math.max(19, width / 23)} color={C.black} style={[s.script, { marginTop: -size * 0.42 }]}>{event.bannerScript}</T>
        </>
      )}
    </View>
  );
}

function Torch({ size }: { size: number }) {
  const w = size * 0.2;
  const flame = (scale: number, color: string, bottom: number) => (
    <View style={{ position: 'absolute', bottom: size * bottom, width: size * scale, height: size * scale, backgroundColor: color, borderRadius: size, borderTopLeftRadius: 2, transform: [{ rotate: '45deg' }, { skewX: '8deg' }, { skewY: '8deg' }] }} />
  );
  return (
    <View style={{ width: size * 0.34, height: size * 1.1, alignItems: 'center', justifyContent: 'flex-end' }}>
      {flame(0.34, '#F2A516', 0.66)}
      {flame(0.23, '#FFCB45', 0.68)}
      {flame(0.12, '#FFF1B8', 0.7)}
      <View style={{ width: w * 1.5, height: size * 0.1, backgroundColor: '#4A2E19', borderRadius: 3 }} />
      <View style={{ width: w * 1.1, height: size * 0.5, backgroundColor: '#8A5A34', borderBottomLeftRadius: w * 0.4, borderBottomRightRadius: w * 0.4, marginBottom: size * 0.17, overflow: 'hidden', flexDirection: 'row' }}>
        <View style={{ width: '30%', backgroundColor: '#A87246' }} />
        <View style={{ width: '42%' }} />
        <View style={{ flex: 1, backgroundColor: '#6B4324' }} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: { backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center' },
  script: { transform: [{ rotate: '-3deg' }], textAlign: 'center', paddingHorizontal: 12 },
});
