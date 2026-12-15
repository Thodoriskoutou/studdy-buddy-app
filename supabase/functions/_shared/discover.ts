/**
 * Discover feed ranking (pure, so it can be unit-tested without a database).
 * Loading candidates and signing photo links lives in api/discover.ts.
 */
import { cellDistanceKm, isValidCell, pairOffsetKm, roundDistance } from './geo.ts';
import { key, swapFit, type Fit } from './match.ts';
import { LEVELS, SCHOOL_TYPES } from './profile.ts';

export const FEED_SIZE = 20;
export const SKIP_DAYS = 30;
export const MIN_KM = 1;
export const MAX_KM = 50;

export type Filters = {
  maxKm: number | null; // null = any distance
  includeOnline: boolean;
  schoolTypes: string[]; // empty = all
  learn: string | null; // only people who can teach me this subject
  /** Pro: words that must appear in their course, e.g. "computer science". */
  course: string | null;
  /** Pro: year / level of study. Empty = all. */
  levels: string[];
};

export const DEFAULT_FILTERS: Filters = {
  maxKm: 25,
  includeOnline: true,
  schoolTypes: [],
  learn: null,
  course: null,
  levels: [],
};

/** Exam boost lifts a person above everyone except people who asked you. */
export const BOOST_RANK = 500;

/** Cleans filters sent by the app; anything odd falls back to the default. Pro filters need `pro`. */
export function parseFilters(raw: unknown, pro = false): Filters {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const maxKm =
    r.maxKm === null
      ? null
      : typeof r.maxKm === 'number' && Number.isFinite(r.maxKm)
        ? Math.min(MAX_KM, Math.max(MIN_KM, Math.round(r.maxKm)))
        : DEFAULT_FILTERS.maxKm;
  const schoolTypes = Array.isArray(r.schoolTypes)
    ? r.schoolTypes.filter((t): t is string => SCHOOL_TYPES.includes(t as never))
    : [];
  const learn = typeof r.learn === 'string' && r.learn.trim().length > 0 && r.learn.length <= 60 ? key(r.learn) : null;
  const course =
    pro && typeof r.course === 'string' && r.course.trim().length >= 2 && r.course.length <= 60 ? key(r.course) : null;
  const levels =
    pro && Array.isArray(r.levels) ? r.levels.filter((l): l is string => LEVELS.includes(l as never)) : [];
  return {
    maxKm,
    includeOnline: typeof r.includeOnline === 'boolean' ? r.includeOnline : DEFAULT_FILTERS.includeOnline,
    schoolTypes,
    learn,
    course,
    levels,
  };
}

export type Candidate = {
  uid: string;
  firstName: string;
  age: number;
  schoolType: string;
  school: string;
  programme: string;
  level: string;
  bio: string;
  strong: string[];
  weak: string[];
  tags: string[];
  photos: string[];
  cell: string | null;
  /** Hidden from Discover by its owner ("Pause my profile"). */
  paused?: boolean;
  /** ms since epoch; boosted until then (Pro exam boost). */
  boostUntil?: number;
};

export type Me = Candidate;

export type RankedCard = {
  uid: string;
  fit: Fit;
  distance: string | null;
  online: boolean;
};

/** Open to studying over a call: online students, or anyone who picked "Online call". */
export const isOnlineFriendly = (c: Pick<Candidate, 'schoolType' | 'tags'>) =>
  c.schoolType === 'online' || c.tags.some((t) => key(t) === 'online call');

/**
 * Filters and ranks candidates. `excluded` holds blocked (both ways) and
 * recently skipped people. Only rounded distances leave this function.
 */
export function rankFeed(
  me: Me,
  candidates: Candidate[],
  filters: Filters,
  excluded: Set<string>,
  limit = FEED_SIZE,
  /** People who already asked me: they rank first. */
  wantsYou: Set<string> = new Set(),
  now = Date.now(),
): RankedCard[] {
  const out: (RankedCard & { km: number | null; boosted: boolean })[] = [];
  for (const c of candidates) {
    if (c.uid === me.uid || excluded.has(c.uid) || c.photos.length === 0 || c.paused) continue;
    if (filters.levels.length > 0 && !filters.levels.includes(c.level)) continue;
    if (filters.course && !key(c.programme).includes(filters.course)) continue;
    if (filters.schoolTypes.length > 0 && !filters.schoolTypes.includes(c.schoolType)) continue;
    if (filters.learn && !c.strong.some((s) => key(s) === filters.learn)) continue;

    const fit = swapFit(me, c);
    // Discover only shows people who can actually help, or whom I can help.
    if (fit.theyTeachMe.length === 0 && fit.iTeachThem.length === 0) continue;

    const online = isOnlineFriendly(c);
    let km: number | null = null;
    let distance: string | null = null;
    if (me.cell && isValidCell(me.cell) && c.cell && isValidCell(c.cell)) {
      const r = roundDistance(cellDistanceKm(me.cell, c.cell) + pairOffsetKm(me.uid, c.uid));
      km = r.km;
      distance = r.label;
    }

    if (filters.maxKm !== null && me.cell) {
      const near = km !== null && km <= filters.maxKm;
      const remoteOk = filters.includeOnline && online;
      if (!near && !remoteOk) continue;
    }
    out.push({ uid: c.uid, fit, distance, online, km, boosted: (c.boostUntil ?? 0) > now });
  }

  const boost = (c: RankedCard & { boosted: boolean }) => (wantsYou.has(c.uid) ? 1000 : 0) + (c.boosted ? BOOST_RANK : 0);
  out.sort((a, b) => boost(b) + b.fit.score - (boost(a) + a.fit.score) || (a.km ?? 999) - (b.km ?? 999) || (a.uid < b.uid ? -1 : 1));
  return out.slice(0, limit).map(({ km: _km, boosted: _b, ...card }) => card);
}
