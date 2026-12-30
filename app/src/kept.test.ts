import { type Results, RESULTS_VERSION } from '@buttometer/format';
import { describe, expect, it } from 'vitest';

import { FIRST_LAUNCH_KEY, getReadyOn, keptFrom, keptText, markOpening, OLD_RESULTS_KEY, OLDEST_DRAWN, OldResults, opensOn, setGetReady } from './kept.ts';
import type { KeyStore } from './vehicles.ts';

function store(): KeyStore {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

const NOT: Results = { unreadable: 'short' };

describe('what the app keeps between launches', () => {
  it('opens on the six screens, then on the page to understand until it is ticked, then on the check screen for good (B49, B57)', () => {
    const s = store();
    expect(opensOn(s)).toBe('first');
    markOpening(s, 'seen');
    expect(opensOn(s)).toBe('understand');
    markOpening(s, 'understood');
    expect(opensOn(s)).toBe('check');
  });

  it('whoever had the app before sees the page to understand alone, once', () => {
    const s = store();
    s.setItem(FIRST_LAUNCH_KEY, 'done');
    expect(opensOn(s)).toBe('understand');
    markOpening(s, 'understood');
    expect(opensOn(s)).toBe('check');
  });

  it('has Get ready before each recording until it is turned off (B50)', () => {
    const s = store();
    expect(getReadyOn(s)).toBe(true);
    setGetReady(s, false);
    expect(getReadyOn(s)).toBe(false);
    setGetReady(s, true);
    expect(getReadyOn(s)).toBe(true);
  });

  it('has a result read back as it was kept, whichever app kept it, and none where there is nothing to draw', () => {
    for (const shape of [OLDEST_DRAWN, RESULTS_VERSION, RESULTS_VERSION + 1]) expect(keptFrom(keptText({ shape, results: NOT }))).toEqual({ shape, results: NOT });
    for (const text of [null, '', '{not json', 'null', '7', '{}', '{"shape":5}', keptText({ shape: OLDEST_DRAWN - 1, results: NOT })]) expect(keptFrom(text)).toBeNull();
  });
});

describe('the results an app before 0.12.0 kept in the web view’s storage', () => {
  const kept = (shape: number) => ({ shape, results: NOT });

  it('are read once, those this app draws, and let go of one by one', () => {
    const s = store();
    // The last is from an app that read on the device, which kept no shape.
    s.setItem(OLD_RESULTS_KEY, JSON.stringify({ 'a.csv': kept(5), 'b.csv': kept(4), 'c.csv': { version: '5.4', results: NOT } }));
    const old = new OldResults(s);
    expect(old.files()).toEqual(['a.csv', 'b.csv', 'c.csv']);
    expect(['a.csv', 'b.csv', 'c.csv', 'd.csv'].map((f) => [old.get(f), old.shape(f)])).toEqual([[kept(5), 5], [null, 4], [null, 0], [null, undefined]]);
    old.drop('a.csv');
    old.drop('d.csv');
    expect(new OldResults(s).files()).toEqual(['b.csv', 'c.csv']);
    old.drop('b.csv');
    old.drop('c.csv');
    expect(s.getItem(OLD_RESULTS_KEY)).toBeNull();
  });

  it('are none where the storage doesn’t read, which is left as it is', () => {
    for (const saved of ['{not json', '[1]', '"x"', 'null']) {
      const s = store();
      s.setItem(OLD_RESULTS_KEY, saved);
      expect(new OldResults(s).files()).toEqual([]);
      expect(s.getItem(OLD_RESULTS_KEY)).toBe(saved);
    }
  });
});
