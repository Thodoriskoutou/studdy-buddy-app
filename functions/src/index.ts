import { db, enforceAppCheck } from './init.js';

import { getAuth } from 'firebase-admin/auth';
import { FieldValue } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { defineString } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { TokenError, verifyLogtoAccessToken } from './logtoToken.js';
import { subjectKeys, validateProfile, ValidationError } from './profile.js';
import { allow } from './rateLimit.js';

export { processPhotoUpload, setPhotos, photoUrls } from './photoFunctions.js';
export { updateProfile, updateLocation, discoverFeed } from './discoverFunctions.js';
export {
  sendRequest,
  listRequests,
  revealRequest,
  respondToRequest,
  sendMessage,
  proposeSession,
  answerSession,
  registerPushToken,
  removePushToken,
  onBlock,
} from './socialFunctions.js';
export { revenueCatWebhook, syncPro, startBoost, undoSkip } from './proFunctions.js';
export { setPaused, listBlocked, requestExport, deleteAccount, adminDeleteAccount } from './accountFunctions.js';
export { onReport, listReports, resolveReport } from './moderationFunctions.js';

/** Logto tenant endpoint, e.g. https://abc123.logto.app (set in functions/.env.<project>). */
const LOGTO_ENDPOINT = defineString('LOGTO_ENDPOINT');
/** API resource indicator the app requests tokens for. */
const LOGTO_API_RESOURCE = defineString('LOGTO_API_RESOURCE', { default: 'https://api.studybuddy.app' });

/**
 * Turns a verified Logto access token into a Firebase custom token.
 * The Firebase uid is the Logto user id (`sub`); identity never comes from the request body.
 */
export const exchangeToken = onCall({ enforceAppCheck }, async (request) => {
  const ip = request.rawRequest.ip ?? 'unknown';
  if (!(await allow(db, `exchange:ip:${ip}`, 30, 60))) {
    throw new HttpsError('resource-exhausted', 'Too many attempts. Try again in a minute.');
  }

  const issuer = `${LOGTO_ENDPOINT.value().replace(/\/+$/, '')}/oidc`;
  let sub: string;
  try {
    ({ sub } = await verifyLogtoAccessToken(request.data?.accessToken, {
      issuer,
      audience: LOGTO_API_RESOURCE.value(),
    }));
  } catch (e) {
    logger.warn('exchangeToken: rejected token', { reason: e instanceof TokenError ? e.message : 'unknown' });
    throw new HttpsError('unauthenticated', 'Sign-in could not be verified.');
  }

  if (!(await allow(db, `exchange:user:${sub}`, 20, 3600))) {
    throw new HttpsError('resource-exhausted', 'Too many attempts. Try again later.');
  }

  const user = await db.collection('users').doc(sub).get();
  if (user.exists && user.get('status') === 'suspended') {
    throw new HttpsError('permission-denied', 'This account is suspended.');
  }

  // No claims: Pro and admin status are never carried in the token.
  const firebaseToken = await getAuth().createCustomToken(sub);
  return { firebaseToken };
});

/**
 * Finishes onboarding: re-validates the whole profile, enforces 18+ from the
 * birthdate, and writes users/{uid} (private) and profiles/{uid} (public card).
 * The displayed age is computed here, so nobody can edit it.
 */
export const completeOnboarding = onCall({ enforceAppCheck }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (!(await allow(db, `onboarding:${uid}`, 10, 3600))) {
    throw new HttpsError('resource-exhausted', 'Too many attempts. Try again later.');
  }

  let result: ReturnType<typeof validateProfile>;
  try {
    result = validateProfile(request.data);
  } catch (e) {
    if (e instanceof ValidationError) {
      throw new HttpsError(e.reason === 'underage' ? 'failed-precondition' : 'invalid-argument', e.message, {
        reason: e.reason,
      });
    }
    throw e;
  }
  const { profile, age } = result;

  const userRef = db.collection('users').doc(uid);
  const profileRef = db.collection('profiles').doc(uid);

  await db.runTransaction(async (tx) => {
    const existing = await tx.get(userRef);
    const existingProfile = await tx.get(profileRef);
    if (existing.exists) {
      if (existing.get('status') === 'suspended') throw new HttpsError('permission-denied', 'This account is suspended.');
      // The birthday can't be changed after it is set.
      if (existing.get('birthdate') && existing.get('birthdate') !== profile.birthdate) {
        throw new HttpsError('failed-precondition', 'Birthday cannot be changed.', { reason: 'invalid' });
      }
    }
    tx.set(
      userRef,
      {
        birthdate: profile.birthdate,
        status: 'active',
        settings: existing.get('settings') ?? {},
        createdAt: existing.get('createdAt') ?? FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    tx.set(
      profileRef,
      {
        firstName: profile.firstName,
        age,
        schoolType: profile.schoolType,
        school: profile.school,
        programme: profile.programme,
        level: profile.level,
        strong: profile.strong,
        weak: profile.weak,
        tags: profile.tags,
        strongKeys: subjectKeys(profile.strong),
        weakKeys: subjectKeys(profile.weak),
        // Photos arrive afterwards through the photo pipeline; keep any already there.
        bio: existingProfile.get('bio') ?? '',
        photos: existingProfile.get('photos') ?? [],
        visible: (existingProfile.get('photos') ?? []).length > 0,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });

  return { age };
});
