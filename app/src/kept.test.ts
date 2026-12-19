import { type Results, RESULTS_VERSION } from '@buttometer/format';
import { describe, expect, it } from 'vitest';

import {
  firstLaunchDone,
  guideShown,
  keepResults,
  keepResultsFor,
  keptResults,
  markFirstLaunch,
  markGuideShown,
  RESULTS_KEY,
} from './kept.ts';

function store() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

const NOT: Results = { unreadable: 'short' };

describe('what the app keeps between launches', () => {
  it('shows the first launch once', () => {
    const s = store();
    expect(firstLaunchDone(s)).toBe(false);
    markFirstLaunch(s);
    expect(firstLaunchDone(s)).toBe(true);
  });

  it('opens the guide on its own once', () => {
    const s = store();
    expect(guideShown(s)).toBe(false);
    markGuideShown(s);
    expect(guideShown(s)).toBe(true);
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
