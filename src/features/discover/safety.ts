import { addDoc, collection, doc, serverTimestamp, setDoc } from '@react-native-firebase/firestore';

import { auth, db } from '@/lib/firebase';

export const REPORT_REASONS = [
  'Fake profile or scam',
  'Inappropriate photos',
  'Harassment or hate',
  'Seems under 18',
  'Spam or selling',
  'Something else',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

const me = () => {
  const uid = auth().currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  return uid;
};

/** Hides someone from Discover for 30 days. */
export async function skip(uid: string) {
  await setDoc(doc(db(), 'users', me(), 'skips', uid), { at: serverTimestamp() });
}

/** Blocking is silent: the other person is never told. */
export async function block(uid: string) {
  await setDoc(doc(db(), 'users', me(), 'blocks', uid), { at: serverTimestamp() });
}

/** Reports go to the moderation queue (reports collection, write-only from the app). */
export async function report(uid: string, reason: ReportReason, details: string, alsoBlock: boolean) {
  const data: Record<string, unknown> = { reporter: me(), reported: uid, reason, createdAt: serverTimestamp() };
  const trimmed = details.trim().slice(0, 1000);
  if (trimmed) data.details = trimmed;
  await addDoc(collection(db(), 'reports'), data);
  if (alsoBlock) await block(uid);
}
