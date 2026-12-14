import { db, enforceAppCheck, pairId } from './init.js';

import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { requireAdmin, requireString, requireUid } from './common.js';
import { EVIDENCE_DAYS, evidenceFrom, REPORT_KEEP_DAYS, REPORTS_PER_DAY, shouldSuspend } from './moderation.js';

const reports = () => db.collection('reports');

/**
 * A new report: queue it for review and keep a copy of the recent chat (if
 * the two were matched) for 30 days, even if the chat is later deleted.
 */
export const onReport = onDocumentCreated('reports/{id}', async (event) => {
  const snap = event.data;
  // Already handled (e.g. created by an admin tool with a status).
  if (!snap || snap.get('status')) return;
  const reporter = snap.get('reporter') as string;
  const reported = snap.get('reported') as string;

  const since = Timestamp.fromMillis(Date.now() - 86_400_000);
  const recent = await reports().where('reporter', '==', reporter).where('createdAt', '>', since).count().get();
  if (recent.data().count > REPORTS_PER_DAY) {
    await snap.ref.update({ status: 'ignored' });
    return;
  }

  const match = db.collection('matches').doc(pairId(reporter, reported));
  const msgs = await match.collection('messages').orderBy('createdAt', 'desc').limit(50).get();
  if (!msgs.empty) {
    await db
      .collection('reportEvidence')
      .doc(event.params.id)
      .set({
        messages: evidenceFrom(
          msgs.docs.map((d) => d.data()),
          reporter,
        ),
        expireAt: Timestamp.fromMillis(Date.now() + EVIDENCE_DAYS * 86_400_000),
      });
  }
  await snap.ref.update({ status: 'open', hasChat: !msgs.empty });
});

/** Admin review queue: open reports, oldest first. */
export const listReports = onCall({ enforceAppCheck }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  await requireAdmin(uid);
  const open = await reports().where('status', '==', 'open').orderBy('createdAt', 'asc').limit(30).get();
  const items = await Promise.all(
    open.docs.map(async (r) => {
      const reported = r.get('reported') as string;
      const [profile, evidence, upheld] = await Promise.all([
        db.collection('profiles').doc(reported).get(),
        db.collection('reportEvidence').doc(r.id).get(),
        reports().where('reported', '==', reported).where('status', '==', 'upheld').count().get(),
      ]);
      return {
        id: r.id,
        reason: r.get('reason') as string,
        details: (r.get('details') as string | undefined) ?? '',
        createdAt: (r.get('createdAt') as Timestamp | undefined)?.toMillis() ?? null,
        reported: {
          uid: reported,
          firstName: (profile.get('firstName') as string | undefined) ?? '(deleted)',
          bio: (profile.get('bio') as string | undefined) ?? '',
          upheld: upheld.data().count,
        },
        messages: evidence.get('messages') ?? [],
      };
    }),
  );
  return { reports: items };
});

/** Uphold or dismiss a report. The third upheld report suspends the account. */
export const resolveReport = onCall({ enforceAppCheck }, async (request) => {
  const admin = requireUid(request.auth?.uid);
  await requireAdmin(admin);
  const id = requireString(request.data?.id, 'id');
  const uphold = request.data?.uphold === true;
  const ref = reports().doc(id);
  const report = await ref.get();
  if (!report.exists || report.get('status') !== 'open') throw new HttpsError('not-found', 'Already handled.');
  await ref.update({
    status: uphold ? 'upheld' : 'dismissed',
    resolvedBy: admin,
    resolvedAt: FieldValue.serverTimestamp(),
    // Privacy policy: reports are kept up to 12 months after they are resolved (TTL on expireAt).
    expireAt: Timestamp.fromMillis(Date.now() + REPORT_KEEP_DAYS * 86_400_000),
  });
  if (!uphold) return { suspended: false };

  const reported = report.get('reported') as string;
  const upheld = (await reports().where('reported', '==', reported).where('status', '==', 'upheld').count().get()).data().count;
  if (!shouldSuspend(upheld)) return { suspended: false, upheld };

  await suspend(reported);
  return { suspended: true, upheld };
});

async function suspend(uid: string) {
  const batch = db.batch();
  batch.set(db.collection('users').doc(uid), { status: 'suspended', suspendedAt: FieldValue.serverTimestamp() }, { merge: true });
  const profile = db.collection('profiles').doc(uid);
  if ((await profile.get()).exists) batch.update(profile, { visible: false, paused: true });
  const ms = await db.collection('matches').where('members', 'array-contains', uid).where('status', '==', 'active').get();
  ms.docs.forEach((m) => batch.update(m.ref, { status: 'closed', closedAt: FieldValue.serverTimestamp() }));
  const pending = await db.collection('requests').where('from', '==', uid).where('status', '==', 'pending').get();
  pending.docs.forEach((r) => batch.update(r.ref, { status: 'declined', answeredAt: FieldValue.serverTimestamp() }));
  await batch.commit();
  // The token bridge refuses suspended accounts; this ends sessions already open.
  await getAuth()
    .revokeRefreshTokens(uid)
    .catch((e) => logger.warn('suspend: revoke failed', { error: String(e) }));
}
