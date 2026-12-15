/**
 * Swap fit: how well two people can help each other. Matching is on subjects,
 * never looks. Subjects are compared case-insensitively.
 */

export type MatchProfile = {
  strong: string[];
  weak: string[];
  tags: string[];
  school?: string;
  programme?: string;
};

export const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const keys = (list: string[]) => new Set(list.map(key));

export type Fit = {
  score: number; // 0–100
  theyTeachMe: string[]; // their strong ∩ my weak, in their wording
  iTeachThem: string[]; // my strong ∩ their weak, in my wording
  sharedTags: string[];
};

export function swapFit(me: MatchProfile, them: MatchProfile): Fit {
  const myWeak = keys(me.weak);
  const theirWeak = keys(them.weak);
  const myTags = keys(me.tags);

  const theyTeachMe = them.strong.filter((s) => myWeak.has(key(s)));
  const iTeachThem = me.strong.filter((s) => theirWeak.has(key(s)));
  const sharedTags = them.tags.filter((t) => myTags.has(key(t)));

  // Covering two or three of someone's needs counts as fully helpful.
  const teachMe = Math.min(1, theyTeachMe.length / Math.max(1, Math.min(me.weak.length, 3)));
  const teachThem = Math.min(1, iTeachThem.length / Math.max(1, Math.min(them.weak.length, 3)));
  let score = 0.42 * teachMe + 0.42 * teachThem + 0.1 * Math.min(1, sharedTags.length / 3);
  if (me.programme && them.programme && key(me.programme) === key(them.programme)) score += 0.04;
  if (me.school && them.school && key(me.school) === key(them.school)) score += 0.02;

  // A real two-way swap always ranks above a one-way favour.
  if (theyTeachMe.length > 0 && iTeachThem.length > 0) score = Math.max(score, 0.6);
  else score = Math.min(score, 0.55);

  return { score: Math.round(Math.min(1, score) * 100), theyTeachMe, iTeachThem, sharedTags };
}
