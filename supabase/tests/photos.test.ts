import { describe, expect, it } from 'vitest';

import { checkNewOrder, PHOTO_ID, photoPath, safeSearchVerdict } from '../functions/_shared/photos.ts';

describe('safeSearchVerdict', () => {
  it('passes ordinary photos', () => {
    expect(safeSearchVerdict({ adult: 'VERY_UNLIKELY', violence: 'UNLIKELY', racy: 'POSSIBLE' })).toEqual({ ok: true });
    expect(safeSearchVerdict({})).toEqual({ ok: true });
  });
  it('refuses likely nudity and very racy photos', () => {
    expect(safeSearchVerdict({ adult: 'LIKELY' })).toEqual({ ok: false, reason: 'explicit' });
    expect(safeSearchVerdict({ racy: 'VERY_LIKELY' })).toEqual({ ok: false, reason: 'explicit' });
    expect(safeSearchVerdict({ racy: 'LIKELY' })).toEqual({ ok: true });
  });
  it('refuses graphic violence', () => {
    expect(safeSearchVerdict({ violence: 'VERY_LIKELY' })).toEqual({ ok: false, reason: 'violent' });
  });
});

describe('photo ids', () => {
  it('accepts the ids the app makes and nothing path-like', () => {
    expect(PHOTO_ID.test('0f8e2b6c9a4d4e1fb2c3d4e5f6a7b8c9')).toBe(true);
    expect(PHOTO_ID.test('short')).toBe(false);
    expect(PHOTO_ID.test('../x/AbCdEf123456')).toBe(false);
    expect(PHOTO_ID.test('AbCdEf12.jpg')).toBe(false);
  });
  it('builds the storage path', () => {
    expect(photoPath('u1', 'AbCdEf123456')).toBe('u1/AbCdEf123456.jpg');
  });
});

describe('checkNewOrder', () => {
  const current = ['a', 'b', 'c'];
  it('allows reordering and removing', () => {
    expect(checkNewOrder(current, ['c', 'a', 'b'])).toEqual(['c', 'a', 'b']);
    expect(checkNewOrder(current, ['b'])).toEqual(['b']);
  });
  it('never adds, duplicates or empties', () => {
    expect(() => checkNewOrder(current, ['a', 'z'])).toThrow();
    expect(() => checkNewOrder(current, ['a', 'a'])).toThrow();
    expect(() => checkNewOrder(current, [])).toThrow();
    expect(() => checkNewOrder(current, 'a')).toThrow();
  });
});
