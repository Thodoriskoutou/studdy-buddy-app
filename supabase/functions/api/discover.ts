import { FEED_SIZE, parseFilters, rankFeed, SKIP_DAYS, type Candidate } from '../_shared/discover.ts';
import { swapFit } from '../_shared/match.ts';
import { BOOST_EVERY_DAYS, BOOST_HOURS } from '../_shared/pro.ts';
import { subjectKeys } from '../_shared/profile.ts';
import { ApiError, cardsFor, db, isPro, limit, must, profileOf, requirePro, rpc, type ProfileRow } from '../_shared/server.ts';

import type { Handlers } from './types.ts';

const CANDIDATES_PER_QUERY = 100;

type CandidateRow = ProfileRow & { cell: string | null };

function toCandidate(row: CandidateRow): Candidate {
  return {
    uid: row.id,
    firstName: row.first_name ?? '',
    age: row.age ?? 0,
    schoolType: row.school_type ?? 'other',
    school: row.school ?? '',
    programme: row.programme ?? '',
    level: row.level ?? '',
    bio: row.bio ?? '',
    strong: row.strong ?? [],
    weak: row.weak ?? [],
    tags: row.tags ?? [],
    photos: row.photos ?? [],
    cell: row.cell ?? null,
    paused: row.paused === true,
    boostUntil: row.boost_until ? Date.parse(row.boost_until) : 0,
  };
}

const ms = (iso: string | null | undefined) => (iso ? Date.parse(iso) : 0);

export const discoverHandlers: Handlers = {
  /**
   * The Discover deck: people who can teach you something or whom you can
   * teach, ranked by swap fit. Distances are rounded and offset per pair,
   * and photos come as short-lived signed links.
   */
  async discoverFeed({ uid, data }) {
    await limit(`feed:${uid}`, 60, 3600, 'Too many refreshes. Try again later.');
    const filters = parseFilters(data.filters, await isPro(uid));

    const [me, myLoc] = await Promise.all([
      profileOf(uid),
      db().from('locations').select('cell').eq('id', uid).maybeSingle(),
    ]);
    if (!me) throw new ApiError('failed-precondition', 'Finish your profile first.');

    // Blocks (both ways), recent skips, people I already asked and existing
    // matches are left out in SQL.
    const [rows, received] = await Promise.all([
      rpc<CandidateRow[]>('discover_candidates', {
        me: uid,
        learn: filters.learn,
        my_strong: subjectKeys(me.strong),
        my_weak: subjectKeys(me.weak),
        max_rows: CANDIDATES_PER_QUERY,
      }),
      // People who asked me show up first, marked "Wants to study with you".
      db().from('requests').select('from_uid').eq('to_uid', uid).eq('status', 'pending').limit(200),
    ]);
    if (rows.length === 0) return { cards: [], filters };
    const wantsYou = new Set<string>((must(received) ?? []).map((r: { from_uid: string }) => r.from_uid));

    const mine = toCandidate({ ...me, cell: myLoc.data?.cell ?? null });
    const ranked = rankFeed(mine, rows.map(toCandidate), filters, new Set(), FEED_SIZE, wantsYou);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const cards = await cardsFor(
      ranked.map((c) => ({
        row: byId.get(c.uid)!,
        fit: c.fit,
        extra: { distance: c.distance, online: c.online, wantsYou: wantsYou.has(c.uid) },
      })),
    );
    return { cards, filters };
  },

  /** Undo a skip (Pro): brings back the person you skipped most recently. */
  async undoSkip({ uid }) {
    await requirePro(uid);
    await limit(`undoSkip:${uid}`, 60, 3600);
    const since = new Date(Date.now() - SKIP_DAYS * 86_400_000).toISOString();
    const last = must(
      await db().from('skips').select('skipped').eq('skipper', uid).gt('at', since).order('at', { ascending: false }).limit(1),
    );
    const other: string | undefined = last?.[0]?.skipped;
    if (!other) return { card: null };
    must(await db().from('skips').delete().eq('skipper', uid).eq('skipped', other));

    const [me, them, theirBlock] = await Promise.all([
      profileOf(uid),
      profileOf(other),
      db().from('blocks').select('blocker').eq('blocker', other).eq('blocked', uid).maybeSingle(),
    ]);
    if (!me || !them || them.visible !== true || theirBlock.data) return { card: null };
    const [card] = await cardsFor([{ row: them, fit: swapFit(me, them) }]);
    return { card };
  },

  /** Exam boost (Pro): top of Discover in your subjects for 24 hours, once a week. */
  async startBoost({ uid }) {
    await requirePro(uid);
    const r = await rpc<{ boostUntil: string; nextAt: string | null }>('start_boost', {
      uid,
      hours: BOOST_HOURS,
      every_days: BOOST_EVERY_DAYS,
    });
    return { boostUntil: ms(r.boostUntil), nextAt: ms(r.nextAt) };
  },
};
