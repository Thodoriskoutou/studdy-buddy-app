import { describe, expect, it } from 'vitest';

import { cellDistanceKm, decodeGeohash, encodeGeohash, isValidCell, pairOffsetKm, roundDistance } from '../functions/_shared/geo.ts';

describe('geohash', () => {
  it('encodes a known point', () => {
    // Reference example from the geohash spec (57.64911, 10.40744) → u4pruydqqvj
    expect(encodeGeohash(57.64911, 10.40744, 11)).toBe('u4pruydqqvj');
    expect(encodeGeohash(40.6264, 22.9484)).toBe('sx0r45');
  });
  it('decodes to within the cell', () => {
    const c = decodeGeohash(encodeGeohash(40.6264, 22.9484));
    expect(Math.abs(c.lat - 40.6264)).toBeLessThan(0.003);
    expect(Math.abs(c.lng - 22.9484)).toBeLessThan(0.006);
  });
  it('validates cells', () => {
    expect(isValidCell('sx0r1u')).toBe(true);
    expect(isValidCell('sx0r1')).toBe(false);
    expect(isValidCell('sx0r1a')).toBe(false); // 'a' is not in the alphabet
    expect(isValidCell(42)).toBe(false);
  });
  it('measures distance between cells', () => {
    const athens = encodeGeohash(37.9838, 23.7275);
    const thess = encodeGeohash(40.6401, 22.9444);
    expect(cellDistanceKm(athens, thess)).toBeGreaterThan(295);
    expect(cellDistanceKm(athens, thess)).toBeLessThan(310);
  });
});

describe('roundDistance', () => {
  it('never shows anything under 1 km precisely', () => {
    expect(roundDistance(0).label).toBe('Under 1 km');
    expect(roundDistance(0.9).label).toBe('Under 1 km');
  });
  it('whole km up to 10, then steps of 5', () => {
    expect(roundDistance(2.4).label).toBe('2 km away');
    expect(roundDistance(9.4).label).toBe('9 km away');
    expect(roundDistance(12.4).label).toBe('10 km away');
    expect(roundDistance(13).label).toBe('15 km away');
  });
});

describe('pairOffsetKm', () => {
  it('is the same for both directions and stays small', () => {
    expect(pairOffsetKm('a', 'b')).toBe(pairOffsetKm('b', 'a'));
    for (const [x, y] of [['a', 'b'], ['maya', 'leo'], ['u1', 'u2']]) {
      expect(Math.abs(pairOffsetKm(x, y))).toBeLessThanOrEqual(0.6);
    }
  });
});
