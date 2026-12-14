import { createHash } from 'node:crypto';

import type { Firestore } from 'firebase-admin/firestore';

/**
 * Fixed-window rate limit stored in Firestore (`rateLimits/{hash}`), which the
 * app cannot read or write. Keys are hashed so raw IPs are never stored.
 * Returns true when the call is allowed.
 */
export async function allow(db: Firestore, key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const id = createHash('sha256').update(key).digest('hex').slice(0, 40);
  const ref = db.collection('rateLimits').doc(id);
  const now = Date.now();
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.data() as { start: number; count: number } | undefined;
    if (!data || now - data.start >= windowSeconds * 1000) {
      // expireAt lets a Firestore TTL policy clean old windows up.
      tx.set(ref, { start: now, count: 1, expireAt: new Date(now + windowSeconds * 2000) });
      return true;
    }
    if (data.count >= limit) return false;
    tx.update(ref, { count: data.count + 1 });
    return true;
  });
}
