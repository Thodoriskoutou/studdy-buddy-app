import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';

initializeApp();

/** Shared Firestore handle. Import this module first so the app is initialised. */
export const db = getFirestore();

// Security plan: everything in the EU, small instances, and a hard cap on
// instances so abuse can't run up the bill.
setGlobalOptions({ region: 'europe-west1', maxInstances: 5, memory: '256MiB' });

/** App Check is enforced everywhere except in the local emulator. */
export const isEmulator = process.env.FUNCTIONS_EMULATOR === 'true';
export const enforceAppCheck = !isEmulator;

/** Deterministic id for a pair of users, matching pairOf() in the security rules. */
export const pairId = (a: string, b: string) => (a < b ? `${a}_${b}` : `${b}_${a}`);
