import type { DocumentData } from 'firebase-admin/firestore';

import type { Fit } from './match.js';
import { signPhotos } from './photoFunctions.js';

/** How many photos a card carries links for. The rest load on the full profile. */
export const PHOTOS_PER_CARD = 3;

/** The card shape the app shows in Discover, Requests and profiles. */
export async function cardFor(
  uid: string,
  p: DocumentData,
  fit: Fit,
  extra: { distance?: string | null; online?: boolean; wantsYou?: boolean; photos?: number } = {},
) {
  const photoIds: string[] = p.photos ?? [];
  return {
    uid,
    firstName: p.firstName as string,
    age: p.age as number,
    schoolType: p.schoolType as string,
    school: p.school as string,
    programme: p.programme as string,
    level: p.level as string,
    bio: (p.bio as string) ?? '',
    strong: (p.strong as string[]) ?? [],
    weak: (p.weak as string[]) ?? [],
    tags: (p.tags as string[]) ?? [],
    photos: await signPhotos(uid, photoIds.slice(0, extra.photos ?? PHOTOS_PER_CARD)),
    photoCount: photoIds.length,
    fit,
    distance: extra.distance ?? null,
    online: extra.online ?? false,
    wantsYou: extra.wantsYou ?? false,
  };
}
