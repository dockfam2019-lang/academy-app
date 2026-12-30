// The small parts the workspace is built from: text, buttons, boxes and icons.
import { type ComponentRef, createElement, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, type PressableProps, ScrollView, type StyleProp, StyleSheet, Text, TextInput, type TextInputProps, type TextProps, View, type ViewProps, type ViewStyle } from 'react-native';

import { Select, Sheet } from '@/components/ui';
import { C, F, useWide } from '@/design';

export const isWeb = Platform.OS === 'web';
/** Styles only a browser knows, such as "sticky" or a shadow. Other platforms skip them. */
export const web = (style: Record<string, unknown>) => (isWeb ? (style as ViewStyle) : {});

/** The workspace's own quiet colours, next to the site's. */
export const W = {
  ink: '#1B2229', soft: '#56616C', faint: '#7A8590', line: '#E4E7EB', edge: '#C6CCD3', wash: '#F6F7F9', hover: '#F1F3F6',
  purple: C.purple, tint: '#F2EFFA', slate: C.slate, slateHigh: '#33404B', slateText: '#C3CBD3',
  bad: C.bad, badWash: '#FDF0EF', warn: '#7A4B00', warnWash: '#FFF5DF', warnLine: '#F1D9A5', good: '#1B6E43', goodWash: '#E6F4EB',
} as const;

type TxtProps = TextProps & { size?: number; weight?: keyof typeof F; color?: string };
export const Txt = ({ size = 14, weight = 'text', color = W.ink, style, ...rest }: TxtProps) => (
  <Text style={[{ fontFamily: F[weight], fontSize: size, lineHeight: Math.round(size * (size > 18 ? 1.3 : 1.45)), color }, style]} {...rest} />
);

// ---- Icons: 24 by 24 line drawings ----
const ICONS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5', people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.500 20c0-3.500 3-6 6.500-6s6.500 2.500 6.500 6M16 4.500a3.500 3.500 0 010 6.500M18 14.500c2 .8 3.500 2.800 3.500 5.500',
  pin: 'M12 21s-7-6.500-7-11.500a7 7 0 0114 0C19 14.500 12 21 12 21zM12 12a2.500 2.500 0 100-5 2.500 2.500 0 000 5z', tag: 'M4 4h8l8 8-8 8-8-8zM8.500 8.500h.01', star: 'M12 4l2.500 5.200 5.500.8-4 4 1 5.600-5-2.700-5 2.700 1-5.600-4-4 5.500-.8z',
  shop: 'M4 9l1.500-5h13L20 9M4 9h16M5 9v11h14V9M10 20v-6h4v6', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM9 19.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z',
  mail: 'M3.500 6h17v12h-17zM4 7l8 6 8-6', plus: 'M12 5v14M5 12h14', search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5', close: 'M6 6l12 12M18 6L6 18', down: 'M6 9l6 6 6-6', left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6',
  menu: 'M4 7h16M4 12h16M4 17h16', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4', download: 'M12 4v12M7 11l5 5 5-5M4 16v4h16v-4',
  out: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', check: 'M5 12.500l4.500 4.500L19 7.500', alert: 'M12 4l9 16H3zM12 10v4.500M12 17.300v.01', clock: 'M12 20a8 8 0 100-16 8 8 0 000 16zM12 7.500V12l3 2', swap: 'M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7', exit: 'M10 4H4v16h6M9 12h12M17 8l4 4-4 4', lock: 'M5 11h14v9H5zM8 11V8a4 4 0 018 0v3',
} as const;
export type IconName = keyof typeof ICONS;
export function Icon({ name, size = 18, color = W.soft }: { name: IconName; size?: number; color?: string }) {
  if (!isWeb) return null; // the workspace is a web page first
  return createElement('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, style: { flexShrink: 0, display: 'block' } }, createElement('path', { d: ICONS[name] }));
}

type Look = { hovered?: boolean; pressed: boolean };
/** Something to press that also shows when the mouse is over it. */
export function Press({ style, over, ...rest }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; over?: ViewStyle }) {
  return <Pressable accessibilityRole="button" style={(look) => [web({ cursor: 'pointer', transitionProperty: 'background-color, border-color', transitionDuration: '100ms' }), style, ((look as Look).hovered || look.pressed) && over]} {...rest} />;
}

