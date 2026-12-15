/**
 * RevenueCat webhook. Checks the shared Authorization secret, then re-reads
 * the customer from RevenueCat instead of trusting the event body.
 * Deployed with verify_jwt = false (RevenueCat has no Supabase token).
 */
import { sameSecret, webhookUserIds } from '../_shared/pro.ts';
import { syncEntitlement } from '../_shared/revenuecat.ts';
import { db, env } from '../_shared/server.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('', { status: 405 });
  if (!sameSecret(req.headers.get('authorization') ?? undefined, env('REVENUECAT_WEBHOOK_AUTH', ''))) {
    return new Response('', { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { event?: Record<string, unknown> };
  const ids = webhookUserIds(body.event).filter((id) => /^[0-9a-f-]{36}$/.test(id));
  try {
    for (const uid of ids) {
      // Only people who have an account here.
      const { data } = await db().from('accounts').select('id').eq('id', uid).maybeSingle();
      if (data) await syncEntitlement(uid);
    }
    return new Response('ok');
  } catch (e) {
    console.error('revenueCatWebhook failed', String(e));
    // RevenueCat retries on 5xx.
    return new Response('', { status: 500 });
  }
});
