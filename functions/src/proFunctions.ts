import { db, enforceAppCheck } from './init.js';

import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';

import { cardFor } from './cards.js';
import { limit, requirePro, requireUid } from './common.js';
import { SKIP_DAYS } from './discover.js';
import { swapFit } from './match.js';
import { BOOST_HOURS, entitlementFrom, nextBoostAt, sameSecret, webhookUserIds } from './pro.js';

/** RevenueCat secret API key (v1), for reading a customer's entitlements. */
export const REVENUECAT_API_KEY = defineSecret('REVENUECAT_API_KEY');
/** The value RevenueCat sends in the webhook's Authorization header. */
const REVENUECAT_WEBHOOK_AUTH = defineSecret('REVENUECAT_WEBHOOK_AUTH');

const RC_API = 'https://api.revenuecat.com/v1/subscribers/';

/** Asks RevenueCat for the truth and stores it in entitlements/{uid}. */
async function syncEntitlement(uid: string): Promise<boolean> {
  const res = await fetch(RC_API + encodeURIComponent(uid), {
    headers: { Authorization: `Bearer ${REVENUECAT_API_KEY.value()}`, Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`RevenueCat ${res.status}`);
  const body = (await res.json()) as { subscriber?: Parameters<typeof entitlementFrom>[0] };
  const e = entitlementFrom(body.subscriber);
  await db
    .collection('entitlements')
    .doc(uid)
    .set({
      pro: e.pro,
      expiresAt: e.expiresAt === null ? null : Timestamp.fromMillis(e.expiresAt),
      productId: e.productId,
      store: e.store,
      updatedAt: FieldValue.serverTimestamp(),
    });
  return e.pro;
}

/**
 * RevenueCat webhook. Checks the shared Authorization secret, then re-reads the
 * customer from RevenueCat instead of trusting the event body.
 */
export const revenueCatWebhook = onRequest(
  { secrets: [REVENUECAT_API_KEY, REVENUECAT_WEBHOOK_AUTH], maxInstances: 3 },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).send('');
      return;
    }
    if (!sameSecret(req.get('authorization'), REVENUECAT_WEBHOOK_AUTH.value())) {
      res.status(401).send('');
      return;
    }
    const ids = webhookUserIds(req.body?.event);
    try {
      for (const uid of ids) {
        // Only people who have an account here.
        if ((await db.collection('users').doc(uid).get()).exists) await syncEntitlement(uid);
      }
      res.status(200).send('ok');
    } catch (e) {
      logger.error('revenueCatWebhook failed', { error: String(e) });
      // RevenueCat retries on 5xx.
      res.status(500).send('');
    }
  },
);

/** Called by the app right after a purchase or restore, so Pro unlocks without waiting for the webhook. */
export const syncPro = onCall({ enforceAppCheck, secrets: [REVENUECAT_API_KEY] }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  await limit(`syncPro:${uid}`, 20, 3600);
  try {
    return { pro: await syncEntitlement(uid) };
  } catch (e) {
    logger.warn('syncPro failed', { error: String(e) });
    throw new HttpsError('unavailable', 'Couldn’t check your purchase. Try again in a minute.');
  }
});

/** Exam boost: top of Discover in your subjects for 24 hours, once a week. */
export const startBoost = onCall({ enforceAppCheck }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  await requirePro(uid);
  const userRef = db.collection('users').doc(uid);
  const profileRef = db.collection('profiles').doc(uid);
  return db.runTransaction(async (tx) => {
    const [user, profile] = await tx.getAll(userRef, profileRef);
    if (!profile.exists) throw new HttpsError('failed-precondition', 'Finish your profile first.');
    const last = (user.get('lastBoostAt') as Timestamp | undefined)?.toMillis() ?? null;
    const now = Date.now();
    const current = (profile.get('boostUntil') as Timestamp | undefined)?.toMillis() ?? 0;
    if (current > now) return { boostUntil: current, nextAt: nextBoostAt(last) };
    if (nextBoostAt(last) > now) {
      throw new HttpsError('failed-precondition', 'You can boost once a week.', { reason: 'boost-used', nextAt: nextBoostAt(last) });
    }
    const until = now + BOOST_HOURS * 3_600_000;
    tx.update(profileRef, { boostUntil: Timestamp.fromMillis(until) });
    tx.update(userRef, { lastBoostAt: Timestamp.fromMillis(now) });
    return { boostUntil: until, nextAt: nextBoostAt(now) };
  });
});

/** Undo a skip (Pro): brings back the person you skipped most recently. */
export const undoSkip = onCall({ enforceAppCheck }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  await requirePro(uid);
  await limit(`undoSkip:${uid}`, 60, 3600);
  const since = Timestamp.fromMillis(Date.now() - SKIP_DAYS * 86_400_000);
  const last = await db.collection('users').doc(uid).collection('skips').where('at', '>', since).orderBy('at', 'desc').limit(1).get();
  const skip = last.docs[0];
  if (!skip) return { card: null };
  await skip.ref.delete();
  const [me, them, theirBlock] = await db.getAll(
    db.collection('profiles').doc(uid),
    db.collection('profiles').doc(skip.id),
    db.collection('users').doc(skip.id).collection('blocks').doc(uid),
  );
  if (!them.exists || them.get('visible') !== true || theirBlock.exists || !me.exists) return { card: null };
  const fit = swapFit(
    { strong: me.get('strong') ?? [], weak: me.get('weak') ?? [], tags: me.get('tags') ?? [] },
    { strong: them.get('strong') ?? [], weak: them.get('weak') ?? [], tags: them.get('tags') ?? [] },
  );
  return { card: await cardFor(them.id, them.data()!, fit) };
});