const LOOKS = {
  main: { box: { backgroundColor: W.purple, borderColor: W.purple }, over: { backgroundColor: '#4A3386' }, ink: C.white },
  quiet: { box: { backgroundColor: C.white, borderColor: W.edge }, over: { backgroundColor: W.hover }, ink: W.ink },
  plain: { box: { backgroundColor: 'transparent', borderColor: 'transparent' }, over: { backgroundColor: W.hover }, ink: W.purple },
  bad: { box: { backgroundColor: W.bad, borderColor: W.bad }, over: { backgroundColor: '#8F1D17' }, ink: C.white },
  badQuiet: { box: { backgroundColor: 'transparent', borderColor: 'transparent' }, over: { backgroundColor: W.badWash }, ink: W.bad },
} as const;
export function Btn({ title, icon, look = 'quiet', onPress, disabled, busy, label, grow, hint }: {
  title: string; icon?: IconName; look?: keyof typeof LOOKS; onPress: () => void; disabled?: boolean; busy?: boolean; label?: string; grow?: boolean; hint?: string;
}) {
  const wide = useWide();
  const l = LOOKS[look];
  return (
    <Press accessibilityLabel={label ?? title} disabled={disabled || busy} onPress={onPress} over={l.over} style={[k.btn, !wide && k.btnTouch, l.box, grow && k.grow, (disabled || busy) && k.off]} {...(hint ? { title: hint } : {})}>
      {busy ? <ActivityIndicator size="small" color={l.ink} /> : icon && <Icon name={icon} size={16} color={l.ink} />}
      <Txt weight="semi" color={l.ink} numberOfLines={1}>{title}</Txt>
    </Press>
  );
}
export function IconBtn({ icon, label, onPress, color, over = { backgroundColor: W.hover } }: { icon: IconName; label: string; onPress: () => void; color?: string; over?: ViewStyle }) {
  const wide = useWide();
  return <Press accessibilityLabel={label} onPress={onPress} over={over} style={[k.iconBtn, !wide && k.iconTouch]} {...(isWeb ? { title: label } : {})}><Icon name={icon} color={color} /></Press>;
}

/** A label, a box and what to fix, in that order. */
export function Row({ label, note, problem, children, style }: { label?: string; note?: string; problem?: string | false; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[k.row, style]}>
      {label && <Txt size={13} weight="semi">{label}</Txt>}
      {children}
      {problem ? <Txt size={13} color={W.bad} accessibilityRole="alert">{problem}</Txt> : note ? <Txt size={13} color={W.soft}>{note}</Txt> : null}
    </View>
  );
}

export type InputBox = ComponentRef<typeof TextInput>;
export function Input({ label, problem, style, ...rest }: TextInputProps & { label: string; problem?: boolean; ref?: Ref<InputBox> }) {
  const wide = useWide();
  return (
    <TextInput
      accessibilityLabel={label} aria-invalid={problem || undefined} blurOnSubmit={rest.multiline ? undefined : false} placeholderTextColor={W.faint}
      style={[k.input, !wide && k.inputTouch, rest.multiline && k.tall, problem && k.inputBad, style]} {...rest}
    />
  );
}

/** A normal drop-down list. In a browser it is the browser's own, which works with any keyboard or phone. */
export function Pick({ label, value, options, onChange, width, active }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; width?: number; active?: boolean }) {
  const wide = useWide();
  if (!isWeb) return <Select label={label} value={value} options={options} onChange={onChange} />;
  const box = createElement('select', {
    'aria-label': label, value, onChange: (e: { target: { value: string } }) => onChange(e.target.value), className: 'work-pick',
    style: { height: wide ? 36 : 44, fontSize: wide ? 14 : 16, fontFamily: active ? F.semi : F.text, color: active ? W.purple : W.ink, backgroundColor: active ? W.tint : C.white, borderColor: active ? W.purple : W.edge },
  }, options.map((o) => createElement('option', { key: o.value, value: o.value }, o.label)));
  return <View style={[k.pick, width ? { width } : k.grow]}>{box}<View style={k.pickArrow}><Icon name="down" size={14} color={active ? W.purple : W.soft} /></View></View>;
}

export function DateInput({ label, value, onChange, min }: { label: string; value: string; onChange: (value: string) => void; min?: string }) {
  const wide = useWide();
  if (!isWeb) return <Input label={label} value={value} onChangeText={onChange} placeholder="2025-04-23" />;
  return createElement('input', {
    type: 'date', 'aria-label': label, value, min, onChange: (e: { target: { value: string } }) => onChange(e.target.value), className: 'work-pick',
    style: { height: wide ? 38 : 46, fontSize: wide ? 14 : 16, fontFamily: F.text, color: W.ink, backgroundColor: C.white, borderColor: W.edge, paddingRight: 10 },
  });
}

