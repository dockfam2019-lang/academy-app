import {
  type CancelRequest,
  sessionViewSchema,
  type SessionView,
  type SignupRequest,
} from '@academy/shared';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';

// Empty means "same address as this page", which is how the deployed app works.
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? '';

// There are no accounts yet, so every visitor shares this made-up person.
const DEMO_USER_ID = 'demo-visitor';

type PageState =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'unknown' }
  | { kind: 'ready'; view: SessionView; writesOpen: boolean };

async function loadPage(sessionId: string): Promise<PageState> {
  try {
    const [sessionResponse, healthResponse] = await Promise.all([
      fetch(`${API_URL}/api/demo/sessions/${encodeURIComponent(sessionId)}?userId=${DEMO_USER_ID}`),
      fetch(`${API_URL}/api/health`),
    ]);
    // 404: no such session. 400: the address holds something that cannot be an id.
    if (sessionResponse.status === 404 || sessionResponse.status === 400) {
      return { kind: 'unknown' };
    }
    if (!sessionResponse.ok || !healthResponse.ok) return { kind: 'failed' };
    const health: { demoWrites?: boolean } = await healthResponse.json();
    return {
      kind: 'ready',
      view: sessionViewSchema.parse(await sessionResponse.json()),
      writesOpen: health.demoWrites === true,
    };
  } catch {
    return { kind: 'failed' };
  }
}

/** Sends the signup. Returns null when it worked, or a message to show. */
async function sendSignup(sessionId: string): Promise<string | null> {
  try {
    const body: SignupRequest = { sessionId, userId: DEMO_USER_ID };
    const response = await fetch(`${API_URL}/api/demo/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (response.ok) return null;
    if (response.status === 409) {
      const { error }: { error?: string } = await response.json();
      return error === 'SCHEDULE_CONFLICT'
        ? 'You already have a session at that time'
        : 'This session is not open for sign-ups.';
    }
  } catch {
    // No connection: show the same message as any other failure.
  }
  return 'Sign-up did not work. Please try again.';
}

/** Sends the cancellation. Returns null when it worked, or a message to show. */
async function sendCancel(sessionId: string): Promise<string | null> {
  try {
    const body: CancelRequest = { sessionId, userId: DEMO_USER_ID };
    const response = await fetch(`${API_URL}/api/demo/cancel`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (response.ok) return null;
  } catch {
    // No connection: show the same message as any other failure.
  }
  return 'Cancelling did not work. Please try again.';
}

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

  async function run(send: (sessionId: string) => Promise<string | null>) {
    setSending(true);
    setProblem(null);
    const message = await send(sessionId);
    if (message) setProblem(message);
    else setState(await loadPage(sessionId)); // read the saved count back
    setSending(false);
  }

  return (
    <ThemedView style={styles.page}>
      <SafeAreaView style={styles.content}>
        <ThemedView type="backgroundElement" style={styles.label}>
          <ThemedText type="smallBold">Demo with made-up data</ThemedText>
        </ThemedView>

        {state.kind === 'loading' && <ActivityIndicator accessibilityLabel="Loading" />}

        {state.kind === 'failed' && (
          <>
            <ThemedText accessibilityRole="alert">Could not load this session.</ThemedText>
            <Button title="Try again" onPress={retry} />
          </>
        )}

        {state.kind === 'unknown' && <ThemedText>We could not find that session.</ThemedText>}

        {state.kind === 'ready' && (
          <>
            <ThemedText type="subtitle" accessibilityRole="header">
              {state.view.session.title}
            </ThemedText>
            <ThemedText>
              {`${state.view.session.confirmedCount} of ${state.view.session.capacity} seats`}
            </ThemedText>

            {state.view.me && (
              <ThemedText accessibilityLiveRegion="polite">
                {state.view.me.status === 'confirmed'
                  ? 'You are signed up.'
                  : `You are number ${state.view.me.waitlistPosition} on the waitlist`}
              </ThemedText>
            )}
            {!state.writesOpen && (
              <ThemedText themeColor="textSecondary">
                Sign-ups are switched off on this public demo
              </ThemedText>
            )}
            {state.writesOpen && !state.view.me && (
              <Button
                title={sending ? 'Signing up...' : isFull(state.view) ? 'Join the waitlist' : 'Sign up'}
                disabled={sending}
                onPress={() => run(sendSignup)}
              />
            )}
            {state.writesOpen && state.view.me && (
              <Button
                title={sending ? 'Cancelling...' : 'Cancel my spot'}
                disabled={sending}
                onPress={() => run(sendCancel)}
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
