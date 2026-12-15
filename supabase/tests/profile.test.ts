import { describe, expect, it } from 'vitest';

import { ageOn, subjectKeys, validateEditable, validateProfile, ValidationError } from '../functions/_shared/profile.ts';

const today = new Date(Date.UTC(2026, 11, 14));
const good = {
  firstName: '  Maya ',
  birthdate: '2005-03-14',
  schoolType: 'university',
  school: 'University of Macedonia',
  programme: 'Economics',
  level: "Bachelor's",
  strong: ['Accounting', 'accounting', 'Business English'],
  weak: ['Mathematics II'],
  tags: ['Night owl'],
};

function reason(fn: () => unknown) {
  try {
    fn();
  } catch (e) {
    return e instanceof ValidationError ? e.reason : 'other';
  }
  return 'none';
}

describe('ageOn', () => {
  it('turns 18 on the birthday, not the day before', () => {
    expect(ageOn('2008-12-14', today)).toBe(18);
    expect(ageOn('2008-12-15', today)).toBe(17);
  });
});

describe('validateProfile', () => {
  it('cleans a good profile and computes age', () => {
    const { profile, age } = validateProfile(good, today);
    expect(age).toBe(21);
    expect(profile.firstName).toBe('Maya');
    expect(profile.strong).toEqual(['accounting', 'Business English']);
  });
  it('refuses under-18s with the underage reason', () => {
    expect(reason(() => validateProfile({ ...good, birthdate: '2008-12-15' }, today))).toBe('underage');
  });
  it('refuses impossible or malformed dates', () => {
    expect(reason(() => validateProfile({ ...good, birthdate: '2005-02-30' }, today))).toBe('invalid');
    expect(reason(() => validateProfile({ ...good, birthdate: '14/03/2005' }, today))).toBe('invalid');
    expect(reason(() => validateProfile({ ...good, birthdate: '1900-01-01' }, today))).toBe('invalid');
  });
  it('needs at least one subject on each side, at most 8', () => {
    expect(reason(() => validateProfile({ ...good, weak: [] }, today))).toBe('invalid');
    expect(reason(() => validateProfile({ ...good, strong: Array.from({ length: 9 }, (_, i) => `S${i}`) }, today))).toBe(
      'invalid',
    );
  });
  it('refuses a subject in both lists', () => {
    expect(reason(() => validateProfile({ ...good, weak: ['Accounting'] }, today))).toBe('invalid');
  });
  it('refuses unknown enum values and extra-long text', () => {
    expect(reason(() => validateProfile({ ...good, schoolType: 'castle' }, today))).toBe('invalid');
    expect(reason(() => validateProfile({ ...good, firstName: 'x'.repeat(41) }, today))).toBe('invalid');
    expect(reason(() => validateProfile(null, today))).toBe('invalid');
  });
});

describe('validateEditable', () => {
  const base = {
    firstName: 'Maya',
    schoolType: 'university',
    school: 'AUTH',
    programme: 'Economics',
    level: "Bachelor's",
    strong: ['Statistics'],
    weak: ['Spanish'],
    tags: [],
  };
  it('accepts a bio and trims it', () => {
    expect(validateEditable({ ...base, bio: '  Night owl  ' }, { withBio: true }).bio).toBe('Night owl');
  });
  it('refuses a long bio', () => {
    expect(() => validateEditable({ ...base, bio: 'x'.repeat(301) }, { withBio: true })).toThrow(ValidationError);
  });
  it('lower-cases subject keys', () => {
    expect(subjectKeys(['Statistics', ' statistics ', 'Linear  Algebra'])).toEqual(['statistics', 'linear algebra']);
  });
});
