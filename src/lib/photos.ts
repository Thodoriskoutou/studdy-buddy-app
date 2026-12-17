import { randomUUID } from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { callables, currentUid, supabase, type PhotoResult } from './backend';
import { isDemo } from './demo/mode';
import { rememberDemoPhoto } from './demo/server';

export type { PhotoResult };

/** Plain-language reasons for the app to show. */
export const REJECTION_TEXT: Record<Extract<PhotoResult, { status: 'rejected' }>['reason'], string> = {
  unreadable: 'We couldn’t read that photo. Try another one.',
  explicit: 'That photo didn’t pass our check. Please choose a different one.',
  violent: 'That photo didn’t pass our check. Please choose a different one.',
  limit: 'You already have 6 photos. Remove one first.',
  'no-profile': 'Finish your profile first, then add photos.',
  timeout: 'That photo is taking a while. Try again in a moment.',
};

const MAX_EDGE = 1600;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function fromBase64(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0;
  let value = 0;
  let at = 0;
  for (const c of clean) {
    value = (value << 6) | B64.indexOf(c);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[at++] = (value >> bits) & 0xff;
    }
  }
  return out.subarray(0, at);
}

/**
 * Shrinks to at most 1600 px on the long edge and re-encodes as JPEG, which
 * also turns HEIC into JPEG and drops the photo's metadata (location
 * included). The server checks it again and strips anything left.
 */
async function prepare(uri: string): Promise<Uint8Array> {
  const ctx = ImageManipulator.manipulate(uri, { maxWidth: MAX_EDGE * 2, maxHeight: MAX_EDGE * 2 });
  const first = await ctx.renderAsync();
  const scale = Math.min(1, MAX_EDGE / Math.max(first.width, first.height));
  const image =
    scale < 1
      ? await ImageManipulator.manipulate(uri, { maxWidth: MAX_EDGE * 2, maxHeight: MAX_EDGE * 2 })
          .resize({ width: Math.round(first.width * scale), height: Math.round(first.height * scale) })
          .renderAsync()
      : first;
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
  if (!result.base64) throw new Error('Could not read photo');
  return fromBase64(result.base64);
}

/**
 * Uploads one photo to the private uploads bucket ({uid}/{id}.jpg), then asks
 * the server to check it. It only becomes visible once it passes.
 */
export async function uploadPhoto(localUri: string): Promise<PhotoResult> {
  const uid = currentUid();
  if (!uid) throw new Error('Not signed in');
  const id = randomUUID().replace(/-/g, '');
  const bytes = await prepare(localUri);
  // The demo has no photo server: it shows the photo straight from the phone.
  if (isDemo()) await rememberDemoPhoto(id, localUri);
  const { error } = await supabase.storage.from('uploads').upload(`${uid}/${id}.jpg`, bytes, { contentType: 'image/jpeg' });
  if (error) throw error;
  try {
    const { data } = await callables.processPhoto()({ id });
    return data;
  } catch (e) {
    if ((e as { code?: string }).code === 'unavailable') return { id, status: 'rejected', reason: 'timeout' };
    throw e;
  }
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
