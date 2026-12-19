import type { Recording } from './recording.ts';
import { median, timing, type Timing } from './timing.ts';

/** What a recording holds at a glance: its samples, its rate and its GPS. */
export interface Summary extends Timing {
  format: number;
  gpsFixes: number;
  /** Fastest GPS speed, and the median speed accuracy, in m/s; NaN without fixes. */
  topSpeed: number;
  medianSpeedAcc: number;
  /** Whether the recorder wrote its closing note at Stop. */
  stopped: boolean;
}

export function summarize(rec: Recording): Summary {
  const speeds = rec.gps.speed;
  const accs = Array.from(rec.gps.speedAcc).filter((a) => !Number.isNaN(a));
  return {
    format: rec.format,
    ...timing(rec.t),
    gpsFixes: speeds.length,
    topSpeed: speeds.length ? Math.max(...speeds) : NaN,
    medianSpeedAcc: accs.length ? median(accs) : NaN,
    stopped: typeof rec.notes.end === 'object' && rec.notes.end !== null,
  };
}
