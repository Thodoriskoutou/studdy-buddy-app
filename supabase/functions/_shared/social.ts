/**
 * Pure helpers for requests, matches and chat (no database here, so they
 * can be unit-tested).
 */

export const FREE_REQUESTS_PER_DAY = 15;
export const MESSAGES_PER_MINUTE = 30;
export const MAX_MESSAGE = 2000;
export const MAX_PLACE = 80;
/** Contact details are flagged in the first messages of a chat (security plan, "Chat safety"). */
export const FLAG_FIRST_MESSAGES = 20;

/** One request per direction per pair, so repeats are idempotent. */
export const requestId = (from: string, to: string) => `${from}_${to}`;

/** UTC calendar day, used for the daily free reveal and request quota. */
export const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);

export type ContactFlag = 'phone' | 'email' | 'link' | 'handle';

const PHONE = /(?:\+|00)?\d[\d\s().-]{6,}\d/;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]{2,}/;
const LINK = /\bhttps?:\/\/|\bwww\.|\b[\w-]+\.(?:com|net|org|gr|io|me|app|ly|co|eu|uk|de|link|gg)\b/i;
const HANDLE = /(?:^|\s)@[\w.]{3,}|\b(?:insta(?:gram)?|snap(?:chat)?|whats ?app|telegram|tiktok|discord|signal)\b/i;

/**
 * Spots contact details so the other person sees a gentle safety note. It
 * never blocks the message: moving off the app is their choice.
 */
export function contactFlag(text: string): ContactFlag | null {
  if (EMAIL.test(text)) return 'email';
  const digits = text.match(PHONE)?.[0].replace(/\D/g, '') ?? '';
  if (digits.length >= 8 && digits.length <= 15) return 'phone';
  if (LINK.test(text)) return 'link';
  if (HANDLE.test(text)) return 'handle';
  return null;
}

export function cleanMessage(raw: unknown): string {
  if (typeof raw !== 'string') throw new Error('Message must be text');
  const t = raw.replace(/\r\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim();
  if (t.length === 0 || t.length > MAX_MESSAGE) throw new Error(`Message must be 1–${MAX_MESSAGE} characters`);
  return t;
}

export type SessionInput = { at: Date; place: string; learn: string; teach: string };

/**
 * A study session must be in the next 60 days, with a short place. The subjects are optional:
 * in a one-way match one of you has nothing to teach the other.
 */
export function validateSession(raw: unknown, now = new Date()): SessionInput {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const at = typeof r.at === 'string' ? new Date(r.at) : new Date(NaN);
  if (Number.isNaN(at.getTime())) throw new Error('Pick a date and time');
  if (at.getTime() < now.getTime() - 5 * 60_000) throw new Error('That time has already passed');
  if (at.getTime() > now.getTime() + 60 * 86_400_000) throw new Error('Pick a time in the next 60 days');
  const text = (v: unknown, field: string, max: number) => {
    if (typeof v !== 'string') throw new Error(`${field} is missing`);
    const s = v.replace(/\s+/g, ' ').trim();
    if (s.length === 0 || s.length > max) throw new Error(`${field} must be 1–${max} characters`);
    return s;
  };
  const subject = (v: unknown) => {
    if (v == null || v === '') return '';
    return text(v, 'Subject', 60);
  };
  return { at, place: text(r.place, 'Place', MAX_PLACE), learn: subject(r.learn), teach: subject(r.teach) };
}

/** Lock-screen text never includes message content (privacy). */
export function pushText(kind: 'request' | 'match' | 'message' | 'session' | 'sessionAccepted', name?: string) {
  switch (kind) {
    case 'request':
      return { title: 'Someone wants to study with you', body: 'Open Requests to see who.' };
    case 'match':
      return { title: `You and ${name} matched`, body: 'Say hi or propose a study session.' };
    case 'message':
      return { title: name ?? 'New message', body: 'Sent you a message' };
    case 'session':
      return { title: `${name} proposed a study session`, body: 'Open the chat to accept.' };
    case 'sessionAccepted':
      return { title: `${name} accepted your study session`, body: 'See you there!' };
  }
}
