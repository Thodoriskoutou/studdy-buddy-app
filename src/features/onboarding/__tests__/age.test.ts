import { describe, expect, it } from '@jest/globals';

import { ageOn, checkBirthday } from '../age';

const today = new Date(2026, 11, 14); // 14 Dec 2026

describe('ageOn', () => {
  it('counts the birthday itself as the new year', () => {
    expect(ageOn(2008, 12, 14, today)).toBe(18);
  });
  it('is one less the day before the birthday', () => {
    expect(ageOn(2008, 12, 15, today)).toBe(17);
  });
});

describe('checkBirthday', () => {
  it('waits for all three fields', () => {
    expect(checkBirthday('14', '03', '20', today)).toEqual({ status: 'incomplete' });
    expect(checkBirthday('', '03', '2005', today)).toEqual({ status: 'incomplete' });
  });
  it('accepts an adult and returns an ISO date', () => {
    expect(checkBirthday('14', '3', '2005', today)).toEqual({ status: 'adult', age: 21, isoDate: '2005-03-14' });
  });
  it('accepts someone who turns 18 today', () => {
    expect(checkBirthday('14', '12', '2008', today).status).toBe('adult');
  });
  it('refuses someone who turns 18 tomorrow', () => {
    expect(checkBirthday('15', '12', '2008', today)).toEqual({ status: 'minor', age: 17 });
  });
  it('rejects impossible dates', () => {
    expect(checkBirthday('31', '02', '2000', today).status).toBe('invalid');
    expect(checkBirthday('10', '13', '2000', today).status).toBe('invalid');
    expect(checkBirthday('00', '01', '2000', today).status).toBe('invalid');
    expect(checkBirthday('01', '01', '1900', today).status).toBe('invalid');
    expect(checkBirthday('01', '01', '2030', today).status).toBe('invalid');
  });
  it('knows leap years', () => {
    expect(checkBirthday('29', '02', '2004', today).status).toBe('adult');
    expect(checkBirthday('29', '02', '2005', today).status).toBe('invalid');
  });
});
