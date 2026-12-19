/** How the samples arrived: their rate and their gaps, worked out from their own times. */

/** An interval more than this many times the typical one is a gap (docs/recording-format.md). */
export const GAP_FACTOR = 5;

export interface Timing {
  samples: number;
  /** From the first sample to the last. */
  seconds: number;
  /** One over the median interval: the rate the phone kept to. */
  rateHz: number;
  gaps: number;
  /** Time lost in gaps, beyond the typical interval each would have held. */
  gapSeconds: number;
}

export function median(values: ArrayLike<number>): number {
  if (values.length === 0) return NaN;
  const sorted = Float64Array.from(values).sort();
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function timing(t: ArrayLike<number>): Timing {
  const n = t.length;
  if (n < 2) return { samples: n, seconds: 0, rateHz: 0, gaps: 0, gapSeconds: 0 };
  const intervals = new Float64Array(n - 1);
  for (let i = 1; i < n; i++) intervals[i - 1] = t[i] - t[i - 1];
  const typical = median(intervals);
  let gaps = 0;
  let gapSeconds = 0;
  for (const d of intervals) {
    if (d > GAP_FACTOR * typical) {
      gaps++;
      gapSeconds += d - typical;
    }
  }
  return { samples: n, seconds: t[n - 1] - t[0], rateHz: typical > 0 ? 1 / typical : 0, gaps, gapSeconds };
}
