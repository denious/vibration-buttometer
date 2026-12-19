/**
 * The vehicle profile: the owner's answers to the questions, as the recording's `profile` note holds them
 * (docs/recording-format.md).
 */

/** Which wheels drive. */
export type Layout = 'rear' | 'front' | 'awd' | '4wd' | 'none';

export const LAYOUTS: readonly Layout[] = ['rear', 'front', 'awd', '4wd', 'none'];

export interface Profile {
  /** `none`: no driveshaft and no named driveline, such as a scooter's belt. */
  layout: Layout;
  /** As on the sidewall: `LT245/75R16`, `225/65R17`, `33x12.50R15`, `110/80-14`. */
  tire?: string | null;
  /** Tire turns a second per mph, where it is known better than the sidewall gives it, as on a converted recording. */
  tireTurnsPerMph?: number | null;
  /** The axle ratio, the rear ratio on all-wheel drive. Null when the owner doesn't know. */
  axle?: number | null;
  cylinders?: number | null;
  transmission?: 'stepped' | 'cvt' | null;
  /** The speeds where the shake is felt, mph. */
  felt?: [number, number] | null;
  /** Where the device rode, as asked at Start: the seat rail or the floor. Null on a recording from before it was asked, read as the floor. */
  spot?: Spot | null;
}

export type Spot = 'rail' | 'floor';

export class ProfileError extends Error {}

/** A profile from the recording's `profile` note, with any answers given here put over it. */
export function profileOf(note: unknown, over: Partial<Profile> = {}): Profile {
  const base = (note && typeof note === 'object' ? note : {}) as Record<string, unknown>;
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(over)) if (value !== undefined) merged[key] = value;
  const layout = merged.layout;
  if (typeof layout !== 'string' || !LAYOUTS.includes(layout as Layout)) {
    throw new ProfileError(
      layout == null
        ? 'The profile names no layout (which wheels drive): rear, front, awd, 4wd or none.'
        : `"${String(layout)}" is not a layout; give rear, front, awd, 4wd or none.`,
    );
  }
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
  const felt = merged.felt;
  return {
    layout: layout as Layout,
    tire: typeof merged.tire === 'string' ? merged.tire : null,
    tireTurnsPerMph: num(merged.tireTurnsPerMph),
    axle: num(merged.axle),
    cylinders: num(merged.cylinders),
    transmission: merged.transmission === 'cvt' || merged.transmission === 'stepped' ? merged.transmission : null,
    felt:
      Array.isArray(felt) && felt.length === 2 && felt.every((x) => typeof x === 'number') && felt[1] > felt[0]
        ? [felt[0], felt[1]]
        : null,
    spot: merged.spot === 'rail' || merged.spot === 'floor' ? merged.spot : null,
  };
}

const MM_PER_IN = 25.4;

/** The tire's outside diameter in inches from its sidewall size, or null if the size isn't one this reads. */
export function tireDiameterInches(size: string): number | null {
  const s = size.toUpperCase().replace(/\s+/g, '');
  // metric: [P|LT|ST]245/75R16, 225/65ZR17, a bias 110/80-14, a load index after
  const metric = /(\d{3})\/(\d{2,3})(?:Z?R|-|D|B)(\d{2}(?:\.\d)?)/.exec(s);
  if (metric) {
    const width = Number(metric[1]);
    const aspect = Number(metric[2]) / 100;
    const rim = Number(metric[3]);
    return rim + (2 * width * aspect) / MM_PER_IN;
  }
  // flotation: 33x12.50R15
  const flot = /^(\d{2}(?:\.\d+)?)X\d{1,2}(?:\.\d+)?(?:R|-)\d{2}/.exec(s);
  if (flot) return Number(flot[1]);
  return null;
}

/** The axle ratios taken as one: from the tallest to the shortest fitted to a road vehicle. */
export const AXLE_RANGE: [number, number] = [1.6, 6.5];

/** Whether the layout has a driveshaft (or a propshaft) turning at the axle ratio times tire speed. */
export function hasDriveshaft(layout: Layout): boolean {
  return layout === 'rear' || layout === 'awd' || layout === '4wd';
}
