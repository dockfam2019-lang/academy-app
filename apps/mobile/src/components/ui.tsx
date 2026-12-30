// The small parts every page is built from: text, links, buttons, fields, windows.
import { type Href, Link } from 'expo-router';
import qrcode from 'qrcode-generator';
import { Children, type ComponentRef, type ReactNode, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, type StyleProp, StyleSheet, Text, TextInput, type TextInputProps, type TextProps, useWindowDimensions, View, type ViewStyle } from 'react-native';

import type { IconName } from '@/components/icon-names';
import { Icon } from '@/components/icons';
import { C, F, ui, useWide } from '@/design';

export { Icon };

type Props = TextProps & { size?: number; weight?: keyof typeof F; color?: string };
export function T({ size = 16, weight = 'text', color = C.ink, style, ...rest }: Props) {
  return <Text style={[{ fontFamily: F[weight], fontSize: size, lineHeight: Math.round(size * (size >= 22 ? 1.25 : size <= 14 ? 1.45 : 1.6)), color }, style]} {...rest} />;
}
export const H = ({ children, size = 26 }: { children: ReactNode; size?: number }) => (
  <T accessibilityRole="header" aria-level={size >= 24 ? 1 : 2} weight="bold" size={size} style={[s.h, size >= 24 && s.tight]}>{children}</T>
);

/** Anything that leads to another page. `look` picks the hover style from design.ts. */
export function Go({ href, children, style, label, onPress, look }: { href: Href; children: ReactNode; style?: StyleProp<ViewStyle>; label?: string; onPress?: () => void; look?: string }) {
  return (
    <Link href={href} asChild onPress={onPress}>
      <Pressable accessibilityLabel={label} style={StyleSheet.flatten(style)} {...(look ? ui(look) : {})}>{children}</Pressable>
    </Link>
  );
}
export const A = ({ href, children, size = 15 }: { href: Href; children: ReactNode; size?: number }) => (
  <Link href={href} {...ui('text')} style={{ fontFamily: F.text, fontSize: size, lineHeight: Math.round(size * 1.6), color: C.link }}>{children}</Link>
);

type ButtonProps = { title: string; onPress: () => void; disabled?: boolean; quiet?: boolean; bad?: boolean; icon?: IconName };
export function Button({ title, onPress, disabled, quiet, bad, icon }: ButtonProps) {
  const ink = quiet ? C.nav : C.white;
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} {...ui(quiet ? 'press' : 'solid')} style={({ pressed }) => [s.button, quiet && s.quiet, bad && s.bad, (pressed || disabled) && s.dim]}>
      {icon && <Icon name={icon} size={18} color={ink} />}
      <T weight="semi" size={15} color={ink}>{title}</T>
    </Pressable>
  );
}
/** A link that looks like a button. */
export function GoButton({ href, title, quiet, icon, onPress }: { href: Href; title: string; quiet?: boolean; icon?: IconName; onPress?: () => void }) {
  const ink = quiet ? C.nav : C.white;
  return (
    <Go href={href} onPress={onPress} look={quiet ? 'press' : 'solid'} style={[s.button, quiet && s.quiet]}>
      {icon && <Icon name={icon} size={18} color={ink} />}
      <T weight="semi" size={15} color={ink}>{title}</T>
    </Go>
  );
}
/** A square button with only an icon. The label is what screen readers say. */
export function IconButton({ icon, label, onPress, dark, plain }: { icon: IconName; label: string; onPress: () => void; dark?: boolean; plain?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} {...ui(dark ? 'dark' : 'press')} {...{ title: label }} style={[s.icon, !dark && !plain && s.quiet]}>
      <Icon name={icon} size={dark ? 22 : 20} color={dark ? C.white : C.nav} />
    </Pressable>
  );
}

export const Field = ({ label, style, ...rest }: TextInputProps & { label: string }) => (
  <TextInput accessibilityLabel={label} placeholderTextColor={C.soft} style={[s.field, rest.multiline && s.tall, style]} {...rest} />
);
/** A field with a magnifying glass, and a cross once there is something in it. */
export function SearchField({ label, placeholder, value, onChangeText, big, autoFocus }: { label: string; placeholder: string; value: string; onChangeText: (text: string) => void; big?: boolean; autoFocus?: boolean }) {
  return (
    <View>
      <Field label={label} placeholder={placeholder} value={value} onChangeText={onChangeText} autoFocus={autoFocus} style={[s.searchField, big && s.searchBig]} />
      <View style={[s.glass, big && s.glassBig]} pointerEvents="none"><Icon name="search" size={big ? 22 : 18} color={C.soft} /></View>
      {value !== '' && <Pressable accessibilityRole="button" accessibilityLabel="Clear the search" onPress={() => onChangeText('')} style={[s.wipe, big && s.wipeBig]}><Icon name="close" size={16} color={C.soft} /></Pressable>}
    </View>
  );
}

