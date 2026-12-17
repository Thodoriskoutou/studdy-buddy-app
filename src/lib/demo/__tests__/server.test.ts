import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';

import { demoFetch } from '../server';
import { DEMO_UID, resetState } from '../store';

// babel-jest hoists this above the imports.
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const base = 'https://not-configured.invalid';

async function api(name: string, body: unknown = {}) {
  const res = await demoFetch(`${base}/functions/v1/api/${name}`, { method: 'POST', body: JSON.stringify(body) });
  return (await res.json()) as { data?: any; error?: { code: string; details?: { reason?: string } } };
}

async function table(query: string) {
  const res = await demoFetch(`${base}/rest/v1/${query}`);
  return (await res.json()) as any[];
}

beforeEach(async () => {
  jest.useFakeTimers();
  await resetState();
});
afterEach(() => {
  jest.useRealTimers();
});

test('the demo user has a profile and Discover cards ranked by swap fit', async () => {
  expect(await table(`profiles?select=*&id=eq.${DEMO_UID}`)).toHaveLength(1);
  const { data } = await api('discoverFeed', { filters: { includeOnline: true, schoolTypes: [] } });
  expect(data.cards.length).toBeGreaterThan(3);
  const scores = data.cards.map((c: { fit: { score: number } }) => c.fit.score);
  expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  // Leo is already a match, so he isn't in the deck.
  expect(data.cards.find((c: { firstName: string }) => c.firstName === 'Leo')).toBeUndefined();
});

test('asking someone who likes you makes a match and a chat', async () => {
  const { data: feed } = await api('discoverFeed', { filters: {} });
  const sofia = feed.cards.find((c: { firstName: string }) => c.firstName === 'Sofia');
  const { data } = await api('sendRequest', { to: sofia.uid });
  expect(data.status).toBe('matched');
  const chats = await table(`matches?select=*&status=eq.active&or=(member_a.eq.${DEMO_UID},member_b.eq.${DEMO_UID})&order=last_activity_at.desc&limit=100`);
  expect(chats.map((m) => m.id)).toContain(data.matchId);
});

test('messages are stored and the other person replies', async () => {
  await api('sendMessage', { matchId: 'demo-match-leo', text: 'See you at 5?' });
  jest.advanceTimersByTime(2000);
  await Promise.resolve();
  await new Promise((r) => jest.requireActual<{ setImmediate: (fn: () => void) => void }>('timers').setImmediate(() => r(undefined)));
  const msgs = await table('messages?select=*&match_id=eq.demo-match-leo&order=created_at.desc&limit=100');
  expect(msgs.some((m) => m.text === 'See you at 5?')).toBe(true);
  expect(msgs.length).toBeGreaterThanOrEqual(5);
});

test('one free reveal a day, then the request can be accepted', async () => {
  const { data: list } = await api('listRequests');
  expect(list.locked).toHaveLength(3);
  expect(list.freeRevealAvailable).toBe(true);
  const { data: revealed } = await api('revealRequest', { id: list.locked[0].id });
  const second = await api('revealRequest', { id: list.locked[1].id });
  expect(second.error?.code).toBe('resource-exhausted');
  const { data } = await api('respondToRequest', { from: revealed.card.uid, accept: true });
  expect(data.matchId).toBeTruthy();
});

test('onboarding refuses under-18s', async () => {
  const res = await api('completeOnboarding', { firstName: 'Kid', birthdate: `${new Date().getFullYear() - 16}-01-01` });
  expect(res.error?.details?.reason).toBe('underage');
});
