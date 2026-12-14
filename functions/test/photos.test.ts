import { describe, expect, it } from 'vitest';

import { checkNewOrder, parseUploadPath, safeSearchVerdict } from '../src/photos.js';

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

describe('parseUploadPath', () => {
  it('reads uid and photo id', () => {
    expect(parseUploadPath('uploads/maya/AbCdEf123456')).toEqual({ uid: 'maya', photoId: 'AbCdEf123456' });
  });
  it('ignores other paths and odd ids', () => {
    expect(parseUploadPath('photos/maya/AbCdEf123456')).toBeNull();
    expect(parseUploadPath('uploads/maya/short')).toBeNull();
    expect(parseUploadPath('uploads/maya/../x/AbCdEf123456')).toBeNull();
    expect(parseUploadPath('uploads/maya/AbCdEf12.jpg')).toBeNull();
    expect(parseUploadPath(undefined)).toBeNull();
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
