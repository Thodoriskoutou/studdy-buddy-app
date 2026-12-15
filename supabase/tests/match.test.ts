import { describe, expect, it } from 'vitest';

import { swapFit } from '../functions/_shared/match.ts';

const maya = { strong: ['Accounting', 'Business English'], weak: ['Mathematics', 'Statistics'], tags: ['Night owl', 'Library'], programme: 'Economics' };

describe('swapFit', () => {
  it('a perfect two-way swap scores high', () => {
    const leo = { strong: ['mathematics', 'Statistics'], weak: ['Accounting'], tags: ['Night owl', 'Library', 'Past papers'], programme: 'Economics' };
    const fit = swapFit(maya, leo);
    expect(fit.theyTeachMe).toEqual(['mathematics', 'Statistics']);
    expect(fit.iTeachThem).toEqual(['Accounting']);
    expect(fit.score).toBeGreaterThanOrEqual(90);
  });
  it('a one-way favour never beats a real swap', () => {
    const oneWay = { strong: ['Mathematics', 'Statistics'], weak: ['Chemistry'], tags: ['Night owl', 'Library'] };
    const weakSwap = { strong: ['Statistics'], weak: ['Business English', 'Law', 'Art'], tags: [] };
    expect(swapFit(maya, oneWay).score).toBeLessThanOrEqual(55);
    expect(swapFit(maya, weakSwap).score).toBeGreaterThanOrEqual(60);
  });
  it('no overlap scores low', () => {
    expect(swapFit(maya, { strong: ['Art'], weak: ['Music'], tags: [] }).score).toBe(0);
  });
});
