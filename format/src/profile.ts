/**
 * The vehicle profile: the owner's answers to the questions, as the recording's `profile` note holds them
 * (docs/recording-format.md).
 */
import { canHave, HALF_SHAFTS, type HalfShafts, type Power, POWERS, startingParts } from './parts.ts';

/** Which wheels drive. */
export type Layout = 'rear' | 'front' | 'awd' | '4wd' | 'none';

export const LAYOUTS: readonly Layout[] = ['rear', 'front', 'awd', '4wd', 'none'];

export interface Profile {
  /** `none`: a motorcycle or a scooter. */
  layout: Layout;
  /** Null on a recording from before it was asked. */
  power?: Power | null;
  /** The parts the answers rest on (parts.ts). A recording from before they were asked has the ones its layout starts with. */
  driveshaft: boolean;
  halfShafts: HalfShafts;
  /** As on the sidewall: `LT245/75R16`, `225/65R17`, `33x12.50R15`, `110/80-14`. All the tires', or the front's where the rear has its own. */
  tire?: string | null;
  /** The rear's, where it is another size than the front's. */
  tireRear?: string | null;
  /** Tire turns a second per mph, where it is known better than the sidewall gives it, as on a converted recording. */
  tireTurnsPerMph?: number | null;
  /** The axle ratio, the rear ratio on all-wheel drive. Null when the owner doesn't know. */
  axle?: number | null;
  cylinders?: number | null;
  transmission?: 'stepped' | 'cvt' | null;
  /** The speeds where the shake is felt, mph. */
  felt?: [number, number] | null;
  /** Where the device rode, as asked before a recording. Null on a recording from before it was asked, read as the floor. */
  spot?: Spot | null;
}

export type Spot = 'rail' | 'floor' | 'frame';

export const SPOTS: readonly Spot[] = ['rail', 'floor', 'frame'];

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
  const text = (v: unknown) => (typeof v === 'string' ? v : null);
  const felt = merged.felt;
  const tire = text(merged.tire);
  const tireRear = text(merged.tireRear);
  return {
    layout: layout as Layout,
    ...partsIn(layout as Layout, merged),
    tire,
    tireRear: tire && tireRear !== tire ? tireRear : null,
    tireTurnsPerMph: num(merged.tireTurnsPerMph),
    axle: num(merged.axle),
    cylinders: num(merged.cylinders),
    transmission: merged.transmission === 'cvt' || merged.transmission === 'stepped' ? merged.transmission : null,
    felt:
      Array.isArray(felt) && felt.length === 2 && felt.every((x) => typeof x === 'number') && felt[1] > felt[0]
        ? [felt[0], felt[1]]
        : null,
    spot: SPOTS.includes(merged.spot as Spot) ? (merged.spot as Spot) : null,
  };
}

/** The power and the parts a note gives, and the ones its layout starts with for what it doesn't. A vehicle that can't be is refused. */
function partsIn(layout: Layout, note: Record<string, unknown>): Pick<Profile, 'power' | 'driveshaft' | 'halfShafts'> {
  if (note.power != null && !POWERS.includes(note.power as Power)) throw new ProfileError(`"${String(note.power)}" is not a power; give gas or electric.`);
  if (note.halfShafts != null && !HALF_SHAFTS.includes(note.halfShafts as HalfShafts)) {
    throw new ProfileError(`"${String(note.halfShafts)}" is not where half shafts are; give front, rear, both or none.`);
  }
  const power = (note.power as Power | null | undefined) ?? null;
  // every vehicle from before the power was asked was read as one with an engine
  const as = power ?? 'gas';
  const starts = startingParts(layout, as, typeof note.driveshaft === 'boolean' ? note.driveshaft : undefined);
  const has = { driveshaft: starts.driveshaft, halfShafts: (note.halfShafts as HalfShafts | null | undefined) ?? starts.halfShafts };
  if (!canHave(layout, as, has)) {
    throw new ProfileError(`No ${as} vehicle of layout ${layout} has ${has.driveshaft ? 'a' : 'no'} driveshaft with half shafts "${has.halfShafts}".`);
  }
  return { power, ...has };
}

/** The axle ratios taken as one: from the tallest to the shortest fitted to a road vehicle. */
export const AXLE_RANGE: [number, number] = [1.6, 6.5];
