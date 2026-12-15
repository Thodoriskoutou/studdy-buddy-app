/** Reads a customer's Pro status from RevenueCat and stores it in entitlements. */
import { entitlementFrom } from './pro.ts';
import { db, env, must } from './server.ts';

const RC_API = 'https://api.revenuecat.com/v1/subscribers/';

/** Asks RevenueCat for the truth and stores it. Returns whether Pro is active. */
export async function syncEntitlement(uid: string): Promise<boolean> {
  const res = await fetch(RC_API + encodeURIComponent(uid), {
    headers: { Authorization: `Bearer ${env('REVENUECAT_API_KEY')}`, Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`RevenueCat ${res.status}`);
  const body = (await res.json()) as { subscriber?: Parameters<typeof entitlementFrom>[0] };
  const e = entitlementFrom(body.subscriber);
  must(
    await db()
      .from('entitlements')
      .upsert({
        id: uid,
        pro: e.pro,
        expires_at: e.expiresAt === null ? null : new Date(e.expiresAt).toISOString(),
        product_id: e.productId,
        store: e.store,
        updated_at: new Date().toISOString(),
      }),
  );
  return e.pro;
}

/** Removes the RevenueCat customer (Delete account). */
export async function deleteRevenueCatCustomer(uid: string) {
  const key = env('REVENUECAT_API_KEY', '');
  if (!key) return;
  const res = await fetch(RC_API + encodeURIComponent(uid), { method: 'DELETE', headers: { Authorization: `Bearer ${key}` } });
  if (!res.ok && res.status !== 404) throw new Error(`RevenueCat delete ${res.status}`);
}
