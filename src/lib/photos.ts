import { doc, onSnapshot } from '@react-native-firebase/firestore';
import { putFile, ref } from '@react-native-firebase/storage';
import { randomUUID } from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { auth, db, storage } from './firebase';

export type PhotoResult =
  | { id: string; status: 'ready' }
  | { id: string; status: 'rejected'; reason: 'unreadable' | 'explicit' | 'violent' | 'limit' | 'no-profile' | 'timeout' };

/** Plain-language reasons for the app to show. */
export const REJECTION_TEXT: Record<Exclude<PhotoResult, { status: 'ready' }>['reason'], string> = {
  unreadable: 'We couldn’t read that photo. Try another one.',
  explicit: 'That photo didn’t pass our check. Please choose a different one.',
  violent: 'That photo didn’t pass our check. Please choose a different one.',
  limit: 'You already have 6 photos. Remove one first.',
  'no-profile': 'Finish your profile first, then add photos.',
  timeout: 'That photo is taking a while. It will show up once it’s checked.',
};

/**
 * Shrinks to at most 2048 px and saves as JPEG, so HEIC photos work and
 * uploads stay small. The server re-encodes again and strips all metadata.
 */
async function prepare(uri: string): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri);
  ctx.resize({ width: 2048 });
  const image = await ctx.renderAsync();
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return result.uri;
}

/** Waits for processPhotoUpload to report back on users/{uid}/photoStatus/{id}. */
function waitForStatus(uid: string, id: string, timeoutMs = 45_000): Promise<PhotoResult> {
  return new Promise((resolve) => {
    let unsub = () => {};
    const timer = setTimeout(() => {
      unsub();
      resolve({ id, status: 'rejected', reason: 'timeout' });
    }, timeoutMs);
    unsub = onSnapshot(doc(db(), 'users', uid, 'photoStatus', id), (snap) => {
      const data = snap.data();
      if (!data?.status) return;
      clearTimeout(timer);
      unsub();
      resolve(data.status === 'ready' ? { id, status: 'ready' } : { id, status: 'rejected', reason: data.reason ?? 'unreadable' });
    });
  });
}

/**
 * Uploads one photo to the private inbox (uploads/{uid}/{id}). It only becomes
 * visible after the server has cleaned and checked it.
 */
export async function uploadPhoto(localUri: string): Promise<PhotoResult> {
  const uid = auth().currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  const id = randomUUID().replace(/-/g, '');
  const file = await prepare(localUri);
  const status = waitForStatus(uid, id);
  await putFile(ref(storage(), `uploads/${uid}/${id}`), file, { contentType: 'image/jpeg' });
  return status;
}

/** Uploads several photos one after another, in order (the first is the main photo). */
export async function uploadPhotos(uris: string[]): Promise<PhotoResult[]> {
  const results: PhotoResult[] = [];
  for (const uri of uris) {
    try {
      results.push(await uploadPhoto(uri));
    } catch {
      results.push({ id: '', status: 'rejected', reason: 'unreadable' });
    }
  }
  return results;
}
