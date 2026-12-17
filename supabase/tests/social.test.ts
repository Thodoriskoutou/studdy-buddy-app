import { describe, expect, it } from 'vitest';

import { cleanMessage, contactFlag, dayKey, requestId, validateSession } from '../functions/_shared/social.ts';

describe('contactFlag', () => {
  it('spots phone numbers, emails, links and handles', () => {
    expect(contactFlag('Or text me, it’s easier: +44 7700 900123')).toBe('phone');
    expect(contactFlag('mail me at leo.k@uni.gr')).toBe('email');
    expect(contactFlag('notes here https://drive.example.com/x')).toBe('link');
    expect(contactFlag('add me on insta')).toBe('handle');
    expect(contactFlag('my handle is @leo_studies')).toBe('handle');
  });
  it('leaves normal study talk alone', () => {
    expect(contactFlag('Library on Saturday at 17:00?')).toBeNull();
    expect(contactFlag('Chapter 12, exercises 3-7 and 2024 exam')).toBeNull();
    expect(contactFlag('Room 2.14, floor 2')).toBeNull();
  });
});

describe('cleanMessage', () => {
  it('trims and limits', () => {
    expect(cleanMessage('  hi  ')).toBe('hi');
    expect(() => cleanMessage('   ')).toThrow();
    expect(() => cleanMessage('x'.repeat(2001))).toThrow();
    expect(() => cleanMessage(42)).toThrow();
  });
});

describe('validateSession', () => {
  const now = new Date('2026-12-14T12:00:00Z');
  const ok = { at: '2026-12-19T17:00:00Z', place: ' Library,  floor 2 ', learn: 'Integrals', teach: 'Depreciation' };
  it('accepts a session in the next 60 days', () => {
    expect(validateSession(ok, now)).toMatchObject({ place: 'Library, floor 2' });
  });
  it('refuses past, far-future and incomplete sessions', () => {
    expect(() => validateSession({ ...ok, at: '2026-12-01T10:00:00Z' }, now)).toThrow();
    expect(() => validateSession({ ...ok, at: '2027-06-01T10:00:00Z' }, now)).toThrow();
    expect(() => validateSession({ ...ok, place: '' }, now)).toThrow();
    expect(() => validateSession({ ...ok, at: 'soon' }, now)).toThrow();
  });
  it('allows a one-way session with only one subject', () => {
    expect(validateSession({ ...ok, teach: '' }, now)).toMatchObject({ learn: 'Integrals', teach: '' });
    expect(validateSession({ ...ok, learn: undefined }, now)).toMatchObject({ learn: '', teach: 'Depreciation' });
  });
});

describe('ids', () => {
  it('builds request ids and day keys', () => {
    expect(requestId('a', 'b')).toBe('a_b');
    expect(dayKey(new Date('2026-12-14T23:59:00Z'))).toBe('2026-12-14');
  });
});
