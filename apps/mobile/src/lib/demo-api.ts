// Talks to the API for the demo page. Kept apart from the page itself so it can
// be tested without a browser: see test/demo-api.test.mjs.
import {
  type CancelRequest,
  eventListSchema,
  type EventList,
  type EventView,
  eventViewSchema,
  type NewEvent,
  type SessionView,
  sessionViewSchema,
  type SignupRequest,
} from '@academy/shared';

// Empty means "same address as this page", which is how the deployed app works.
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? '';

// There are no accounts yet, so every visitor shares this made-up person.
export const DEMO_USER_ID = 'demo-visitor';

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

export type EventState =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'none'; organizer: boolean } // there is no event to show yet
  | { kind: 'ready'; view: EventView };

export async function loadEvent(): Promise<EventState> {
  try {
    const answer = await request(`/api/event?userId=${DEMO_USER_ID}`);
    if (answer.ok) return { kind: 'ready', view: eventViewSchema.parse(answer.body) };
    const body = answer.body as { error?: string; organizer?: boolean } | null;
    if (body?.error === 'NO_EVENT') return { kind: 'none', organizer: body.organizer === true };
  } catch {
    // Same as above: nothing useful arrived.
  }
  return { kind: 'failed' };
}

export const calendarUrl = (mine: boolean) =>
  `${API_URL}/api/event/calendar.ics${mine ? `?mine=1&userId=${DEMO_USER_ID}` : ''}`;

export type Saved = { ok: true; clashes?: number; id?: string; name?: string } | { ok: false; error: string; fields?: string[] };

/**
 * Saves, deletes or sends something else than a sign-up. Path starts after /api/event.
 * With an eventId, the server refuses if another event has been put on show since.
 */
export async function save(method: 'PUT' | 'POST' | 'DELETE', path: string, body?: unknown, eventId?: string): Promise<Saved> {
  try {
    const answer = await request(`/api/event${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(eventId && { 'x-event-id': eventId }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = answer.body as { error?: string; fields?: string[]; clashes?: number; id?: string; name?: string } | null;
    if (answer.ok) return { ok: true, clashes: data?.clashes, id: data?.id, name: data?.name };
    return { ok: false, error: data?.error ?? 'FAILED', fields: data?.fields };
  } catch {
    return { ok: false, error: 'NO_ANSWER' };
  }
}

export type Message = { id: string; name: string; reply: string; text: string };
/** The messages people sent, or null if they could not be loaded. */
export async function loadMessages(): Promise<Message[] | null> {
  const answer = await request('/api/event/admin/messages').catch(() => null);
  return answer?.ok ? (answer.body as Message[]) : null;
}

/** Every event an organizer can switch to, or null if they could not be loaded. */
export async function loadEvents(): Promise<EventList | null> {
  try {
    const answer = await request('/api/event/admin/events');
    return answer.ok ? eventListSchema.parse(answer.body) : null;
  } catch {
    return null;
  }
}
/** Opens the workspace with the key from a private link. The server answers with a cookie. */
export const signIn = (key: string) => save('POST', '/login', { key });
export const signOut = () => save('POST', '/logout');
export const startEvent = (event: NewEvent) => save('POST', '/admin/new-event', event);
export const showEvent = (id: string) => save('POST', `/admin/show/${id}`);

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
    const answer = await request(`/api/event/${action}`, {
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
  if (reason === 'FROZEN') return 'Schedules are frozen. The event planner has paused changes for now.';
  if (reason === 'PINNED') return 'The event planner set this session for you, so it cannot be changed here.';
  if (reason === 'TICKET') return 'This session needs a ticket or registration. Contact the event planner.';
  if (reason === 'STARTED') return 'This session has already started.';
  if (reason === 'ENDED') return 'This session has already ended.';
  if (reason === 'TYPE_LIMIT') return 'You have reached the limit for this type of session. Remove one to add another.';
  return text.refused;
}
