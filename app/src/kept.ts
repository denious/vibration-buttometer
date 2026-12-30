/**
 * What the app keeps between launches beside the vehicles and the drives: how far the first open has got (design
 * blockers B49 and B57), whether Get ready comes before each recording (B50), and how a drive's result (B20) is
 * written, as the server answered it, for the recorder to keep in the app's own files.
 */
import type { Results } from '@buttometer/format';

import type { KeyStore } from './vehicles.ts';

export const OPENING_KEY = 'buttometer.opening';
/** An app before 0.11.1 marked its own first launch here. */
export const FIRST_LAUNCH_KEY = 'buttometer.firstLaunch';
export const READY_KEY = 'buttometer.getReady';
/** An app before 0.12.0 kept every result here, in the web view's storage. */
export const OLD_RESULTS_KEY = 'buttometer.results';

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

/**
 * The oldest shape of a result the app draws. It never goes up: a drive's recording goes once its result is kept, so
 * a result can't be asked for again, and every later app draws this shape, and each one after it, as it is
 * (old-results.test.ts). A result of a lower shape comes from an app that kept every recording, and its drive goes again.
 */
export const OLDEST_DRAWN = 5;

export interface Kept {
  /** The results' shape, by the server's RESULTS_VERSION when it answered. */
  shape: number;
  results: Results;
}

export function isDrawn(shape: number | undefined): boolean {
  return (shape ?? 0) >= OLDEST_DRAWN;
}

function drawable(k: Partial<Kept> | null | undefined): k is Kept {
  return isDrawn(k?.shape) && !!k?.results && typeof k.results === 'object';
}

/** A result as it is kept, a file each. */
export function keptText({ shape, results }: Kept): string {
  return JSON.stringify({ shape, results });
}

/** A result read back, or null where there is none, it doesn't read, or its shape is one the app doesn't draw. */
export function keptFrom(text: string | null): Kept | null {
  try {
    const k = JSON.parse(text ?? 'null') as Partial<Kept> | null;
    return drawable(k) ? k : null;
  } catch {
    return null;
  }
}

/** What an app before 0.12.0 left in the web view's storage, up to five megabytes of it, read once and let go one by one. */
export class OldResults {
  private readonly store: KeyStore;
  private readonly all: Map<string, Partial<Kept> | null>;

  constructor(store: KeyStore) {
    this.store = store;
    let had: unknown;
    try {
      had = JSON.parse(store.getItem(OLD_RESULTS_KEY) ?? '{}');
    } catch {
      had = {};
    }
    this.all = new Map(had && typeof had === 'object' && !Array.isArray(had) ? Object.entries(had) : []);
  }

  files(): string[] {
    return [...this.all.keys()];
  }

  /** One this app draws; null for any other. */
  get(file: string): Kept | null {
    const k = this.all.get(file);
    return drawable(k) ? k : null;
  }

  /** The shape of one, drawn or not; 0 from an app that didn't say; undefined where there is none. */
  shape(file: string): number | undefined {
    return this.all.has(file) ? (this.all.get(file)?.shape ?? 0) : undefined;
  }

  drop(file: string): void {
    if (!this.all.delete(file)) return;
    if (this.all.size) this.store.setItem(OLD_RESULTS_KEY, JSON.stringify(Object.fromEntries(this.all)));
    else this.store.removeItem(OLD_RESULTS_KEY);
  }
}
