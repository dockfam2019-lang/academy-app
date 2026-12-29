import { type Href, Link } from 'expo-router';
import qrcode from 'qrcode-generator';
import { type ReactNode, useState } from 'react';
import { Modal, Pressable, ScrollView, type StyleProp, StyleSheet, Text, TextInput, type TextInputProps, type TextProps, View, type ViewStyle } from 'react-native';

import { C, F } from '@/design';

type Props = TextProps & { size?: number; weight?: keyof typeof F; color?: string };
export function T({ size = 16, weight = 'text', color = C.ink, style, ...rest }: Props) {
  return <Text style={[{ fontFamily: F[weight], fontSize: size, lineHeight: Math.round(size * (size >= 22 ? 1.25 : 1.6)), color }, style]} {...rest} />;
}
export const H = ({ children, size = 26 }: { children: ReactNode; size?: number }) => (
  <T accessibilityRole="header" weight="bold" size={size} style={s.h}>{children}</T>
);

export function Go({ href, children, style, label, onPress }: { href: Href; children: ReactNode; style?: StyleProp<ViewStyle>; label?: string; onPress?: () => void }) {
  return (
    <Link href={href} asChild onPress={onPress}>
      <Pressable accessibilityLabel={label} style={StyleSheet.flatten(style)}>{children}</Pressable>
    </Link>
  );
}
export const A = ({ href, children, size = 15 }: { href: Href; children: ReactNode; size?: number }) => (
  <Link href={href} style={{ fontFamily: F.text, fontSize: size, lineHeight: Math.round(size * 1.6), color: C.link }}>{children}</Link>
);

export function Button({ title, onPress, disabled, quiet, bad }: { title: string; onPress: () => void; disabled?: boolean; quiet?: boolean; bad?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [s.button, quiet && s.quiet, bad && s.bad, (pressed || disabled) && s.dim]}>
      <T weight="semi" size={15} color={quiet ? C.nav : C.white}>{title}</T>
    </Pressable>
  );
}

export const Field = ({ label, style, ...rest }: TextInputProps & { label: string }) => (
  <TextInput accessibilityLabel={label} placeholderTextColor={C.soft} style={[s.field, rest.multiline && s.tall, style]} {...rest} />
);

export function Avatar({ name, size = 55 }: { name: string; size?: number }) {
  const parts = name.split(' ').filter((w) => /^\p{L}/u.test(w));
  return (
    <View aria-hidden style={[s.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <T weight="semi" size={Math.round(size * 0.36)} color={C.soft}>{`${parts[0]?.[0] ?? ''}${parts.length > 1 ? parts.at(-1)![0] : ''}`}</T>
    </View>
  );
}

/** A window over the page. */
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.shade}>
        <Pressable accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={s.sheet}>
          <View style={s.sheetTop}>
            <T accessibilityRole="header" weight="bold" size={20} style={s.grow}>{title}</T>
            <Pressable accessibilityRole="button" onPress={onClose} style={s.close}><T weight="semi" size={15} color={C.link}>Close</T></Pressable>
          </View>
          <ScrollView contentContainerStyle={s.sheetBody}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export type Option = { value: string; label: string; color?: string };
export function Select({ label, value, options, onChange, any }: { label: string; value: string; options: Option[]; onChange: (value: string) => void; any?: string }) {
  const [open, setOpen] = useState(false);
  const list = any === undefined ? options : [{ value: '', label: any }, ...options];
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)} style={s.select}>
        <T size={15} numberOfLines={1} style={s.grow} weight={value ? 'semi' : 'text'}>{list.find((o) => o.value === value)?.label ?? label}</T>
        <View style={s.arrow} />
      </Pressable>
      <Sheet open={open} title={label} onClose={() => setOpen(false)}>
        {list.map((o) => (
          <Pressable key={o.value} accessibilityRole="button" onPress={() => { onChange(o.value); setOpen(false); }} style={[s.option, o.value === value && s.optionOn]}>
            {o.color && <View style={[s.dot, { backgroundColor: o.color }]} />}
            <T size={16} weight={o.value === value ? 'semi' : 'text'}>{o.label}</T>
          </Pressable>
        ))}
      </Sheet>
    </>
  );
}

/** A QR code drawn as strips, so it needs no picture files. */
export function QrCode({ text, size = 168 }: { text: string; size?: number }) {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  const n = code.getModuleCount();
  const dot = Math.floor(size / (n + 8));
  return (
    <View accessibilityRole="image" accessibilityLabel="QR code" style={{ backgroundColor: C.white, padding: dot * 4, alignSelf: 'flex-start' }}>
      {Array.from({ length: n }, (_, y) => (
        <View key={y} style={s.row}>
          {Array.from({ length: n }, (_, x) => <View key={x} style={{ width: dot, height: dot, backgroundColor: code.isDark(y, x) ? C.black : C.white }} />)}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  h: { marginBottom: 12 },
  row: { flexDirection: 'row' },
  grow: { flex: 1 },
  button: { backgroundColor: C.purple, borderRadius: 6, minHeight: 44, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  quiet: { backgroundColor: C.white, borderWidth: 1, borderColor: C.edge },
  bad: { backgroundColor: C.bad },
  dim: { opacity: 0.6 },
  field: { minHeight: 44, borderWidth: 1, borderColor: C.edge, borderRadius: 6, paddingHorizontal: 12, fontSize: 16, fontFamily: F.text, color: C.ink, backgroundColor: C.white },
  tall: { minHeight: 120, paddingVertical: 10, textAlignVertical: 'top' },
  avatar: { backgroundColor: '#EFEFEF', borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  shade: { flex: 1, backgroundColor: '#000000A6', alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { backgroundColor: C.white, borderRadius: 10, width: '100%', maxWidth: 480, maxHeight: '86%' },
  sheetTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 20, paddingRight: 8, paddingTop: 10 },
  close: { height: 44, paddingHorizontal: 12, justifyContent: 'center' },
  sheetBody: { padding: 20, paddingTop: 6, gap: 6 },
  select: { minHeight: 44, borderWidth: 1, borderColor: C.edge, borderRadius: 6, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.white },
  arrow: { width: 8, height: 8, borderRightWidth: 2, borderBottomWidth: 2, borderColor: C.nav, transform: [{ rotate: '45deg' }], marginTop: -4 },
  option: { minHeight: 44, borderRadius: 6, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  optionOn: { backgroundColor: C.fill },
  dot: { width: 14, height: 14, borderRadius: 7 },
});
