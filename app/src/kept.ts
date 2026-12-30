/**
 * What the app keeps between launches beside the vehicles: how far the first open has got (design blockers B49 and
 * B57), whether Get ready comes before each recording (B50), and each recording's results (B20), as the server
 * answered them, so a row opens its results at once from then on.
 */
import { type Results, RESULTS_VERSION } from '@buttometer/format';

import type { KeyStore } from './vehicles.ts';

export const OPENING_KEY = 'buttometer.opening';
/** An app before 0.11.1 marked its own first launch here. */
export const FIRST_LAUNCH_KEY = 'buttometer.firstLaunch';
export const READY_KEY = 'buttometer.getReady';
export const RESULTS_KEY = 'buttometer.results';

/**
 * What the app opens on: the six screens until they are finished or skipped; then the page to understand, until it
 * is ticked, which whoever had the app before sees alone; then the check screen.
 */
export function opensOn(store: KeyStore): 'first' | 'understand' | 'check' {
  const got = store.getItem(OPENING_KEY);
  if (got === 'understood') return 'check';
  return got === 'seen' || store.getItem(FIRST_LAUNCH_KEY) === 'done' ? 'understand' : 'first';
}

/** The six are finished or skipped; or the box is ticked, and nothing of the first open comes again. */
export function markOpening(store: KeyStore, got: 'seen' | 'understood'): void {
  store.setItem(OPENING_KEY, got);
}

/** B50: Get ready comes before each recording until "Don't show again"; the switch in Settings is the same one. */
export function getReadyOn(store: KeyStore): boolean {
  return store.getItem(READY_KEY) !== 'off';
}

export function setGetReady(store: KeyStore, on: boolean): void {
  store.setItem(READY_KEY, on ? 'on' : 'off');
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

/** Whether a recording was read before this app, into results it can't draw. */
export function keptOlder(store: KeyStore, file: string): boolean {
  const k = all(store)[file];
  return !!k && !drawable(k);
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