/** One of a few choices, as buttons in a row. */
export function Choice({ label, options, value, onChange }: { label: string; options: { value: string; label: string; color?: string }[]; value: string | null; onChange: (value: string) => void }) {
  const wide = useWide();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={k.wrap}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Press key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(o.value)} over={{ borderColor: W.faint }}
            style={[k.choice, !wide && k.choiceTouch, on && (o.color ? { backgroundColor: o.color, borderColor: W.ink } : k.choiceOn)]}>
            {o.color && !on && <View style={[k.dot, { backgroundColor: o.color }]} />}
            {o.color && on && <Icon name="check" size={14} color={inkOn(o.color)} />}
            <Txt weight={on ? 'semi' : 'text'} color={on ? (o.color ? inkOn(o.color) : W.purple) : W.ink}>{o.label}</Txt>
          </Press>
        );
      })}
    </View>
  );
}

export function Toggle({ label, note, value, onChange }: { label: string; note?: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <Press accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} aria-checked={value} onPress={() => onChange(!value)} style={k.toggle}>
      <View style={k.grow}><Txt weight="semi">{label}</Txt>{note && <Txt size={13} color={W.soft}>{note}</Txt>}</View>
      <View style={[k.track, value && k.trackOn]}><View style={[k.knob, value && k.knobOn]} /></View>
    </Press>
  );
}

