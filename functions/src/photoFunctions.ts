import { db, enforceAppCheck, isEmulator, pairId } from './init.js';

import { ImageAnnotatorClient } from '@google-cloud/vision';
import { FieldValue } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import * as logger from 'firebase-functions/logger';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onObjectFinalized } from 'firebase-functions/v2/storage';
import sharp from 'sharp';

import { checkNewOrder, MAX_EDGE, MAX_PHOTOS, parseUploadPath, photoPath, safeSearchVerdict } from './photos.js';
import { allow } from './rateLimit.js';

/** Signed photo links last 15 minutes; the app asks again when they expire. */
export const URL_TTL_MS = 15 * 60 * 1000;

let vision: ImageAnnotatorClient | undefined;
/** EU endpoint, so images are processed in the EU (security plan, GDPR). */
const visionClient = () => (vision ??= new ImageAnnotatorClient({ apiEndpoint: 'eu-vision.googleapis.com' }));

type Rejection = 'unreadable' | 'explicit' | 'violent' | 'limit' | 'no-profile';

async function setStatus(uid: string, photoId: string, status: 'ready' | 'rejected', reason?: Rejection) {
  await db
    .collection('users')
    .doc(uid)
    .collection('photoStatus')
    .doc(photoId)
    .set({ status, reason: reason ?? null, at: FieldValue.serverTimestamp() });
}

/**
 * Runs for every finished upload. Clean photos are published and added to the
 * profile; everything else is dropped with a reason the app can show.
 */
export const processPhotoUpload = onObjectFinalized({ memory: '1GiB', maxInstances: 3, timeoutSeconds: 60 }, async (event) => {
  const bucket = getStorage().bucket(event.data.bucket);
  const upload = bucket.file(event.data.name);
  if (!event.data.name.startsWith('uploads/')) return;

  const parsed = parseUploadPath(event.data.name);
  if (!parsed) {
    await upload.delete({ ignoreNotFound: true });
    return;
  }
  const { uid, photoId } = parsed;

  try {
    const [original] = await upload.download();

    // Re-encoding drops all metadata (EXIF, GPS, camera serials). rotate()
    // first applies the EXIF orientation so the photo stays upright.
    let clean: Buffer;
    try {
      clean = await sharp(original, { limitInputPixels: 50_000_000 })
        .rotate()
        .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer();
    } catch {
      await setStatus(uid, photoId, 'rejected', 'unreadable');
      return;
    }

    if (!isEmulator) {
      const [result] = await visionClient().safeSearchDetection({ image: { content: clean } });
      const verdict = safeSearchVerdict((result.safeSearchAnnotation ?? {}) as never);
      if (!verdict.ok) {
        logger.info('photo rejected', { uid, photoId, reason: verdict.reason });
        await setStatus(uid, photoId, 'rejected', verdict.reason);
        return;
      }
    }

    const published = bucket.file(photoPath(uid, photoId));
    await published.save(clean, { contentType: 'image/jpeg', resumable: false, metadata: { cacheControl: 'private, max-age=900' } });

    const profileRef = db.collection('profiles').doc(uid);
    const outcome = await db.runTransaction(async (tx) => {
      const snap = await tx.get(profileRef);
      if (!snap.exists) return 'no-profile' as const;
      const photos: string[] = snap.get('photos') ?? [];
      if (photos.includes(photoId)) return 'ok' as const;
      if (photos.length >= MAX_PHOTOS) return 'limit' as const;
      tx.update(profileRef, { photos: [...photos, photoId], visible: true, updatedAt: FieldValue.serverTimestamp() });
      return 'ok' as const;
    });

    if (outcome !== 'ok') {
      await published.delete({ ignoreNotFound: true });
      await setStatus(uid, photoId, 'rejected', outcome);
      return;
    }
    await setStatus(uid, photoId, 'ready');
  } finally {
    // The raw upload (with its metadata) never stays around.
    await upload.delete({ ignoreNotFound: true });
  }
});

/** Reorders or removes photos. The first photo is the one on the Discover card. */
export const setPhotos = onCall({ enforceAppCheck }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (!(await allow(db, `photos:${uid}`, 60, 3600))) {
    throw new HttpsError('resource-exhausted', 'Too many changes. Try again later.');
  }

  const profileRef = db.collection('profiles').doc(uid);
  const removed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(profileRef);
    if (!snap.exists) throw new HttpsError('failed-precondition', 'Finish your profile first.');
    const current: string[] = snap.get('photos') ?? [];
    let next: string[];
    try {
      next = checkNewOrder(current, request.data?.order);
    } catch (e) {
      throw new HttpsError('invalid-argument', (e as Error).message);
    }
    tx.update(profileRef, { photos: next, visible: next.length > 0, updatedAt: FieldValue.serverTimestamp() });
    return current.filter((id) => !next.includes(id));
  });

  const bucket = getStorage().bucket();
  await Promise.all(removed.map((id) => bucket.file(photoPath(uid, id)).delete({ ignoreNotFound: true })));
  return { removed: removed.length };
});

/** Signs short-lived links for a set of photos. */
export async function signPhotos(uid: string, ids: string[]): Promise<{ id: string; url: string }[]> {
  const bucket = getStorage().bucket();
  const expires = Date.now() + URL_TTL_MS;
  // The emulator can't sign; it serves files directly instead.
  const emulatorHost = isEmulator ? process.env.FIREBASE_STORAGE_EMULATOR_HOST : undefined;
  if (emulatorHost) {
    return ids.map((id) => ({
      id,
      url: `http://${emulatorHost}/v0/b/${bucket.name}/o/${encodeURIComponent(photoPath(uid, id))}?alt=media`,
    }));
  }
  return Promise.all(
    ids.map(async (id) => {
      const [url] = await bucket.file(photoPath(uid, id)).getSignedUrl({ version: 'v4', action: 'read', expires });
      return { id, url };
    }),
  );
}

/** Photo links for your own profile or for someone you are matched with. */
export const photoUrls = onCall({ enforceAppCheck }, async (request) => {
  const me = request.auth?.uid;
  if (!me) throw new HttpsError('unauthenticated', 'Sign in first.');
  const uid = typeof request.data?.uid === 'string' ? request.data.uid : me;
  if (!(await allow(db, `photoUrls:${me}`, 120, 3600))) {
    throw new HttpsError('resource-exhausted', 'Too many requests. Try again later.');
  }
  if (uid !== me) {
    const match = await db.collection('matches').doc(pairId(me, uid)).get();
    // Same as the Storage rules: only an active match opens someone's photos.
    if (match.get('status') !== 'active') throw new HttpsError('permission-denied', 'Not available.');
  }
  const profile = await db.collection('profiles').doc(uid).get();
  const ids: string[] = profile.get('photos') ?? [];
  return { photos: await signPhotos(uid, ids), expiresAt: Date.now() + URL_TTL_MS };
});
