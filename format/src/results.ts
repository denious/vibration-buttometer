/**
 * A drive's results as the server answers them and the app keeps and draws them. How a drive is read is the
 * server's; this is only what comes back. Parts are only ever added: one taken away, or whose meaning changes,
 * is a new version of the server's address (server.ts), since old apps stay on phones for years.
 */
import type { HalfShafts } from './parts.ts';
import type { Layout, Spot } from './profile.ts';

/** Raised when a part is added that the app needs: results kept with a lower one are asked for again. */
export const RESULTS_VERSION = 5;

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

/** One braking, or one pull away from a stop. */
export interface Effort {
  /** When it began, seconds from Start. */
  t: number;
  /** The speed it began from, for a braking; the speed it reached, for a pull. */
  mph: number;
  /** The hardest it was held for a second, g. */
  g: number;
  /** What it added to the answer's vibration, mg; null where that couldn't be read. */
  x: number | null;
  /** Whether it was moderate or harder, and so counts in the answer's stars. */
  rated: boolean;
}

/** An answer: its stars, or none with why, the edges between its bands, and its chart. */
export interface AnswerReading {
  key: AnswerKey;
  /** The axle whose tires it rates, where the vehicle has two tire sizes and the drive told them apart: the same answer then stands once for each. */
  axle?: 'front' | 'rear';
  stars: Stars | null;
  /**
   * Why it wasn't checked: no braking, too few brakings or pulls hard enough, no axle ratio entered or read from the drive,
   * no stop, or nothing else to read it from; null when checked.
   */
  why: 'brake' | 'light' | 'ratio' | 'stop' | 'other' | null;
  edges: number[];
  chart: Chart | null;
  /** The brakes' brakings, and the pulls of the axle joints and the U-joints, rated or not. */
  efforts?: Effort[];
  /** Where on their chart the bands begin, g: one left of it is light, and isn't rated. */
  ratedFrom?: number;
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

/** What a tire turns a mile, and where that came from. */
export interface TireTurns {
  turnsPerMile: number;
  from: 'measured' | 'sidewall' | 'default';
  /** How far the sidewall's figure is over the measured one, %. */
  sidewallOver: number | null;
}

/** Why the front and the rear weren't told apart: too little steady driving, sizes too near each other, or tires that hardly shook. */
export type Together = 'driving' | 'sizes' | 'smooth';

/** A drive read. */
export interface DriveReading {
  layout: Layout;
  /** The vehicle's parts the answers rest on, from the recording's profile. */
  driveshaft?: boolean;
  halfShafts?: HalfShafts;
  answers: AnswerReading[];
  /** Where the device rode, from the recording's profile; null on one from before it was asked. */
  spot: Spot | null;
  /** How long the recording ran, s: the chart's time axis. */
  seconds: number;
  stages: Stages;
  tire: TireTurns;
  /** On a vehicle with two tire sizes: the sizes, and each axle's turns where they were told apart, or why they weren't. */
  tires?: { sizes: { front: string; rear: string } } & ({ front: TireTurns; rear: TireTurns; together: null } | { front: null; rear: null; together: Together });
  axle: { ratio: string; from: 'entered' | 'read' } | null;
  tooClose: [Line, Line][];
}

/** Why a drive can't be read: no GPS speed, too little driving, or no answers for its vehicle. */
export type Unreadable = 'gps' | 'short' | 'vehicle';

export type Results = DriveReading | { unreadable: Unreadable };