/** Black or white, whichever is easier to read on a colour. */
export function inkOn(color: string) {
  const n = Number.parseInt(color.slice(1), 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140 ? W.ink : C.white;
}
export const Tag = ({ name, color, small }: { name: string; color: string; small?: boolean }) => (
  <View style={[k.tag, small && k.tagSmall, { backgroundColor: color }]}><Txt size={12} weight="semi" color={inkOn(color)} numberOfLines={1}>{name}</Txt></View>
);

export function Note({ tone = 'warn', children, icon }: { tone?: 'warn' | 'bad' | 'good' | 'calm'; children: ReactNode; icon?: IconName }) {
  const [wash, ink] = { warn: [W.warnWash, W.warn], bad: [W.badWash, W.bad], good: [W.goodWash, W.good], calm: [W.wash, W.soft] }[tone];
  return (
    <View accessibilityRole={tone === 'bad' ? 'alert' : undefined} style={[k.note, { backgroundColor: wash }]}>
      <View style={k.noteIcon}><Icon name={icon ?? (tone === 'good' ? 'check' : 'alert')} size={16} color={ink} /></View>
      <View style={k.grow}>{typeof children === 'string' ? <Txt size={13} color={ink}>{children}</Txt> : children}</View>
    </View>
  );
}

export function Empty({ icon, title, text, children }: { icon: IconName; title: string; text: string; children?: ReactNode }) {
  return (
    <View style={k.empty}>
      <View style={k.emptyIcon}><Icon name={icon} size={24} color={W.purple} /></View>
      <Txt size={17} weight="bold">{title}</Txt>
      <Txt color={W.soft} style={k.emptyText}>{text}</Txt>
      {children && <View style={[k.wrap, k.emptyButtons]}>{children}</View>}
    </View>
  );
}

/** The top of every page: what it is, and what you can do here. */
export function Head({ title, note, children, onBack, back = 'Back' }: { title: string; note?: string; children?: ReactNode; onBack?: () => void; back?: string }) {
  const wide = useWide();
  return (
    <View style={[k.head, !wide && k.headLow]}>
      {onBack && <View style={k.back}><IconBtn icon="left" label={back} onPress={onBack} /></View>}
      <View style={k.grow}><Txt size={wide ? 22 : 20} weight="bold" accessibilityRole="header">{title}</Txt>{note && <Txt size={13} color={W.soft}>{note}</Txt>}</View>
      {children && <View style={k.wrap}>{children}</View>}
    </View>
  );
}

/** A window over the page that asks something. The keyboard's Esc closes it. */
export function Dialog({ open, title, onClose, children, wide }: { open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  if (!isWeb) return <Sheet open={open} title={title} onClose={onClose}>{children}</Sheet>;
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={k.shade}>
        <Pressable accessibilityLabel="Close" tabIndex={-1} style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[k.dialog, wide && { maxWidth: 620 }]}>
          <View style={k.dialogTop}><Txt size={18} weight="bold" accessibilityRole="header" style={k.grow}>{title}</Txt><IconBtn icon="close" label="Close" onPress={onClose} /></View>
          <ScrollView contentContainerStyle={k.dialogBody}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export const Panel = ({ style, ...rest }: ViewProps) => <View style={[k.panel, style]} {...rest} />;

const k = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  btn: { height: 36, borderRadius: 6, borderWidth: 1, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  btnTouch: { height: 44, paddingHorizontal: 15 },
  off: { opacity: 0.55 },
  iconBtn: { width: 34, height: 34, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  iconTouch: { width: 44, height: 44 },
  row: { gap: 6 },
  input: { height: 38, borderWidth: 1, borderColor: W.edge, borderRadius: 6, paddingHorizontal: 11, fontSize: 14, fontFamily: F.text, color: W.ink, backgroundColor: C.white, ...web({ outlineStyle: 'none', transitionProperty: 'border-color, box-shadow', transitionDuration: '100ms' }) },
  inputTouch: { height: 44, fontSize: 16 },
  inputBad: { borderColor: W.bad },
  tall: { height: 112, paddingVertical: 9, lineHeight: 21, textAlignVertical: 'top', ...web({ resize: 'vertical' }) },
  pick: { justifyContent: 'center' },
  pickArrow: { position: 'absolute', right: 10, pointerEvents: 'none' },
  choice: { height: 34, borderRadius: 6, borderWidth: 1, borderColor: W.edge, backgroundColor: C.white, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 7 },
  choiceTouch: { height: 44 },
  choiceOn: { backgroundColor: W.tint, borderColor: W.purple },
  dot: { width: 12, height: 12, borderRadius: 3 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 44, borderRadius: 6 },
  track: { width: 38, height: 22, borderRadius: 11, backgroundColor: W.edge, padding: 2 },
  trackOn: { backgroundColor: W.purple },
  knob: { width: 18, height: 18, borderRadius: 9, backgroundColor: C.white },
  knobOn: { marginLeft: 16 },
  tag: { borderRadius: 4, paddingHorizontal: 7, paddingVertical: 2, alignSelf: 'flex-start', maxWidth: '100%' },
  tagSmall: { paddingVertical: 1 },
  note: { flexDirection: 'row', gap: 9, borderRadius: 6, padding: 10 },
  noteIcon: { paddingTop: 1 },
  empty: { alignItems: 'center', paddingVertical: 72, paddingHorizontal: 24, gap: 6 },
  emptyIcon: { width: 52, height: 52, borderRadius: 14, backgroundColor: W.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  emptyText: { textAlign: 'center', maxWidth: 420 },
  emptyButtons: { marginTop: 14, justifyContent: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 24, minHeight: 72, paddingVertical: 14 },
  headLow: { paddingHorizontal: 16, minHeight: 64, paddingVertical: 10 },
  back: { marginLeft: -10, marginRight: -6 },
  shade: { flex: 1, backgroundColor: '#1B2229A6', alignItems: 'center', justifyContent: 'center', padding: 16 },
  dialog: { width: '100%', maxWidth: 460, maxHeight: '88%', borderRadius: 10, backgroundColor: C.white, ...web({ boxShadow: '0 18px 50px rgba(0,0,0,.3)' }) },
  dialogTop: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 22, paddingRight: 12, paddingTop: 12 },
  dialogBody: { paddingHorizontal: 22, paddingTop: 6, paddingBottom: 22, gap: 14 },
  panel: { borderWidth: 1, borderColor: W.line, borderRadius: 8, backgroundColor: C.white },
});

/** Page-wide rules a style object cannot say: the focus ring and the browser's own boxes. */
export const CSS = `
[role=button]:focus-visible,[role=radio]:focus-visible,[role=checkbox]:focus-visible,[role=switch]:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid ${W.purple}!important;outline-offset:1px!important}
#sidebar [role=button]:focus-visible,#sidebar button:focus-visible{outline-color:#fff!important;outline-offset:-2px!important}
.work-pick{appearance:none;-webkit-appearance:none;width:100%;box-sizing:border-box;border:1px solid;border-radius:6px;padding:0 28px 0 10px;text-overflow:ellipsis;cursor:pointer;margin:0}
.work-pick:focus,input:focus,textarea:focus{outline:none!important;border-color:${W.purple}!important;box-shadow:0 0 0 3px ${W.purple}2B!important}`;
