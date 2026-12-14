/**
 * Your data (GDPR): pure helpers for the export and for account deletion.
 * Firestore and Storage access lives in accountFunctions.ts.
 */

/** Export links stay valid this long (the longest a v4 signed URL can live). */
export const EXPORT_LINK_DAYS = 7;
export const EXPORTS_PER_DAY = 2;

type Plain = null | boolean | number | string | Plain[] | { [k: string]: Plain };

/** Turns Firestore values (Timestamps, nested maps) into plain JSON. */
export function toPlain(v: unknown): Plain {
  if (v === null || v === undefined) return null;
  if (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') return v;
  if (Array.isArray(v)) return v.map(toPlain);
  if (typeof v === 'object') {
    const o = v as { toDate?: () => Date; latitude?: number; path?: string };
    if (typeof o.toDate === 'function') return o.toDate().toISOString();
    if (typeof o.path === 'string' && 'firestore' in (v as object)) return o.path;
    const out: { [k: string]: Plain } = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) out[k] = toPlain(val);
    return out;
  }
  return String(v);
}

/** Keeps only the listed keys of a document. */
export function pick(d: Record<string, unknown> | undefined, keys: string[]): Record<string, Plain> {
  const out: Record<string, Plain> = {};
  if (!d) return out;
  for (const k of keys) if (k in d) out[k] = toPlain(d[k]);
  return out;
}

/**
 * Another person appears in your export only by first name, never by id,
 * so the file holds your data and not theirs.
 */
export function otherPerson(firstName: unknown): string {
  return typeof firstName === 'string' && firstName.length > 0 ? firstName : 'Someone';
}

export const README = `Your Study Buddy data

This archive holds everything Study Buddy stores about you:

- data.json: your account, profile, settings, study requests, matches,
  the messages and study sessions you sent, people you blocked or skipped,
  your Pro status and your approximate location cell (about 1 km).
- photos/: your profile photos as we store them (re-encoded, without metadata).

Other people appear only by first name. Messages other people sent you are
their data, so they are not included.

Questions about your data: use "Help and contact" in the app's Settings.
`;
