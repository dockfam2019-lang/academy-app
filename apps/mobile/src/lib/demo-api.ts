// Talks to the API for the demo page. Kept apart from the page itself so it can
// be tested without a browser: see test/demo-api.test.mjs.
import {
  type CancelRequest,
  scheduleViewSchema,
  type SessionView,
  sessionViewSchema,
  type SignupRequest,
} from '@academy/shared';

// Empty means "same address as this page", which is how the deployed app works.
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? '';

// There are no accounts yet, so every visitor shares this made-up person.
const DEMO_USER_ID = 'demo-visitor';

// How long to wait for an answer before giving up on it.
const TIMEOUT_MS = 10_000;

export type PageState =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string } // the page offers "Try again"
  | { kind: 'unknown' }
  | { kind: 'ready'; view: SessionView; writesOpen: boolean };

/** Sends a request and reads the whole answer. Throws if none arrives in time. */
async function request(path: string, init: RequestInit = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('no answer in time')), TIMEOUT_MS);
  try {
    const response = await fetch(`${API_URL}${path}`, { ...init, signal: controller.signal });
    const body: unknown = await response.json().catch((error) => {
      if (controller.signal.aborted) throw error;
      return null; // an answer without JSON, for example an error page
    });
    return { ok: response.ok, status: response.status, body };
  } finally {
    clearTimeout(timer);
  }
}

export async function loadPage(sessionId: string): Promise<PageState> {
  try {
    const [session, health] = await Promise.all([
      request(`/api/demo/sessions/${encodeURIComponent(sessionId)}?userId=${DEMO_USER_ID}`),
      request('/api/health'),
    ]);
    // 404: no such session. 400: the address holds something that cannot be an id.
    if (session.status === 404 || session.status === 400) return { kind: 'unknown' };
    if (session.ok && health.ok) {
      return {
        kind: 'ready',
        view: sessionViewSchema.parse(session.body),
        writesOpen: (health.body as { demoWrites?: boolean } | null)?.demoWrites === true,
      };
    }
  } catch {
    // No connection, no answer in time, or an answer we do not understand.
  }
  return { kind: 'failed', message: 'Could not load this session.' };
}

export type ScheduleState =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; sessions: SessionView[]; writesOpen: boolean };

export async function loadSchedule(): Promise<ScheduleState> {
  try {
    const [schedule, health] = await Promise.all([
      request(`/api/demo/schedule?userId=${DEMO_USER_ID}`),
      request('/api/health'),
    ]);
    if (schedule.ok && health.ok) {
      return {
        kind: 'ready',
        sessions: scheduleViewSchema.parse(schedule.body).sessions,
        writesOpen: (health.body as { demoWrites?: boolean } | null)?.demoWrites === true,
      };
    }
  } catch {
    // Same as above: nothing useful arrived.
  }
  return { kind: 'failed' };
}

export type Action = 'signup' | 'cancel';

const TEXT = {
  signup: {
    saved: 'Your sign-up was saved, but we could not load the page again.',
    unsure: 'We could not check whether your sign-up was saved.',
    notSaved: 'We did not get an answer. You are not signed up right now. Please try again.',
    refused: 'Sign-up did not work. Please try again.',
  },
  cancel: {
    saved: 'Your spot was cancelled, but we could not load the page again.',
    unsure: 'We could not check whether your spot was cancelled.',
    notSaved: 'We did not get an answer. You still have your spot right now. Please try again.',
    refused: 'Cancelling did not work. Please try again.',
  },
};

// What the server did with the request. "unsure" means it may or may not have
// saved it: no answer arrived, or the server failed (5xx) along the way.
type Outcome = { kind: 'saved' } | { kind: 'unsure' } | { kind: 'refused'; reason?: string };

async function send(action: Action, sessionId: string): Promise<Outcome> {
  try {
    const body: SignupRequest | CancelRequest = { sessionId, userId: DEMO_USER_ID };
    const answer = await request(`/api/demo/${action}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (answer.ok) return { kind: 'saved' };
    if (answer.status >= 500) return { kind: 'unsure' };
    return { kind: 'refused', reason: (answer.body as { error?: string } | null)?.error };
  } catch {
    return { kind: 'unsure' };
  }
}

/**
 * Signs up or cancels, then reads the saved state back and returns what to show.
 * The saved state always wins over what we think happened to the request.
 */
export async function change(
  action: Action,
  sessionId: string,
  before: PageState,
): Promise<{ state: PageState; problem: string | null }> {
  const text = TEXT[action];
  const outcome = await send(action, sessionId);
  const state = await loadPage(sessionId);

  if (state.kind === 'failed') {
    if (outcome.kind === 'refused') return { state: before, problem: refusal(outcome.reason, text) };
    return { state: { kind: 'failed', message: text[outcome.kind] }, problem: null };
  }
  // The page itself explains an unknown or cancelled session.
  if (state.kind !== 'ready' || state.view.session.status === 'cancelled') {
    return { state, problem: null };
  }
  if (outcome.kind === 'refused') return { state, problem: refusal(outcome.reason, text) };
  if (outcome.kind === 'unsure') {
    const happened = action === 'signup' ? state.view.me !== null : state.view.me === null;
    return { state, problem: happened ? null : text.notSaved };
  }
  return { state, problem: null };
}

function refusal(reason: string | undefined, text: { refused: string }) {
  if (reason === 'SCHEDULE_CONFLICT') return 'You already have a session at that time';
  if (reason === 'NOT_OPEN') return 'This session is not open for sign-ups.';
  if (reason === 'CANCELLED') return 'This session was cancelled.';
  return text.refused;
}