// Background and letters for people without a photo. The name picks the pair,
// so the same person always has the same colours.
const TINTS = [
  ['#DEE7FA', '#28467F'], ['#DDF1D2', '#2C5A1B'], ['#D3F2E8', '#0E5A47'], ['#FCE8CB', '#74460A'],
  ['#F2E2FA', '#653082'], ['#FBDEDC', '#872D2A'], ['#E4DFF4', '#4A3585'], ['#DFE6EB', '#2F3E4A'],
];
export function Avatar({ name, size = 55 }: { name: string; size?: number }) {
  const parts = name.split(' ').filter((w) => /^\p{L}/u.test(w));
  const sum = [...name].reduce((total, letter) => (total * 31 + letter.codePointAt(0)!) % 9973, 7);
  const [back, front] = TINTS[sum % TINTS.length];
  return (
    <View aria-hidden style={[s.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: back }]}>
      <T weight="semi" size={Math.round(size * 0.36)} color={front}>{`${parts[0]?.[0] ?? ''}${parts.length > 1 ? parts.at(-1)![0] : ''}`}</T>
    </View>
  );
}

/** What a page or list shows when there is nothing to show. */
export function Empty({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}><Icon name={icon} size={28} color={C.purple} /></View>
      <T accessibilityRole="header" weight="bold" size={20} style={s.center}>{title}</T>
      {Children.map(children, (child) => <View>{child}</View>)}
    </View>
  );
}

/** A window over the page. On phones it comes up from the bottom; `drawer` slides in from the left. */
export function Sheet({ open, title, onClose, children, drawer }: { open: boolean; title: string; onClose: () => void; children: ReactNode; drawer?: boolean }) {
  const wide = useWide();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[s.shade, !wide && s.shadeLow, drawer && s.shadeSide]}>
        <Pressable accessibilityLabel="Close" tabIndex={-1} style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[s.sheet, !wide && s.sheetLow, drawer && s.drawer]}>
          <View style={s.sheetTop}>
            <T accessibilityRole="header" weight="bold" size={20} style={s.grow}>{title}</T>
            <IconButton plain icon="close" label="Close" onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={s.sheetBody}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export type Option = { value: string; label: string; color?: string };
type Spot = { left: number; top?: number; bottom?: number; width: number; maxHeight: number };
/** A drop-down list. On phones the choices come up from the bottom instead. */
export function Select({ label, value, options, onChange, any }: { label: string; value: string; options: Option[]; onChange: (value: string) => void; any?: string }) {
  const [open, setOpen] = useState(false);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [find, setFind] = useState('');
  const box = useRef<ComponentRef<typeof View>>(null);
  const wide = useWide();
  const { height } = useWindowDimensions();
  const list = any === undefined ? options : [{ value: '', label: any }, ...options];
  const long = list.length > 14;
  const shown = long && find ? list.filter((o) => o.label.toLowerCase().includes(find.trim().toLowerCase())) : list;
  const close = () => { setOpen(false); setFind(''); };

  function show() {
    if (!wide) return setOpen(true);
    // Put the list under the box, or above it when there is more room there.
    box.current?.measureInWindow((x, y, w, h) => {
      const below = height - y - h - 16;
      const up = below < 260 && y > below;
      setSpot({ left: x, width: Math.max(w, 220), maxHeight: Math.min(380, up ? y - 16 : below), ...(up ? { bottom: height - y + 4 } : { top: y + h + 4 }) });
      setOpen(true);
    });
  }
  const choices = (
    <>
      {long && <SearchField label={`Find in ${label}`} placeholder="Find" value={find} onChangeText={setFind} />}
      {shown.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="button" aria-pressed={on} onPress={() => { onChange(o.value); close(); }} {...ui('press')} style={[s.option, on && s.optionOn]}>
            {o.color && <View style={[s.dot, { backgroundColor: o.color }]} />}
            <T size={15} weight={on ? 'semi' : 'text'} style={s.grow}>{o.label}</T>
            {on && <Icon name="check" size={18} color={C.purple} />}
          </Pressable>
        );
      })}
      {shown.length === 0 && <T size={15} color={C.soft} style={s.none}>Nothing found.</T>}
    </>
  );
  return (
    <>
      <Pressable ref={box} accessibilityRole="button" accessibilityLabel={label} aria-expanded={open} onPress={show} {...ui('press')} style={s.select}>
        <T size={15} numberOfLines={1} style={s.grow} weight={value ? 'semi' : 'text'}>{list.find((o) => o.value === value)?.label ?? label}</T>
        <Icon name="down" size={18} />
      </Pressable>
      {wide ? (
        <Modal visible={open} transparent animationType="none" onRequestClose={close}>
          <Pressable accessibilityLabel="Close" tabIndex={-1} style={StyleSheet.absoluteFill} onPress={close} />
          {spot && <ScrollView {...ui('thin')} style={[s.list, spot]} contentContainerStyle={s.listIn}>{choices}</ScrollView>}
        </Modal>
      ) : <Sheet open={open} title={label} onClose={close}>{choices}</Sheet>}
    </>
  );
}

