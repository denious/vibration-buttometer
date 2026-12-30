/**
 * The parts a vehicle can have, by its drive and its power: the one table the form, a recording's `profile` note
 * and whatever reads it go by, so that none of them holds a combination the others don't know.
 */
import type { Layout } from './profile.ts';

/** A hybrid is `gas`: it has an engine. */
export type Power = 'gas' | 'electric';

export const POWERS: readonly Power[] = ['gas', 'electric'];

/** Which driven axles turn their wheels through half shafts, the shafts with a plunging joint; a solid axle has none. */
export type HalfShafts = 'front' | 'rear' | 'both' | 'none';

export const HALF_SHAFTS: readonly HalfShafts[] = ['front', 'rear', 'both', 'none'];

/** `never` and `always` are fixed by the drive; `start` is a part the owner can change, and whether it starts there. */
export type PartState = 'never' | 'always' | { start: boolean };

export interface DriveParts {
  /** A shaft that turns at the axle ratio times the tires' speed. One that turns at engine speed, as with the gearbox at the rear axle, is none. */
  driveshaft: PartState;
  halfFront: PartState;
  halfRear: PartState;
}

export interface VehicleParts {
  driveshaft: boolean;
  halfShafts: HalfShafts;
}

const open = (start: boolean): PartState => ({ start });

/** The parts of a drive and a power, with the driveshaft there or not. */
export function driveParts(layout: Layout, power: Power, driveshaft: boolean): DriveParts {
  const electric = power === 'electric';
  switch (layout) {
    case 'rear':
      return { driveshaft: open(!electric), halfFront: 'never', halfRear: electric ? open(!driveshaft) : driveshaft ? open(false) : 'always' };
    case 'front':
      return { driveshaft: 'never', halfFront: 'always', halfRear: 'never' };
    case 'awd':
      return { driveshaft: open(!electric), halfFront: 'always', halfRear: open(true) };
    case '4wd':
      return { driveshaft: open(!electric), halfFront: driveshaft ? open(false) : 'always', halfRear: open(!driveshaft) };
    case 'none': // a motorcycle or a scooter
      return { driveshaft: open(false), halfFront: 'never', halfRear: 'never' };
  }
}

/** Whether a part is there to begin with. */
export function partStarts(part: PartState): boolean {
  return part === 'always' || (part !== 'never' && part.start);
}

export function halfShaftsOf(front: boolean, rear: boolean): HalfShafts {
  return front && rear ? 'both' : front ? 'front' : rear ? 'rear' : 'none';
}

/** The parts a drive and a power start with; `driveshaft`, where that much is known. */
export function startingParts(layout: Layout, power: Power, driveshaft?: boolean): VehicleParts {
  const shaft = driveshaft ?? partStarts(driveParts(layout, power, false).driveshaft);
  const parts = driveParts(layout, power, shaft);
  return { driveshaft: shaft, halfShafts: halfShaftsOf(partStarts(parts.halfFront), partStarts(parts.halfRear)) };
}

/** Whether a vehicle of this drive and power can have exactly these parts. */
export function canHave(layout: Layout, power: Power, has: VehicleParts): boolean {
  const parts = driveParts(layout, power, has.driveshaft);
  const fits = (part: PartState, there: boolean) => (part === 'always' ? there : part === 'never' ? !there : true);
  return (
    fits(parts.driveshaft, has.driveshaft) &&
    fits(parts.halfFront, has.halfShafts === 'front' || has.halfShafts === 'both') &&
    fits(parts.halfRear, has.halfShafts === 'rear' || has.halfShafts === 'both')
  );
}
