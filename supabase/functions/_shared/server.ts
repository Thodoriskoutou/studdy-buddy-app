/**
 * Shared server pieces for the Edge Functions (Deno): the service-role
 * client, errors the app understands, rate limits, Pro and admin checks,
 * signed photo links and the card shape.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import type { Fit } from './match.ts';
import { photoPath } from './photos.ts';
import { isActiveEntitlement } from './pro.ts';

export const env = (name: string, fallback?: string): string => {
  const v = Deno.env.get(name) ?? fallback;
  if (v === undefined) throw new Error(`${name} is not set`);
  return v;
};

let client: SupabaseClient | undefined;
/** Service-role client: bypasses row level security, so every handler checks access itself. */
export const db = (): SupabaseClient =>
  (client ??= createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  }));

/** The same codes the app checked with Firebase, so its error handling stays the same. */
export type ErrorCode =
  | 'invalid-argument'
  | 'failed-precondition'
  | 'not-found'
  | 'permission-denied'
  | 'unauthenticated'
  | 'resource-exhausted'
  | 'unavailable'
  | 'internal';

const STATUS: Record<ErrorCode, number> = {
  'invalid-argument': 400,
  'failed-precondition': 400,
  'not-found': 404,
  'permission-denied': 403,
  unauthenticated: 401,
  'resource-exhausted': 429,
  unavailable: 503,
  internal: 500,
};

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
  get status() {
    return STATUS[this.code];
  }
}

type PgError = { message: string; details?: string | null; hint?: string | null; code?: string };

/**
 * Turns an error raised by one of our SQL functions (message = code,
 * detail = text, hint = reason) into an ApiError. Anything else is internal.
 */
export function fromPg(e: PgError): ApiError {
  if (e.message in STATUS) {
    const [reason, extra] = (e.hint ?? '').split(':');
    const details: Record<string, unknown> | undefined = reason ? { reason } : undefined;
    if (details && extra) details.nextAt = Number(extra);
    return new ApiError(e.message as ErrorCode, e.details ?? 'Something went wrong.', details);
  }
  console.error('database error', e.code, e.message);
  return new ApiError('internal', 'Something went wrong. Try again.');
}

/** Calls a SQL function and throws an ApiError on failure. */
export async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(name, args);
  if (error) throw fromPg(error);
  return data as T;
}

/** Throws on a database error (for plain table reads and writes). */
export function must<T>(res: { data: T; error: PgError | null }): T {
  if (res.error) throw fromPg(res.error);
  return res.data;
}

export function requireString(v: unknown, field: string): string {
  if (typeof v !== 'string' || v.length === 0 || v.length > 300) throw new ApiError('invalid-argument', `${field} is missing.`);
  return v;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function requireUuid(v: unknown, field: string): string {
  if (typeof v !== 'string' || !UUID.test(v)) throw new ApiError('invalid-argument', `${field} is missing.`);
  return v;
}

/** Deterministic id for a pair of users, matching public.pair_id() in SQL. */
export const pairId = (a: string, b: string) => (a < b ? `${a}_${b}` : `${b}_${a}`);

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
}

/** Fixed-window rate limit; keys are hashed so ids are never stored in the clear. */
export async function limit(key: string, max: number, windowSeconds: number, message = 'Too many attempts. Try again later.') {
  if (!(await allowed(key, max, windowSeconds))) throw new ApiError('resource-exhausted', message);
}

export async function allowed(key: string, max: number, windowSeconds: number): Promise<boolean> {
  return rpc<boolean>('rate_limit_allow', { k: await sha256(key), max_count: max, window_seconds: windowSeconds });
}

/** Pro comes only from entitlements, written from RevenueCat on the server. */
export async function isPro(uid: string): Promise<boolean> {
  const row = must(await db().from('entitlements').select('pro, expires_at').eq('id', uid).maybeSingle());
  return isActiveEntitlement(row ? { pro: row.pro, expiresAt: row.expires_at } : null);
}