/** Two or more choices side by side, one of them on. */
export function Tabs({ value, options, onChange }: { value: string; options: { value: string; label: string; count?: number }[]; onChange: (value: string) => void }) {
  return (
    <View style={s.tabs}>
      {options.map((o, i) => (
        <Pressable key={o.value} accessibilityRole="button" aria-pressed={o.value === value} onPress={() => onChange(o.value)} style={[s.half, i > 0 && s.halfNext, o.value === value && s.halfOn]}>
          <T size={14} weight="semi" color={C.nav} numberOfLines={1}>{o.label}</T>
          {o.count !== undefined && <View style={s.badge}><T size={12} weight="bold" color={C.white}>{o.count}</T></View>}
        </Pressable>
      ))}
    </View>
  );
}

/** A QR code drawn as strips, so it needs no picture files. */
export function QrCode({ text, size = 168 }: { text: string; size?: number }) {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  const n = code.getModuleCount();
  const dot = Math.max(1, Math.floor(size / (n + 8)));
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
  tight: { letterSpacing: -0.4 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row' },
  grow: { flex: 1, minWidth: 0 },
  button: { backgroundColor: C.purple, borderRadius: 6, minHeight: 44, paddingHorizontal: 18, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  quiet: { backgroundColor: C.white, borderWidth: 1, borderColor: '#B9B9C1' },
  bad: { backgroundColor: C.bad },
  dim: { opacity: 0.6 },
  icon: { width: 44, height: 44, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  field: { minHeight: 44, borderWidth: 1, borderColor: '#8E8E98', borderRadius: 6, paddingHorizontal: 12, fontSize: 16, fontFamily: F.text, color: C.ink, backgroundColor: C.white },
  tall: { minHeight: 120, paddingVertical: 10, textAlignVertical: 'top' },
  searchField: { paddingLeft: 40, paddingRight: 44 },
  searchBig: { minHeight: 56, paddingLeft: 52, fontSize: 18 },
  glass: { position: 'absolute', left: 13, top: 13 },
  glassBig: { left: 17, top: 17 },
  wipe: { position: 'absolute', right: 0, top: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  wipeBig: { top: 6, right: 6 },
  avatar: { borderWidth: 2, borderColor: C.white, alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 0 1px rgba(20,20,30,0.10)' },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 56, paddingHorizontal: 16, maxWidth: 460, alignSelf: 'center' },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.lilac, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  shade: { flex: 1, backgroundColor: 'rgba(10,12,16,0.62)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  shadeLow: { justifyContent: 'flex-end', padding: 0 },
  shadeSide: { alignItems: 'flex-start', justifyContent: 'flex-start', padding: 0 },
  sheet: { backgroundColor: C.white, borderRadius: 12, width: '100%', maxWidth: 480, maxHeight: '86%', overflow: 'hidden', boxShadow: '0 24px 64px rgba(0,0,0,0.35)' },
  sheetLow: { maxWidth: 640, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  drawer: { width: '86%', maxWidth: 340, height: '100%', maxHeight: '100%', borderRadius: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  sheetTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 20, paddingRight: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line },
  sheetBody: { padding: 20, paddingTop: 16, gap: 8 },
  select: { minHeight: 44, borderWidth: 1, borderColor: '#B9B9C1', borderRadius: 6, paddingLeft: 12, paddingRight: 10, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.white },
  list: { position: 'absolute', flexGrow: 0, backgroundColor: C.white, borderRadius: 8, borderWidth: 1, borderColor: C.line, boxShadow: '0 12px 32px rgba(20,20,30,0.22)' },
  listIn: { padding: 6, gap: 2 },
  option: { minHeight: 44, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  optionOn: { backgroundColor: C.lilac },
  none: { padding: 12 },
  dot: { width: 14, height: 14, borderRadius: 4 },
  tabs: { flexDirection: 'row', borderWidth: 1, borderColor: C.edge, borderRadius: 6, overflow: 'hidden', backgroundColor: C.white },
  half: { flexGrow: 1, minHeight: 44, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  halfNext: { borderLeftWidth: 1, borderLeftColor: C.edge },
  halfOn: { backgroundColor: C.fill, borderBottomColor: C.ink },
  badge: { minWidth: 22, height: 22, borderRadius: 11, backgroundColor: C.purple, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
});
