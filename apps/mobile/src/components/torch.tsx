// The torch for the iPhone app, built from plain shapes. The website has a
// finer drawing: see torch.web.tsx.
import { View } from 'react-native';

export function Torch({ height }: { height: number }) {
  const u = height / 300;
  const flame = (size: number, color: string, bottom: number) => (
    <View style={{ position: 'absolute', bottom: bottom * u, width: size * u, height: size * u, backgroundColor: color, borderRadius: size * u, borderTopLeftRadius: 2, transform: [{ rotate: '45deg' }] }} />
  );
  return (
    <View aria-hidden style={{ width: 100 * u, height, alignItems: 'center', justifyContent: 'flex-end' }}>
      {flame(74, '#E8841A', 184)}
      {flame(52, '#F9B233', 186)}
      {flame(28, '#FFF4C9', 188)}
      <View style={{ width: 66 * u, height: 32 * u, backgroundColor: '#3A2415', borderRadius: 3 * u }} />
      <View style={{ width: 56 * u, height: 8 * u, backgroundColor: '#C98B2B' }} />
      <View style={{ width: 40 * u, height: 146 * u, backgroundColor: '#8A5A34', borderBottomLeftRadius: 6 * u, borderBottomRightRadius: 6 * u }} />
    </View>
  );
}
