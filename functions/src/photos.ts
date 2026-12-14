/**
 * Photo pipeline (security plan, "Photos").
 *
 * The app uploads to uploads/{uid}/{photoId}, which nobody can read. This
 * function re-encodes the image (which drops EXIF, including GPS), shrinks it,
 * runs a SafeSearch check, and only then publishes photos/{uid}/{photoId} and
 * adds it to the profile. The upload is always deleted.
 */

export const MAX_PHOTOS = 6;
export const MAX_EDGE = 1600;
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

/** Parses uploads/{uid}/{photoId}; anything else is ignored. */
export function parseUploadPath(name: string | undefined): { uid: string; photoId: string } | null {
  const m = /^uploads\/([A-Za-z0-9_-]{1,128})\/([A-Za-z0-9_-]+)$/.exec(name ?? '');
  if (!m || !PHOTO_ID.test(m[2])) return null;
  return { uid: m[1], photoId: m[2] };
}

export const photoPath = (uid: string, photoId: string) => `photos/${uid}/${photoId}`;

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
