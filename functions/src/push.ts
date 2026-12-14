import { db } from './init.js';

import { FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import * as logger from 'firebase-functions/logger';

import { pushText } from './social.js';

export const MAX_DEVICES = 5;

type PushKind = Parameters<typeof pushText>[0];

/**
 * Sends a notification to every device of `uid`, unless they turned push off
 * in settings. Content never includes message text. Dead tokens are removed.
 */
export async function notify(uid: string, kind: PushKind, opts: { name?: string; route: string; tag?: string }) {
  try {
    const [user, devices] = await Promise.all([
      db.collection('users').doc(uid).get(),
      db.collection('pushTokens').doc(uid).get(),
    ]);
    if (user.get('settings.push') === false) return;
    const tokens: string[] = (devices.get('tokens') ?? []).map((t: { token: string }) => t.token);
    if (tokens.length === 0) return;

    const { title, body } = pushText(kind, opts.name);
    const res = await getMessaging().sendEachForMulticast({
      tokens,
      notification: { title, body },
      data: { route: opts.route },
      android: { priority: 'high', notification: { tag: opts.tag, channelId: 'default' } },
      apns: { payload: { aps: { sound: 'default', threadId: opts.tag } } },
    });

    const dead = res.responses
      .map((r, i) => (!r.success && /registration-token-not-registered|invalid-registration-token/.test(r.error?.code ?? '') ? tokens[i] : null))
      .filter((t): t is string => t !== null);
    if (dead.length > 0) {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(devices.ref);
        const keep = (snap.get('tokens') ?? []).filter((t: { token: string }) => !dead.includes(t.token));
        tx.set(devices.ref, { tokens: keep, updatedAt: FieldValue.serverTimestamp() });
      });
    }
  } catch (e) {
    // A failed notification never fails the action that caused it.
    logger.warn('notify failed', { kind, error: (e as Error).message });
  }
}
