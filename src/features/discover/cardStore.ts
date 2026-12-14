import { SCHOOL_TYPES } from '@/features/onboarding/data';
import type { DiscoverCard } from '@/lib/firebase';

/**
 * Cards from the last Discover load, so the full profile screen can open
 * instantly without another request. Nothing here is persisted.
 */
const cards = new Map<string, DiscoverCard>();

export const cardStore = {
  set(list: DiscoverCard[]) {
    for (const c of list) cards.set(c.uid, c);
  },
  get: (uid: string) => cards.get(uid),
  remove: (uid: string) => cards.delete(uid),
};

/** "+ Statistics" or "+ 2 more" under the headline subject on the ticket. */
export function extraNote(list: string[]): string | undefined {
  if (list.length <= 1) return undefined;
  return list.length === 2 ? `+ ${list[1]}` : `+ ${list.length - 1} more`;
}

export function schoolLine(c: Pick<DiscoverCard, 'programme' | 'schoolType' | 'level'>): string {
  const type = SCHOOL_TYPES.find((t) => t.id === c.schoolType)?.name ?? '';
  return [c.programme, type, c.level].filter(Boolean).join(' · ');
}
