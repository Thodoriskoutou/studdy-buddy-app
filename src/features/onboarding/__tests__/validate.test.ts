import { describe, expect, it } from '@jest/globals';

import { cleanFirstName, cleanSubject } from '../validate';

describe('cleanFirstName', () => {
  it('trims and collapses spaces', () => {
    expect(cleanFirstName('  Maya   Rose ')).toBe('Maya Rose');
  });
  it('caps at 40 characters', () => {
    expect(cleanFirstName('a'.repeat(60))).toHaveLength(40);
  });
});

describe('cleanSubject', () => {
  it('returns empty for blank input', () => {
    expect(cleanSubject('   ')).toBe('');
  });
  it('caps at 60 characters', () => {
    expect(cleanSubject('x'.repeat(80))).toHaveLength(60);
  });
});
