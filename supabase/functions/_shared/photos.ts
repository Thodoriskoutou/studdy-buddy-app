/**
 * Photo pipeline (security plan, "Photos").
 *
 * The app shrinks and re-encodes each photo to JPEG, then uploads it to the
 * private `uploads` bucket at {uid}/{photoId}.jpg, which nobody can read. The
 * api function checks it is a real JPEG, strips every metadata block (EXIF,
 * GPS, XMP, comments), runs a SafeSearch check, and only then publishes it to
 * the private `photos` bucket and adds it to the profile. The upload is always
 * deleted.
 */

export const MAX_PHOTOS = 6;
/** The app sends at most 1600 px; a little slack for rounding. */
export const MAX_EDGE = 2048;
export const PHOTO_ID = /^[A-Za-z0-9_-]{8,40}$/;

export type Likelihood = 'UNKNOWN' | 'VERY_UNLIKELY' | 'UNLIKELY' | 'POSSIBLE' | 'LIKELY' | 'VERY_LIKELY';
export type SafeSearch = { adult?: Likelihood | null; violence?: Likelihood | null; racy?: Likelihood | null };

const rank: Record<Likelihood, number> = {
  UNKNOWN: 0,
  VERY_UNLIKELY: 1,
  UNLIKELY: 2,
  POSSIBLE: 3,
  LIKELY: 4,
  VERY_LIKELY: 5,
};

/**
 * Nudity or graphic violence that is likely gets refused. "Racy" is only
 * refused when very likely, so swimwear at the beach still passes.
 */
export function safeSearchVerdict(s: SafeSearch): { ok: true } | { ok: false; reason: 'explicit' | 'violent' } {
  const r = (l?: Likelihood | null) => (l ? rank[l] ?? 0 : 0);
  if (r(s.adult) >= rank.LIKELY || r(s.racy) >= rank.VERY_LIKELY) return { ok: false, reason: 'explicit' };
  if (r(s.violence) >= rank.LIKELY) return { ok: false, reason: 'violent' };
  return { ok: true };
}

/** Where a photo lives, the same in the `uploads` and `photos` buckets. */
export const photoPath = (uid: string, photoId: string) => `${uid}/${photoId}.jpg`;

/**
 * Checks a reorder or removal sent by the app: it may only drop or reorder
 * photos that are already on the profile, never add new ones.
 */
export function checkNewOrder(current: string[], next: unknown): string[] {
  if (!Array.isArray(next) || next.some((x) => typeof x !== 'string')) throw new Error('order must be a list of photo ids');
  const ids = next as string[];
  if (new Set(ids).size !== ids.length) throw new Error('order has duplicates');
  if (ids.some((id) => !current.includes(id))) throw new Error('order has an unknown photo');
  if (ids.length < Math.min(current.length, 1)) throw new Error('keep at least one photo');
  return ids;
}
