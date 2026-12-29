import { type Href, Link } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, type StyleProp, StyleSheet, Text, type TextProps, View, type ViewStyle } from 'react-native';

import { C, F, MAX, useWide } from '@/design';
import { useSchedule } from '@/lib/schedule';

type Props = TextProps & { size?: number; weight?: keyof typeof F; color?: string };

export function T({ size = 16, weight = 'text', color = C.ink, style, ...rest }: Props) {
  const tight = size >= 24;
  return (
    <Text
      style={[{ fontFamily: F[weight], fontSize: size, lineHeight: Math.round(size * (tight ? 1.08 : 1.45)), letterSpacing: tight ? -size * 0.025 : 0, color }, style]}
      {...rest}
    />
  );
}

/** Keeps content in a readable column with space at the sides. */
export function Wrap({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.wrap, style]}>{children}</View>;
}

export function Page({ children }: { children: ReactNode }) {
  return (
    <ScrollView style={s.page} contentContainerStyle={s.pageInner}>
      {children}
      <Wrap style={s.foot}>
        <T size={14} color={C.soft}>Sample event with made-up classes and speakers. Times are Mountain Time.</T>
      </Wrap>
    </ScrollView>
  );
}

export function Go({ href, children, style, label }: { href: Href; children: ReactNode; style?: StyleProp<ViewStyle>; label?: string }) {
  return (
    <Link href={href} asChild>
      <Pressable accessibilityLabel={label} style={StyleSheet.flatten(style)}>{children}</Pressable>
    </Link>
  );
}

export function Button({ title, onPress, disabled, quiet }: { title: string; onPress: () => void; disabled?: boolean; quiet?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.button, quiet && s.quiet, (pressed || disabled) && s.dim]}>
      <T weight="bold" size={17} color={quiet ? C.ink : C.white}>{title}</T>
    </Pressable>
  );
}

/** Shows loading or a retry until the schedule is here. */
export function WaitForSchedule() {
  const { state, reload } = useSchedule();
  return (
    <Wrap style={s.waiting}>
      {state.kind === 'failed' ? (
        <>
          <T accessibilityRole="alert" size={18}>We could not load the schedule.</T>
          <Button title="Try again" onPress={reload} />
        </>
      ) : (
        <ActivityIndicator color={C.blue} accessibilityLabel="Loading" />
      )}
    </Wrap>
  );
}

export function Heading({ title, note }: { title: string; note?: string }) {
  const wide = useWide();
  return (
    <View style={s.heading}>
      <T accessibilityRole="header" weight="heavy" size={wide ? 52 : 38}>{title}</T>
      {note && <T size={17} color={C.soft}>{note}</T>}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { width: '100%', maxWidth: MAX, alignSelf: 'center', paddingHorizontal: 20 },
  page: { flex: 1, backgroundColor: C.white },
  pageInner: { flexGrow: 1 },
  foot: { paddingTop: 48, paddingBottom: 36, marginTop: 'auto' },
  button: { backgroundColor: C.blue, borderRadius: 12, minHeight: 52, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
  quiet: { backgroundColor: C.white, borderWidth: 2, borderColor: C.ink },
  dim: { opacity: 0.6 },
  waiting: { paddingVertical: 64, gap: 16, alignItems: 'flex-start' },
  heading: { paddingTop: 36, paddingBottom: 20, gap: 8 },
});
