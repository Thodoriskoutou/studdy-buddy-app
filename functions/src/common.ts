import { db } from './init.js';

import { HttpsError } from 'firebase-functions/v2/https';

import { isActiveEntitlement } from './pro.js';
import { allow } from './rateLimit.js';

export function requireUid(uid: string | undefined): string {
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  return uid;
}

export function requireString(v: unknown, field: string): string {
  if (typeof v !== 'string' || v.length === 0 || v.length > 300) throw new HttpsError('invalid-argument', `${field} is missing.`);
  return v;
}

export async function limit(key: string, max: number, windowSeconds: number, message = 'Too many attempts. Try again later.') {
  if (!(await allow(db, key, max, windowSeconds))) throw new HttpsError('resource-exhausted', message);
}

/** Pro comes only from entitlements/{uid}, written from RevenueCat on the server. */
export async function isPro(uid: string): Promise<boolean> {
  const e = await db.collection('entitlements').doc(uid).get();
  return isActiveEntitlement(e.data());
}

export async function requirePro(uid: string) {
  if (!(await isPro(uid))) throw new HttpsError('permission-denied', 'This is part of Study Buddy Pro.', { reason: 'pro' });
}

/** Admins are listed by hand in admins/{uid} (security plan: no admin claims in tokens). */
export async function requireAdmin(uid: string) {
  const a = await db.collection('admins').doc(uid).get();
  if (!a.exists) throw new HttpsError('permission-denied', 'Not available.');
}
