import type { SessionView } from '@academy/shared';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { change, loadPage, type PageState } from '@/lib/demo-api';

function isFull({ session }: SessionView) {
  return session.confirmedCount >= session.capacity;
}

export function DemoSession({ sessionId }: { sessionId: string }) {
  const [state, setState] = useState<PageState>({ kind: 'loading' });
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadPage(sessionId).then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, [sessionId]);

  async function retry() {
    setState({ kind: 'loading' });
    setState(await loadPage(sessionId));
  }

  async function run(action: 'signup' | 'cancel') {
    setSending(true);
    setProblem(null);
    const next = await change(action, sessionId, state);
    setState(next.state);
    setProblem(next.problem);
    setSending(false);
  }

  const cancelled = state.kind === 'ready' && state.view.session.status === 'cancelled';
  const canWrite = state.kind === 'ready' && state.writesOpen && !cancelled;

  return (
    <ThemedView style={styles.page}>
      <SafeAreaView style={styles.content}>
        <ThemedView type="backgroundElement" style={styles.label}>
          <ThemedText type="smallBold">Demo with made-up data</ThemedText>
        </ThemedView>

        {state.kind === 'loading' && <ActivityIndicator accessibilityLabel="Loading" />}

        {state.kind === 'failed' && (
          <>
            <ThemedText accessibilityRole="alert">{state.message}</ThemedText>
            <Button title="Try again" onPress={retry} />
          </>
        )}

        {state.kind === 'unknown' && <ThemedText>We could not find that session.</ThemedText>}

        {state.kind === 'ready' && (
          <>
            <ThemedText type="subtitle" accessibilityRole="header">
              {state.view.session.title}
            </ThemedText>
            {!cancelled && (
              <ThemedText>
                {`${state.view.session.confirmedCount} of ${state.view.session.capacity} seats`}
              </ThemedText>
            )}

            {cancelled && (
              <ThemedText accessibilityLiveRegion="polite">This session was cancelled</ThemedText>
            )}
            {!cancelled && state.view.me && (
              <ThemedText accessibilityLiveRegion="polite">
                {state.view.me.status === 'confirmed'
                  ? 'You are signed up.'
                  : `You are number ${state.view.me.waitlistPosition} on the waitlist`}
              </ThemedText>
            )}
            {!cancelled && !state.writesOpen && (
              <ThemedText themeColor="textSecondary">
                Sign-ups are switched off on this public demo
              </ThemedText>
            )}
            {canWrite && !state.view.me && (
              <Button
                title={sending ? 'Signing up...' : isFull(state.view) ? 'Join the waitlist' : 'Sign up'}
                disabled={sending}
                onPress={() => run('signup')}
              />
            )}
            {canWrite && state.view.me && (
              <Button
                title={sending ? 'Cancelling...' : 'Cancel my spot'}
                disabled={sending}
                onPress={() => run('cancel')}
              />
            )}
            {problem && <ThemedText accessibilityRole="alert">{problem}</ThemedText>}
          </>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

function Button(props: { title: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [styles.button, (pressed || props.disabled) && styles.dimmed]}>
      <ThemedText style={styles.buttonText}>{props.title}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
  },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    padding: Spacing.four,
    gap: Spacing.three,
    alignItems: 'flex-start',
  },
  label: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.two,
  },
  button: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.two,
  },
  buttonText: {
    color: '#ffffff',
  },
  dimmed: {
    opacity: 0.6,
  },
});