export async function requirePro(uid: string) {
  if (!(await isPro(uid))) throw new ApiError('permission-denied', 'This is part of Study Buddy Pro.', { reason: 'pro' });
}

/** Admins are listed by hand in the admins table (no admin claims in tokens). */
export async function requireAdmin(uid: string) {
  const row = must(await db().from('admins').select('id').eq('id', uid).maybeSingle());
  if (!row) throw new ApiError('permission-denied', 'Not available.');
}

/** Signed photo links last 15 minutes; the app asks again when they expire. */
export const URL_TTL_SECONDS = 15 * 60;

/** Signs short-lived links for several people's photos in one call. */
export async function signPhotos(sets: { uid: string; ids: string[] }[]): Promise<Map<string, { id: string; url: string }[]>> {
  const paths = sets.flatMap((s) => s.ids.map((id) => photoPath(s.uid, id)));
  const byPath = new Map<string, string>();
  if (paths.length > 0) {
    const { data, error } = await db().storage.from('photos').createSignedUrls(paths, URL_TTL_SECONDS);
    if (error) throw new ApiError('unavailable', 'Photos are not available right now.');
    for (const d of data ?? []) if (d.path && d.signedUrl) byPath.set(d.path, d.signedUrl);
  }
  const out = new Map<string, { id: string; url: string }[]>();
  for (const s of sets) {
    out.set(
      s.uid,
      s.ids.flatMap((id) => {
        const url = byPath.get(photoPath(s.uid, id));
        return url ? [{ id, url }] : [];
      }),
    );
  }
  return out;
}

/** A profiles row (the columns the api reads). */
export type ProfileRow = {
  id: string;
  first_name: string;
  age: number;
  school_type: string;
  school: string;
  programme: string;
  level: string;
  bio: string;
  strong: string[];
  weak: string[];
  tags: string[];
  photos: string[];
  visible?: boolean;
  paused?: boolean;
  boost_until?: string | null;
};

export const PROFILE_COLUMNS = 'id, first_name, age, school_type, school, programme, level, bio, strong, weak, tags, photos, visible, paused, boost_until';

/** How many photos a card carries links for. The rest load on the full profile. */
export const PHOTOS_PER_CARD = 3;

export type CardExtra = { distance?: string | null; online?: boolean; wantsYou?: boolean; photos?: number };

/** The card shape the app shows in Discover, Requests and profiles. */
export async function cardsFor(items: { row: ProfileRow; fit: Fit; extra?: CardExtra }[]) {
  const signed = await signPhotos(
    items.map(({ row, extra }) => ({ uid: row.id, ids: (row.photos ?? []).slice(0, extra?.photos ?? PHOTOS_PER_CARD) })),
  );
  return items.map(({ row, fit, extra = {} }) => ({
    uid: row.id,
    firstName: row.first_name,
    age: row.age,
    schoolType: row.school_type,
    school: row.school,
    programme: row.programme,
    level: row.level,
    bio: row.bio ?? '',
    strong: row.strong ?? [],
    weak: row.weak ?? [],
    tags: row.tags ?? [],
    photos: signed.get(row.id) ?? [],
    photoCount: (row.photos ?? []).length,
    fit,
    distance: extra.distance ?? null,
    online: extra.online ?? false,
    wantsYou: extra.wantsYou ?? false,
  }));
}

export async function profileOf(uid: string): Promise<ProfileRow | null> {
  return must(await db().from('profiles').select(PROFILE_COLUMNS).eq('id', uid).maybeSingle()) as ProfileRow | null;
}

export async function firstNameOf(uid: string): Promise<string | undefined> {
  const row = must(await db().from('profiles').select('first_name').eq('id', uid).maybeSingle());
  return row?.first_name ?? undefined;
}

/** Runs work after the response is sent (push notifications), where the runtime allows it. */
export function background(p: Promise<unknown>) {
  const rt = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
  if (rt) rt.waitUntil(p);
  else p.catch(() => {});
}
