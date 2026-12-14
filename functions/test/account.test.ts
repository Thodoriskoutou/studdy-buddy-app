import { describe, expect, it } from 'vitest';

import { otherPerson, pick, toPlain } from '../src/account.js';
import { evidenceFrom, shouldSuspend } from '../src/moderation.js';

const ts = (iso: string) => ({ toDate: () => new Date(iso) });

describe('export helpers', () => {
  it('turns Firestore values into plain JSON', () => {
    expect(toPlain({ a: ts('2026-01-01T00:00:00Z'), b: [1, 'x', null], c: { d: true }, e: undefined })).toEqual({
      a: '2026-01-01T00:00:00.000Z',
      b: [1, 'x', null],
      c: { d: true },
      e: null,
    });
  });

  it('keeps only the listed fields', () => {
    expect(pick({ birthdate: '2000-01-01', secret: 1 }, ['birthdate', 'missing'])).toEqual({ birthdate: '2000-01-01' });
    expect(pick(undefined, ['a'])).toEqual({});
  });

  it('names other people by first name only', () => {
    expect(otherPerson('Leo')).toBe('Leo');
    expect(otherPerson(undefined)).toBe('Someone');
  });
});

describe('moderation helpers', () => {
  it('labels chat evidence by role, not user id', () => {
    const ev = evidenceFrom(
      [
        { sender: 'me', kind: 'text', text: 'hi', createdAt: ts('2026-01-01T00:00:00Z') },
        { sender: 'them', kind: 'session', createdAt: null },
      ],
      'me',
    );
    expect(ev).toEqual([
      { from: 'reporter', kind: 'text', text: 'hi', at: '2026-01-01T00:00:00.000Z' },
      { from: 'reported', kind: 'session', text: null, at: null },
    ]);
  });

  it('suspends on the third upheld report', () => {
    expect(shouldSuspend(2)).toBe(false);
    expect(shouldSuspend(3)).toBe(true);
  });
});
