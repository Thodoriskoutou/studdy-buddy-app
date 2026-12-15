import { describe, expect, it, jest } from '@jest/globals';

import { safeRoute } from '../push';

// babel-jest hoists these mocks above the imports.

jest.mock('expo-notifications', () => ({}));
jest.mock('expo-constants', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () => ({}));
jest.mock('../backend', () => ({ callables: {} }));

describe('safeRoute', () => {
  it('allows the screens a notification may open', () => {
    expect(safeRoute('/requests')).toBe('/requests');
    expect(safeRoute('/chats')).toBe('/chats');
    expect(safeRoute('/chat/abc_def')).toBe('/chat/abc_def');
    expect(safeRoute('/match/uid1_uid2')).toBe('/match/uid1_uid2');
  });

  it('ignores anything else', () => {
    expect(safeRoute(undefined)).toBeNull();
    expect(safeRoute(42)).toBeNull();
    expect(safeRoute('https://evil.example')).toBeNull();
    expect(safeRoute('/settings')).toBeNull();
    expect(safeRoute('/chat/../settings')).toBeNull();
    expect(safeRoute('/chat/a')).toBeNull();
  });
});
