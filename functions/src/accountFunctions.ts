import { db, enforceAppCheck, isEmulator } from './init.js';

import { getAuth } from 'firebase-admin/auth';
import { FieldValue, type DocumentSnapshot } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { zipSync, strToU8 } from 'fflate';
import * as logger from 'firebase-functions/logger';
import { defineSecret, defineString } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { EXPORT_LINK_DAYS, EXPORTS_PER_DAY, otherPerson, pick, README, toPlain } from './account.js';
import { limit, requireAdmin, requireString, requireUid } from './common.js';
import { REVENUECAT_API_KEY } from './proFunctions.js';

const LOGTO_ENDPOINT = defineString('LOGTO_ENDPOINT');
/** Logto machine-to-machine app with the Management API role (deletes the sign-in account). */
const LOGTO_M2M_APP_ID = defineString('LOGTO_M2M_APP_ID', { default: '' });
const LOGTO_M2M_SECRET = defineSecret('LOGTO_M2M_SECRET');
/** Management API resource; for Logto Cloud it is https://<tenant-id>.logto.app/api. */
const LOGTO_MANAGEMENT_RESOURCE = defineString('LOGTO_MANAGEMENT_RESOURCE', { default: '' });

const users = () => db.collection('users');
const profiles = () => db.collection('profiles');

/** "Pause my profile": hidden from Discover; chats stay open. */
export const setPaused = onCall({ enforceAppCheck }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  const paused = request.data?.paused === true;
  await limit(`pause:${uid}`, 30, 3600);
  const profile = profiles().doc(uid);
  if (!(await profile.get()).exists) throw new HttpsError('failed-precondition', 'Finish your profile first.');
  await db.batch().update(profile, { paused }).set(users().doc(uid), { settings: { paused } }, { merge: true }).commit();
  return { paused };
});

/** People you blocked, by first name, for Settings › Blocked people. */
export const listBlocked = onCall({ enforceAppCheck }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  await limit(`listBlocked:${uid}`, 60, 3600);
  const blocks = await users().doc(uid).collection('blocks').orderBy('at', 'desc').limit(200).get();
  if (blocks.empty) return { people: [] };
  const names = await db.getAll(...blocks.docs.map((b) => profiles().doc(b.id)), { fieldMask: ['firstName'] });
  return {
    people: blocks.docs.map((b, i) => ({
      uid: b.id,
      firstName: otherPerson(names[i].get('firstName')),
      at: b.get('at')?.toMillis?.() ?? null,
    })),
  };
});

async function namesFor(ids: Iterable<string>): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  const out = new Map<string, string>();
  for (let i = 0; i < unique.length; i += 100) {
    const snaps = await db.getAll(...unique.slice(i, i + 100).map((id) => profiles().doc(id)), { fieldMask: ['firstName'] });
    for (const s of snaps) out.set(s.id, otherPerson(s.get('firstName')));
  }
  return out;
}

/**
 * Download my data (GDPR right of access). Builds a zip with data.json and
 * your photos, stores it under exports/{uid}/ and returns a 7-day link.
 */
