import { describe, expect, it, jest } from '@jest/globals';

import { activeFilterCount, DEFAULT_FILTERS } from '../filters';
import { extraNote, schoolLine } from '../cardStore';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

describe('extraNote', () => {
  it('shows the second subject or a count', () => {
    expect(extraNote(['Economics'])).toBeUndefined();
    expect(extraNote(['Economics', 'Statistics'])).toBe('+ Statistics');
    expect(extraNote(['A', 'B', 'C'])).toBe('+ 2 more');
  });
});

describe('schoolLine', () => {
  it('joins programme, school type and level', () => {
    expect(schoolLine({ programme: 'Economics', schoolType: 'university', level: 'Year 3' })).toBe('Economics · University · Year 3');
  });
});

describe('activeFilterCount', () => {
  it('counts changes from the defaults', () => {
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...DEFAULT_FILTERS, maxKm: 5, schoolTypes: ['online'] })).toBe(2);
    expect(activeFilterCount({ ...DEFAULT_FILTERS, course: 'Law', levels: ["Master's"] })).toBe(2);
  });
});
