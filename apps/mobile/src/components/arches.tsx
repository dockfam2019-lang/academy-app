// The picture on the home page: a row of doorways, one per track, with people walking in.
import { StyleSheet, View } from 'react-native';

import { C } from '@/design';

const DOORS = [
  { h: 0.66, a: '#FF7D59', b: '#E2593A', c: '#FFB39C' },
  { h: 0.88, a: '#FFC233', b: '#E69A12', c: '#FFE3A1' },
  { h: 1, a: '#62BBF7', b: '#2F8DD3', c: '#C3E6FF' },
  { h: 0.76, a: '#F285C2', b: '#CF5A9C', c: '#FFC8E5' },
];
const PEOPLE = [
  { x: '13%', size: 1, top: '#FFE3A1' },
  { x: '34%', size: 1.25, top: '#FFFFFF' },
  { x: '42%', size: 0.95, top: '#FF7D59' },
  { x: '64%', size: 1.15, top: '#FFC233' },
  { x: '86%', size: 1.05, top: '#C3E6FF' },
] as const;

export function Arches({ height }: { height: number }) {
  return (
    <View style={[s.row, { height }]} aria-hidden>
      {DOORS.map((d) => (
        <View key={d.a} style={[s.arch, s.outer, { height: height * d.h, backgroundColor: d.a }]}>
          <View style={[s.arch, { width: '72%', height: '82%', backgroundColor: d.b }]}>
            <View style={[s.arch, { width: '64%', height: '78%', backgroundColor: d.c }]} />
          </View>
        </View>
      ))}
      <View style={s.floor} />
      {PEOPLE.map((p) => (
        <View key={p.x} style={[s.person, { left: p.x }]}>
          <View style={{ width: 15 * p.size, height: 15 * p.size, borderRadius: 20, backgroundColor: C.ink }} />
          <View style={{ width: 25 * p.size, height: 32 * p.size, borderTopLeftRadius: 14, borderTopRightRadius: 14, backgroundColor: p.top, marginTop: 2 }} />
          <View style={{ width: 17 * p.size, height: 22 * p.size, backgroundColor: C.ink }} />
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, width: '100%' },
  arch: { borderTopLeftRadius: 999, borderTopRightRadius: 999, overflow: 'hidden', justifyContent: 'flex-end', alignItems: 'center' },
  outer: { flex: 1 },
  floor: { position: 'absolute', left: -2000, right: -2000, bottom: 0, height: 26, backgroundColor: C.night },
  person: { position: 'absolute', bottom: 10, alignItems: 'center' },
});
