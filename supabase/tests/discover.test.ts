import { describe, expect, it } from 'vitest';

import { parseFilters, rankFeed, type Candidate } from '../functions/_shared/discover.ts';
import { encodeGeohash } from '../functions/_shared/geo.ts';

// Thessaloniki centre and points roughly 3 km and 40 km away.
const here = encodeGeohash(40.6264, 22.9484);
const near = encodeGeohash(40.6264, 22.9844);
const far = encodeGeohash(40.98, 22.9484);

const person = (uid: string, over: Partial<Candidate> = {}): Candidate => ({
  uid,
  firstName: uid,
  age: 21,
  schoolType: 'university',
  school: 'AUTH',
  programme: 'Economics',
  level: "Bachelor's",
  bio: '',
  strong: ['Statistics'],
  weak: ['Spanish'],
  tags: [],
  photos: ['p1'],
  cell: here,
  ...over,
});

const me = person('me', { strong: ['Spanish'], weak: ['Statistics'] });
const anywhere = parseFilters({ maxKm: null });

describe('parseFilters', () => {
  it('clamps distance and drops unknown school types', () => {
    expect(parseFilters({ maxKm: 400, schoolTypes: ['university', 'castle'] })).toMatchObject({
      maxKm: 50,
      schoolTypes: ['university'],
    });
    expect(parseFilters({ maxKm: 0 }).maxKm).toBe(1);
    expect(parseFilters(undefined).maxKm).toBe(25);
    expect(parseFilters({ learn: '  STATISTICS ' }).learn).toBe('statistics');
  });
});

describe('rankFeed', () => {
  it('ranks two-way swaps first and excludes me, blocked, photo-less and unhelpful people', () => {
    const cards = rankFeed(
      me,
      [
        me,
        person('oneway', { weak: ['Physics'] }),
        person('swap'),
        person('blocked'),
        person('nophotos', { photos: [] }),
        person('useless', { strong: ['Art'], weak: ['Music'] }),
      ],
      anywhere,
      new Set(['blocked']),
    );
    expect(cards.map((c) => c.uid)).toEqual(['swap', 'oneway']);
    expect(cards[0].fit.theyTeachMe).toEqual(['Statistics']);
  });

  it('only shows rounded distances and applies the distance filter', () => {
    const within10 = parseFilters({ maxKm: 10, includeOnline: false });
    const cards = rankFeed(me, [person('near', { cell: near }), person('far', { cell: far })], within10, new Set());
    expect(cards.map((c) => c.uid)).toEqual(['near']);
    expect(cards[0].distance).toMatch(/^(Under 1 km|\d+ km away)$/);
  });

  it('keeps online partners beyond the distance when asked', () => {
    const online = person('online', { cell: far, schoolType: 'online' });
    expect(rankFeed(me, [online], parseFilters({ maxKm: 10, includeOnline: true }), new Set())).toHaveLength(1);
    expect(rankFeed(me, [online], parseFilters({ maxKm: 10, includeOnline: false }), new Set())).toHaveLength(0);
  });

  it('skips the distance filter when I have no location', () => {
    const cards = rankFeed({ ...me, cell: null }, [person('far', { cell: far })], parseFilters({ maxKm: 5 }), new Set());
    expect(cards).toHaveLength(1);
    expect(cards[0].distance).toBeNull();
  });

  it('applies school type and learn filters', () => {
    const list = [person('uni'), person('boot', { schoolType: 'bootcamp' })];
    expect(rankFeed(me, list, { ...anywhere, schoolTypes: ['bootcamp'] }, new Set()).map((c) => c.uid)).toEqual(['boot']);
    expect(rankFeed(me, list, { ...anywhere, learn: 'physics' }, new Set())).toHaveLength(0);
  });

  it('puts people who already asked me first', () => {
    const list = [person('swap'), person('oneway', { weak: ['Physics'] })];
    const cards = rankFeed(me, list, anywhere, new Set(), 20, new Set(['oneway']));
    expect(cards.map((c) => c.uid)).toEqual(['oneway', 'swap']);
  });
});

describe('Pro filters, pause and boost', () => {
  it('ignores course and year filters without Pro', () => {
    const f = parseFilters({ course: 'Computer Science', levels: ["Master's"] });
    expect(f.course).toBeNull();
    expect(f.levels).toEqual([]);
    const pro = parseFilters({ course: ' Computer Science ', levels: ["Master's", 'Wizard'] }, true);
    expect(pro.course).toBe('computer science');
    expect(pro.levels).toEqual(["Master's"]);
  });

  it('filters by course words and level for Pro', () => {
    const f = parseFilters({ maxKm: null, course: 'econ', levels: ["Bachelor's"] }, true);
    const out = rankFeed(
      me,
      [person('a'), person('b', { programme: 'Law' }), person('c', { level: "Master's" })],
      f,
      new Set(),
    );
    expect(out.map((c) => c.uid)).toEqual(['a']);
  });

  it('hides paused profiles', () => {
    const out = rankFeed(me, [person('a', { paused: true }), person('b')], anywhere, new Set());
    expect(out.map((c) => c.uid)).toEqual(['b']);
  });

  it('puts boosted people first, after people who asked you', () => {
    const now = 1_000_000;
    const out = rankFeed(
      me,
      [
        person('plain', { tags: ['x'] }),
        person('boosted', { boostUntil: now + 1000 }),
        person('expired', { boostUntil: now - 1 }),
        person('asked'),
      ],
      anywhere,
      new Set(),
      20,
      new Set(['asked']),
      now,
    );
    expect(out.map((c) => c.uid).slice(0, 2)).toEqual(['asked', 'boosted']);
  });
});
