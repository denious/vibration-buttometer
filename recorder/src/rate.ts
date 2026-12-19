/** Samples per second from timestamps in seconds: intervals over the span; 0 for fewer than two. */
export function rateHz(times: readonly number[]): number {
  if (times.length < 2) return 0;
  const span = times[times.length - 1] - times[0];
  return span > 0 ? (times.length - 1) / span : 0;
}