export const requestExport = onCall({ enforceAppCheck, memory: '1GiB', timeoutSeconds: 300 }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  await limit(`export:${uid}`, EXPORTS_PER_DAY, 86_400, 'You can download your data twice a day.');

  const userRef = users().doc(uid);
  const [user, profile, location, entitlement, devices, blocks, skips, sent, received, matches] = await Promise.all([
    userRef.get(),
    profiles().doc(uid).get(),
    db.collection('locations').doc(uid).get(),
    db.collection('entitlements').doc(uid).get(),
    db.collection('pushTokens').doc(uid).get(),
    userRef.collection('blocks').get(),
    userRef.collection('skips').get(),
    db.collection('requests').where('from', '==', uid).get(),
    db.collection('requests').where('to', '==', uid).get(),
    db.collection('matches').where('members', 'array-contains', uid).get(),
  ]);
  if (!user.exists) throw new HttpsError('failed-precondition', 'No account data found.');

  const other = (m: DocumentSnapshot) => ((m.get('members') as string[]) ?? []).find((x) => x !== uid) ?? '';
  const names = await namesFor([
    ...blocks.docs.map((d) => d.id),
    ...skips.docs.map((d) => d.id),
    ...sent.docs.map((d) => d.get('to') as string),
    ...received.docs.map((d) => d.get('from') as string),
    ...matches.docs.map(other),
  ]);
  const name = (id: string) => names.get(id) ?? 'Someone';

  const myMessages = await Promise.all(
    matches.docs.map((m) => m.ref.collection('messages').where('sender', '==', uid).get()),
  );

  const data = {
    exportedAt: new Date().toISOString(),
    account: pick(user.data(), ['birthdate', 'status', 'settings', 'createdAt', 'updatedAt', 'lastRevealDay', 'lastBoostAt']),
    profile: toPlain(profile.data() ?? null),
    approximateLocation: pick(location.data(), ['cell', 'updatedAt']),
    pro: pick(entitlement.data(), ['pro', 'expiresAt', 'productId', 'store', 'updatedAt']),
    notificationDevices: ((devices.get('tokens') ?? []) as { platform?: string }[]).map((t) => t.platform ?? 'unknown'),
    blocked: blocks.docs.map((d) => ({ person: name(d.id), at: toPlain(d.get('at')) })),
    skipped: skips.docs.map((d) => ({ person: name(d.id), at: toPlain(d.get('at')) })),
    requestsSent: sent.docs.map((d) => ({ to: name(d.get('to')), ...pick(d.data(), ['status', 'createdAt', 'answeredAt']) })),
    requestsReceived: received.docs.map((d) => ({
      from: name(d.get('from')),
      ...pick(d.data(), ['status', 'revealed', 'createdAt', 'answeredAt']),
    })),
    matches: matches.docs.map((m, i) => ({
      with: name(other(m)),
      ...pick(m.data(), ['status', 'createdAt', 'closedAt']),
      youLearn: toPlain(m.get(`swap.${uid}.learns`) ?? []),
      youTeach: toPlain(m.get(`swap.${uid}.teaches`) ?? []),
      messagesYouSent: myMessages[i].docs
        .map((d) => pick(d.data(), ['kind', 'text', 'session', 'createdAt']))
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))),
    })),
  };

  const bucket = getStorage().bucket();
  const photoIds: string[] = profile.get('photos') ?? [];
  const files: Record<string, Uint8Array> = {
    'README.txt': strToU8(README),
    'data.json': strToU8(JSON.stringify(data, null, 2)),
  };
  for (const [i, id] of photoIds.entries()) {
    try {
      const [buf] = await bucket.file(`photos/${uid}/${id}.jpg`).download();
      files[`photos/photo-${i + 1}.jpg`] = new Uint8Array(buf);
    } catch {
      // A photo that was just removed: skip it.
    }
  }
  const zip = zipSync(files, { level: 6 });

  await bucket.deleteFiles({ prefix: `exports/${uid}/` }).catch(() => {});
  const path = `exports/${uid}/study-buddy-data-${Date.now()}.zip`;
  const file = bucket.file(path);
  await file.save(Buffer.from(zip), {
    contentType: 'application/zip',
    metadata: { contentDisposition: 'attachment; filename="study-buddy-data.zip"', cacheControl: 'private, no-store' },
  });

  const expiresAt = Date.now() + EXPORT_LINK_DAYS * 86_400_000 - 60_000;
  const emulatorHost = isEmulator ? process.env.FIREBASE_STORAGE_EMULATOR_HOST : undefined;
  const url = emulatorHost
    ? `http://${emulatorHost}/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media`
    : (await file.getSignedUrl({ version: 'v4', action: 'read', expires: expiresAt }))[0];
  return { url, expiresAt, bytes: zip.byteLength };
});

async function deleteLogtoUser(uid: string) {
  const appId = LOGTO_M2M_APP_ID.value();
  if (!appId) throw new Error('LOGTO_M2M_APP_ID not set');
  const endpoint = LOGTO_ENDPOINT.value().replace(/\/+$/, '');
  const resource = LOGTO_MANAGEMENT_RESOURCE.value() || `${endpoint}/api`;
  const tokenRes = await fetch(`${endpoint}/oidc/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${appId}:${LOGTO_M2M_SECRET.value()}`).toString('base64')}`,
    },
    body: new URLSearchParams({ grant_type: 'client_credentials', resource, scope: 'all' }),
  });
  if (!tokenRes.ok) throw new Error(`Logto token ${tokenRes.status}`);
  const { access_token } = (await tokenRes.json()) as { access_token: string };
  const del = await fetch(`${endpoint}/api/users/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${access_token}` },
  });
  if (!del.ok && del.status !== 404) throw new Error(`Logto delete ${del.status}`);
}

async function deleteRevenueCatCustomer(uid: string) {
  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${REVENUECAT_API_KEY.value()}` },
  });
  if (!res.ok && res.status !== 404) throw new Error(`RevenueCat delete ${res.status}`);
}

