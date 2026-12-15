import { encodeBase64 } from '@std/encoding/base64';

import { cleanJpeg } from '../_shared/jpeg.ts';
import { MAX_EDGE, MAX_PHOTOS, PHOTO_ID, photoPath, safeSearchVerdict, type SafeSearch } from '../_shared/photos.ts';
import { ApiError, db, env, limit, must, pairId, rpc, signPhotos, URL_TTL_SECONDS } from '../_shared/server.ts';

import type { Handlers } from './types.ts';

type Rejection = 'unreadable' | 'explicit' | 'violent' | 'limit' | 'no-profile';
type PhotoResult = { id: string; status: 'ready' } | { id: string; status: 'rejected'; reason: Rejection };

/**
 * SafeSearch on Google's EU endpoint, so images are processed in the EU
 * (security plan, GDPR). Without GOOGLE_VISION_API_KEY the check is skipped
 * and a warning is logged; set the key before launch.
 */
async function safeSearch(jpeg: Uint8Array): Promise<SafeSearch | null> {
  const key = env('GOOGLE_VISION_API_KEY', '');
  if (!key) {
    console.warn('photo check skipped: GOOGLE_VISION_API_KEY is not set');
    return null;
  }
  const res = await fetch(`https://eu-vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requests: [{ image: { content: encodeBase64(jpeg) }, features: [{ type: 'SAFE_SEARCH_DETECTION' }] }],
    }),
  });
  if (!res.ok) throw new ApiError('unavailable', 'We couldn’t check that photo. Try again in a minute.');
  const body = (await res.json()) as { responses?: { safeSearchAnnotation?: SafeSearch; error?: unknown }[] };
  const first = body.responses?.[0];
  if (!first || first.error) throw new ApiError('unavailable', 'We couldn’t check that photo. Try again in a minute.');
  return first.safeSearchAnnotation ?? {};
}

export const photoHandlers: Handlers = {
  /**
   * Checks one upload from uploads/{uid}/{id}.jpg: real JPEG, sensible size,
   * all metadata stripped, SafeSearch passed. Clean photos are published to
   * the photos bucket and added to the profile; the upload is always deleted.
   */
  async processPhoto({ uid, data }) {
    const id = data.id;
    if (typeof id !== 'string' || !PHOTO_ID.test(id)) throw new ApiError('invalid-argument', 'Photo is missing.');
    await limit(`processPhoto:${uid}`, 30, 3600, 'Too many photos. Try again later.');
    const path = photoPath(uid, id);
    const uploads = db().storage.from('uploads');
    const reject = (reason: Rejection): PhotoResult => ({ id, status: 'rejected', reason });

    try {
      const { data: blob, error } = await uploads.download(path);
      if (error || !blob) return reject('unreadable');

      let clean: Uint8Array;
      try {
        const jpeg = cleanJpeg(new Uint8Array(await blob.arrayBuffer()));
        if (Math.max(jpeg.width, jpeg.height) > MAX_EDGE || Math.min(jpeg.width, jpeg.height) < 100) return reject('unreadable');
        clean = jpeg.bytes;
      } catch {
        return reject('unreadable');
      }

      const annotation = await safeSearch(clean);
      if (annotation) {
        const verdict = safeSearchVerdict(annotation);
        if (!verdict.ok) {
          console.info('photo rejected', verdict.reason);
          return reject(verdict.reason);
        }
      }

      const photos = db().storage.from('photos');
      const { error: upErr } = await photos.upload(path, clean, { contentType: 'image/jpeg', upsert: true, cacheControl: '900' });
      if (upErr) throw new ApiError('unavailable', 'Couldn’t save that photo. Try again.');

      const outcome = await rpc<'ok' | 'limit' | 'no-profile'>('add_photo', { uid, photo: id, max_photos: MAX_PHOTOS });
      if (outcome !== 'ok') {
        await photos.remove([path]);
        return reject(outcome);
      }
      return { id, status: 'ready' } satisfies PhotoResult;
    } finally {
      // The raw upload (with its metadata) never stays around.
      await uploads.remove([path]).catch(() => {});
    }
  },

  /** Reorders or removes photos. The first photo is the one on the Discover card. */
  async setPhotos({ uid, data }) {
    await limit(`photos:${uid}`, 60, 3600, 'Too many changes. Try again later.');
    const order = data.order;
    if (!Array.isArray(order) || order.some((x) => typeof x !== 'string')) {
      throw new ApiError('invalid-argument', 'order must be a list of photo ids');
    }
    const removed = await rpc<string[]>('set_photos', { uid, new_order: order });
    if (removed.length > 0) await db().storage.from('photos').remove(removed.map((pid) => photoPath(uid, pid)));
    return { removed: removed.length };
  },

  /** Photo links for your own profile or for someone you are matched with. */
  async photoUrls({ uid: me, data }) {
    const uid = typeof data.uid === 'string' ? data.uid : me;
    await limit(`photoUrls:${me}`, 120, 3600, 'Too many requests. Try again later.');
    if (uid !== me) {
      const match = must(await db().from('matches').select('status').eq('id', pairId(me, uid)).maybeSingle());
      // Only an active match opens someone's photos.
      if (match?.status !== 'active') throw new ApiError('permission-denied', 'Not available.');
    }
    const row = must(await db().from('profiles').select('photos').eq('id', uid).maybeSingle());
    const ids: string[] = row?.photos ?? [];
    const signed = await signPhotos([{ uid, ids }]);
    return { photos: signed.get(uid) ?? [], expiresAt: Date.now() + URL_TTL_SECONDS * 1000 };
  },
};
