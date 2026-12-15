import { describe, expect, it } from 'vitest';

import { entitlementFrom, isActiveEntitlement, nextBoostAt, sameSecret, webhookUserIds } from '../functions/_shared/pro.ts';

const now = Date.parse('2026-12-14T12:00:00Z');

describe('entitlementFrom', () => {
  it('reads an active Pro entitlement', () => {
    const e = entitlementFrom(
      {
        entitlements: { pro: { expires_date: '2027-01-14T12:00:00Z', product_identifier: 'pro_month' } },
        subscriptions: { pro_month: { store: 'app_store' } },
      },
      now,
    );
    expect(e).toEqual({ pro: true, expiresAt: Date.parse('2027-01-14T12:00:00Z'), productId: 'pro_month', store: 'app_store' });
  });

  it('treats an expired or missing entitlement as free', () => {
    expect(entitlementFrom({ entitlements: { pro: { expires_date: '2026-12-01T00:00:00Z' } } }, now).pro).toBe(false);
    expect(entitlementFrom({ entitlements: {} }, now).pro).toBe(false);
    expect(entitlementFrom(undefined, now).pro).toBe(false);
  });

  it('treats a lifetime entitlement as active', () => {
    expect(entitlementFrom({ entitlements: { pro: { expires_date: null } } }, now)).toMatchObject({ pro: true, expiresAt: null });
  });
});

describe('isActiveEntitlement', () => {
  it('needs pro true and an expiry in the future', () => {
    expect(isActiveEntitlement({ pro: true, expiresAt: now + 1 }, now)).toBe(true);
    expect(isActiveEntitlement({ pro: true, expiresAt: new Date(now - 1).toISOString() }, now)).toBe(false);
    expect(isActiveEntitlement({ pro: true, expiresAt: null }, now)).toBe(true);
    expect(isActiveEntitlement({ pro: 'true' }, now)).toBe(false);
    expect(isActiveEntitlement(undefined, now)).toBe(false);
  });
});

describe('webhook helpers', () => {
  it('collects real user ids and skips anonymous ones', () => {
    expect(
      webhookUserIds({
        app_user_id: 'uid1',
        original_app_user_id: '$RCAnonymousID:abc',
        aliases: ['uid1', '$RCAnonymousID:abc', 'uid2'],
        transferred_to: ['uid3'],
      }).sort(),
    ).toEqual(['uid1', 'uid2', 'uid3']);
    expect(webhookUserIds(undefined)).toEqual([]);
  });

  it('compares the secret exactly', () => {
    expect(sameSecret('Bearer abc', 'Bearer abc')).toBe(true);
    expect(sameSecret('Bearer abd', 'Bearer abc')).toBe(false);
    expect(sameSecret(undefined, 'x')).toBe(false);
    expect(sameSecret('x', '')).toBe(false);
  });

  it('allows one boost a week', () => {
    expect(nextBoostAt(null)).toBe(0);
    expect(nextBoostAt(now)).toBe(now + 7 * 86_400_000);
  });
});
