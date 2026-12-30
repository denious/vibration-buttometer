import { type Results, RESULTS_VERSION } from '@buttometer/format';
import { describe, expect, it } from 'vitest';

import { FIRST_LAUNCH_KEY, getReadyOn, keepResults, keepResultsFor, keptResults, markOpening, opensOn, RESULTS_KEY, setGetReady } from './kept.ts';

function store() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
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

  it('keeps a recording’s results, and asks again where they lack a part this app draws', () => {
    const s = store();
    expect(keptResults(s, 'a.csv')).toBeNull();
    keepResults(s, 'a.csv', NOT);
    expect(keptResults(s, 'a.csv')).toEqual(NOT);
    keepResults(s, 'a.csv', NOT, RESULTS_VERSION - 1);
    expect(keptResults(s, 'a.csv')).toBeNull();
    // a newer server's results hold all this app draws, and more
    keepResults(s, 'a.csv', NOT, RESULTS_VERSION + 1);
    expect(keptResults(s, 'a.csv')).toEqual(NOT);
  });

  it('asks again about results an app that read on the device kept', () => {
    const s = store();
    s.setItem(RESULTS_KEY, JSON.stringify({ 'a.csv': { version: '5.4', results: NOT } }));
    expect(keptResults(s, 'a.csv')).toBeNull();
  });

  it('drops the results of recordings gone from the device', () => {
    const s = store();
    keepResults(s, 'a.csv', NOT);
    keepResults(s, 'b.csv', NOT);
    keepResultsFor(s, ['b.csv']);
    expect(keptResults(s, 'a.csv')).toBeNull();
    expect(keptResults(s, 'b.csv')).toEqual(NOT);
  });

  it('takes damaged storage for none', () => {
    const s = store();
    s.setItem(RESULTS_KEY, '{not json');
    expect(keptResults(s, 'a.csv')).toBeNull();
  });
});
