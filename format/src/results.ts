/**
 * A drive's results as the server answers them and the app keeps and draws them. How a drive is read is the
 * server's; this is only what comes back. Parts are only ever added: one taken away, or whose meaning changes,
 * is a new version of the server's address (server.ts), since old apps stay on phones for years.
 */
import type { Layout, Spot } from './profile.ts';

/** Raised when a part is added that the app needs: results kept with a lower one are asked for again. */
export const RESULTS_VERSION = 4;

/** One, the worst, to five. */
export type Stars = 1 | 2 | 3 | 4 | 5;

export type AnswerKey = 'wheel-balance' | 'tire-round' | 'brakes' | 'shaft-balance' | 'u-joints' | 'axle-joints' | 'idle' | 'misfire';

/** An answer's chart: its line through the drive, a point at most every few seconds. */
export interface Chart {
  /** Seconds from Start. */
  t: number[];
  mph: number[];
  /** Its strength, mg; null where it isn't read or the device lost it. */
  x: (number | null)[];
  /** Where the device lost the line: the note under the chart. */
  lost: boolean;
}

/** An answer: its stars, or none with why, the edges between its bands, and its chart. */
export interface AnswerReading {
  key: AnswerKey;
  stars: Stars | null;
  /** Why it wasn't checked: no braking, no stop, or nothing else to read it from; null when checked. */
  why: 'brake' | 'stop' | 'other' | null;
  edges: number[];
  chart: Chart | null;
}

/** The stages found in the drive, each from and to in seconds, then its speeds in mph or its top rpm. */
export type Stages = {
  idle: [number, number][];
  hold: [number, number, number][];
  pull: [number, number, number][];
  coast: [number, number, number, number][];
  brake: [number, number, number, number][];
  runUp: [number, number, number][];
};

/** A source and its order, as "How it was read" names the lines too close to tell apart. */
export interface Line {
  source: 'tire' | 'driveshaft' | 'engine';
  order?: number;
  firing?: boolean;
}

/** A drive read. */
export interface DriveReading {
  layout: Layout;
  answers: AnswerReading[];
  /** Where the device rode, from the recording's profile; null on one from before it was asked. */
  spot: Spot | null;
  /** How long the recording ran, s: the chart's time axis. */
  seconds: number;
  stages: Stages;
  tire: { turnsPerMile: number; from: 'measured' | 'sidewall' | 'default'; sidewallOver: number | null };
  axle: { ratio: string; from: 'entered' | 'read' } | null;
  tooClose: [Line, Line][];
}

/** Why a drive can't be read: no GPS speed, too little driving, or no answers for its vehicle. */
export type Unreadable = 'gps' | 'short' | 'vehicle';

export type Results = DriveReading | { unreadable: Unreadable };