/**
 * Delete account: profile, photos, matches (with their messages), requests,
 * settings, location, Pro record, push devices, the sign-in account and the
 * Firebase user. Reports other people made about you are kept for safety
 * review; reports you made no longer name you.
 */
export const deleteAccount = onCall(
  { enforceAppCheck, timeoutSeconds: 300, memory: '512MiB', secrets: [LOGTO_M2M_SECRET, REVENUECAT_API_KEY] },
  async (request) => {
    const uid = requireUid(request.auth?.uid);
    if (request.data?.confirm !== true) throw new HttpsError('invalid-argument', 'Please confirm.');
    await limit(`delete:${uid}`, 5, 3600);
    await deleteUserData(uid);
    return { deleted: true };
  },
);

/** Deletes everything about `uid` (shared by deleteAccount and the admin request path). */
async function deleteUserData(uid: string) {
  const failed: string[] = [];
  const step = async (name: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      failed.push(name);
      logger.error('deleteAccount step failed', { step: name, error: String(e) });
    }
  };

  await users().doc(uid).set({ status: 'deleting' }, { merge: true });
  // Hide from everyone straight away.
  await step('profile', () => profiles().doc(uid).delete());

  await step('matches', async () => {
    const ms = await db.collection('matches').where('members', 'array-contains', uid).get();
    for (const m of ms.docs) await db.recursiveDelete(m.ref);
  });
  await step('requests', async () => {
    for (const field of ['from', 'to'] as const) {
      const rs = await db.collection('requests').where(field, '==', uid).get();
      const writer = db.bulkWriter();
      rs.docs.forEach((d) => writer.delete(d.ref));
      await writer.close();
    }
  });
  await step('reports', async () => {
    const rs = await db.collection('reports').where('reporter', '==', uid).get();
    const writer = db.bulkWriter();
    rs.docs.forEach((d) => writer.update(d.ref, { reporter: 'deleted-account' }));
    await writer.close();
  });
  await step('records', async () => {
    await Promise.all(
      ['locations', 'pushTokens', 'entitlements'].map((c) => db.collection(c).doc(uid).delete()),
    );
  });
  await step('files', async () => {
    const bucket = getStorage().bucket();
    await Promise.all(['photos', 'uploads', 'exports'].map((p) => bucket.deleteFiles({ prefix: `${p}/${uid}/` })));
  });
  await step('revenuecat', () => (isEmulator ? Promise.resolve() : deleteRevenueCatCustomer(uid)));
  await step('logto', () => (isEmulator ? Promise.resolve() : deleteLogtoUser(uid)));
  await step('user', () => db.recursiveDelete(users().doc(uid)));

  if (failed.length > 0) {
    // Kept so the data controller can finish the job by hand within 30 days.
    await db.collection('deletionFollowUps').doc(uid).set({ failed, at: FieldValue.serverTimestamp() });
  }
  await getAuth()
    .deleteUser(uid)
    .catch((e) => logger.error('deleteAccount auth', { error: String(e) }));
}

/**
 * Deletion requested without the app (privacy policy, /delete-account):
 * an admin runs it after confirming who is asking.
 */
export const adminDeleteAccount = onCall(
  { enforceAppCheck, timeoutSeconds: 300, memory: '512MiB', secrets: [LOGTO_M2M_SECRET, REVENUECAT_API_KEY] },
  async (request) => {
    const admin = requireUid(request.auth?.uid);
    await requireAdmin(admin);
    const uid = requireString(request.data?.uid, 'uid');
    if (uid === admin) throw new HttpsError('invalid-argument', 'Use Settings › Delete account for your own account.');
    await limit(`adminDelete:${admin}`, 20, 3600);
    await deleteUserData(uid);
    logger.info('adminDeleteAccount', { by: admin, uid });
    return { deleted: true };
  },
);
