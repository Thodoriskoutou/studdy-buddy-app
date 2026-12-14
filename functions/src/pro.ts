/**
 * Study Buddy Pro (pure helpers, unit-tested).
 * RevenueCat is the source of truth; entitlements/{uid} is our server-side copy.
 */

/** The RevenueCat entitlement identifier that unlocks Pro. */
export const PRO_ENTITLEMENT = 'pro';
export const BOOST_HOURS = 24;
/** One exam boost a week. */
export const BOOST_EVERY_DAYS = 7;

export type Entitlement = {
  pro: boolean;
  /** ms since epoch, or null for a lifetime purchase. */
  expiresAt: number | null;
  productId: string | null;
  store: string | null;
};

type RcEntitlement = { expires_date?: string | null; product_identifier?: string };
type RcSubscription = { store?: string };
export type RcSubscriber = {
  entitlements?: Record<string, RcEntitlement>;
  subscriptions?: Record<string, RcSubscription>;
  non_subscriptions?: Record<string, unknown>;
};

/** Reads Pro from a RevenueCat GET /v1/subscribers response body's `subscriber`. */
export function entitlementFrom(sub: RcSubscriber | undefined, now = Date.now()): Entitlement {
  const e = sub?.entitlements?.[PRO_ENTITLEMENT];
  if (!e) return { pro: false, expiresAt: null, productId: null, store: null };
  const expiresAt = e.expires_date ? Date.parse(e.expires_date) : null;
  const productId = e.product_identifier ?? null;
  const store = (productId && sub?.subscriptions?.[productId]?.store) || null;
  const pro = expiresAt === null || (Number.isFinite(expiresAt) && expiresAt > now);
  return { pro, expiresAt: Number.isFinite(expiresAt) ? expiresAt : null, productId, store };
}

/** Pro is active only while the stored entitlement hasn't expired, even if a webhook was missed. */
export function isActiveEntitlement(d: { pro?: unknown; expiresAt?: unknown } | undefined, now = Date.now()): boolean {
  if (!d || d.pro !== true) return false;
  const exp = d.expiresAt as { toMillis?: () => number } | number | null | undefined;
  if (exp === null || exp === undefined) return true;
  const ms = typeof exp === 'number' ? exp : typeof exp.toMillis === 'function' ? exp.toMillis() : NaN;
  return Number.isFinite(ms) && ms > now;
}

/** App user ids we act on: Firebase uids only, never RevenueCat anonymous ids. */
export function webhookUserIds(event: Record<string, unknown> | undefined): string[] {
  if (!event) return [];
  const ids = new Set<string>();
  const add = (v: unknown) => {
    if (typeof v === 'string' && v.length > 0 && v.length <= 128 && !v.startsWith('$RCAnonymousID')) ids.add(v);
  };
  add(event.app_user_id);
  add(event.original_app_user_id);
  for (const k of ['aliases', 'transferred_from', 'transferred_to']) {
    const list = event[k];
    if (Array.isArray(list)) list.forEach(add);
  }
  return [...ids].slice(0, 10);
}

/** Constant-time comparison for the webhook Authorization header. */
export function sameSecret(given: string | undefined, expected: string): boolean {
  if (!given || !expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** When the next exam boost is allowed, given the last one (ms) or null. */
export function nextBoostAt(lastBoostAt: number | null): number {
  return lastBoostAt === null ? 0 : lastBoostAt + BOOST_EVERY_DAYS * 86_400_000;
}
