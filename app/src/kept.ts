/**
 * What the app keeps between launches beside the vehicles: whether the first launch (design blocker B17)
 * and the guide's first showing (B18) are done, and each recording's results (B20), as the server answered
 * them, so a row opens its results at once from then on.
 */
import { type Results, RESULTS_VERSION } from '@buttometer/format';

import type { KeyStore } from './vehicles.ts';

export const FIRST_LAUNCH_KEY = 'buttometer.firstLaunch';
export const GUIDE_KEY = 'buttometer.guide';
export const RESULTS_KEY = 'buttometer.results';

/** Whether the first launch's screen has been shown: it never shows again (B17). */
export function firstLaunchDone(store: KeyStore): boolean {
  return store.getItem(FIRST_LAUNCH_KEY) === 'done';
}

export function markFirstLaunch(store: KeyStore): void {
  store.setItem(FIRST_LAUNCH_KEY, 'done');
}

/** Whether the guide has opened on its own once, at the first Start: after that it opens only from its link (B18). */
export function guideShown(store: KeyStore): boolean {
  return store.getItem(GUIDE_KEY) === 'shown';
}

export function markGuideShown(store: KeyStore): void {
  store.setItem(GUIDE_KEY, 'shown');
}

interface Kept {
  /** The results' shape, by the server's RESULTS_VERSION when it answered. */
  shape: number;
  results: Results;
}

/** Every recording's results this app can draw, read from storage once, for the whole list. */
export function allKept(store: KeyStore): Record<string, Results> {
  return Object.fromEntries(Object.entries(all(store)).flatMap(([file, k]) => (drawable(k) ? [[file, k.results]] : [])));
}

function drawable(k: Kept | undefined): k is Kept {
  return !!k && k.shape >= RESULTS_VERSION && !!k.results && typeof k.results === 'object';
}

function all(store: KeyStore): Record<string, Kept> {
  try {
    const v = JSON.parse(store.getItem(RESULTS_KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Kept>) : {};
  } catch {
    return {};
  }
}

/** A recording's results as kept, or null where there are none or they lack a part this app draws, so they are asked for again. */
export function keptResults(store: KeyStore, file: string): Results | null {
  const k = all(store)[file];
  return drawable(k) ? k.results : null;
}

export function keepResults(store: KeyStore, file: string, results: Results, shape: number = RESULTS_VERSION): void {
  store.setItem(RESULTS_KEY, JSON.stringify({ ...all(store), [file]: { shape, results } }));
}

/** Drops the results of recordings no longer on the device, deleted ones among them. */
export function keepResultsFor(store: KeyStore, files: readonly string[]): void {
  const a = all(store);
  const kept = Object.fromEntries(Object.entries(a).filter(([f]) => files.includes(f)));
  if (Object.keys(kept).length !== Object.keys(a).length) store.setItem(RESULTS_KEY, JSON.stringify(kept));
}
