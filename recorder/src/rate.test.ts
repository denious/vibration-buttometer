import { describe, expect, it } from 'vitest';

import { rateHz } from './rate';

describe('rateHz', () => {
  it('reads 400 samples a second from even timestamps', () => {
    const times = Array.from({ length: 401 }, (_, i) => i / 400);
    expect(rateHz(times)).toBeCloseTo(400, 9);
  });

  it('reads 0 for fewer than two samples or no span', () => {
    expect(rateHz([])).toBe(0);
    expect(rateHz([1])).toBe(0);
    expect(rateHz([2, 2])).toBe(0);
  });
});
