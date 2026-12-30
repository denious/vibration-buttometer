import { describe, expect, it } from 'vitest';

import { canHave, driveParts, HALF_SHAFTS, type HalfShafts, type Power, POWERS, startingParts } from './parts.ts';
import { type Layout, LAYOUTS, ProfileError, profileOf } from './profile.ts';
import { readSize, tireDiameterInches } from './tire-size.ts';

/** Every state a vehicle can be in, by its drive, its power and its driveshaft: where its half shafts may be. */
const STATES: Record<Layout, Record<Power, { with: HalfShafts[]; without: HalfShafts[] }>> = {
  rear: { gas: { with: ['none', 'rear'], without: ['rear'] }, electric: { with: ['none', 'rear'], without: ['none', 'rear'] } },
  front: { gas: { with: [], without: ['front'] }, electric: { with: [], without: ['front'] } },
  awd: { gas: { with: ['front', 'both'], without: ['front', 'both'] }, electric: { with: ['front', 'both'], without: ['front', 'both'] } },
  '4wd': { gas: { with: ['none', 'front', 'rear', 'both'], without: ['front', 'both'] }, electric: { with: ['none', 'front', 'rear', 'both'], without: ['front', 'both'] } },
  none: { gas: { with: ['none'], without: ['none'] }, electric: { with: ['none'], without: ['none'] } },
};

/** What each drive and power start with, before anything is changed. */
const STARTS: Record<Layout, Record<Power, [boolean, HalfShafts]>> = {
  rear: { gas: [true, 'none'], electric: [false, 'rear'] },
  front: { gas: [false, 'front'], electric: [false, 'front'] },
  awd: { gas: [true, 'both'], electric: [false, 'both'] },
  '4wd': { gas: [true, 'none'], electric: [false, 'both'] },
  none: { gas: [false, 'none'], electric: [false, 'none'] },
};

describe('the parts a vehicle can have', () => {
  for (const layout of LAYOUTS) {
    for (const power of POWERS) {
      it(`${layout}, ${power}: every state it can be in, and no other`, () => {
        for (const driveshaft of [true, false]) {
          for (const halfShafts of HALF_SHAFTS) {
            const can = STATES[layout][power][driveshaft ? 'with' : 'without'].includes(halfShafts);
            expect(canHave(layout, power, { driveshaft, halfShafts }), `driveshaft ${driveshaft}, half shafts ${halfShafts}`).toBe(can);
            const note = { layout, power, driveshaft, halfShafts };
            if (can) expect(profileOf(note)).toMatchObject(note);
            else expect(() => profileOf(note)).toThrow(ProfileError);
          }
        }
      });

      it(`${layout}, ${power}: starts with parts it can have`, () => {
        const [driveshaft, halfShafts] = STARTS[layout][power];
        expect(startingParts(layout, power)).toEqual({ driveshaft, halfShafts });
        expect(canHave(layout, power, { driveshaft, halfShafts })).toBe(true);
      });
    }
  }

  it('starts with parts it can have once the driveshaft is changed', () => {
    for (const layout of LAYOUTS) {
      for (const power of POWERS) {
        if (typeof driveParts(layout, power, false).driveshaft === 'string') continue;
        for (const driveshaft of [true, false]) expect(canHave(layout, power, startingParts(layout, power, driveshaft))).toBe(true);
      }
    }
  });
});

describe('a profile note', () => {
  it('from before the parts were asked has the ones its layout starts with, and no power', () => {
    const old = (layout: Layout) => profileOf({ layout, tire: null, axle: null, cylinders: null, transmission: 'stepped' });
    expect(old('rear')).toMatchObject({ power: null, driveshaft: true, halfShafts: 'none' });
    expect(old('front')).toMatchObject({ power: null, driveshaft: false, halfShafts: 'front' });
    expect(old('awd')).toMatchObject({ power: null, driveshaft: true, halfShafts: 'both' });
    expect(old('4wd')).toMatchObject({ power: null, driveshaft: true, halfShafts: 'none' });
    expect(old('none')).toMatchObject({ power: null, driveshaft: false, halfShafts: 'none' });
  });

  it('refuses a power or a place for half shafts it does not know', () => {
    expect(() => profileOf({ layout: 'rear', power: 'steam' })).toThrow(ProfileError);
    expect(() => profileOf({ layout: 'rear', halfShafts: 'left' })).toThrow(ProfileError);
  });

  it('has a size for the rear only where it is another than the front’s', () => {
    expect(profileOf({ layout: 'awd', tire: '265/50R20', tireRear: '285/45R21' })).toMatchObject({ tire: '265/50R20', tireRear: '285/45R21' });
    expect(profileOf({ layout: 'awd', tire: '265/50R20', tireRear: '265/50R20' }).tireRear).toBeNull();
    expect(profileOf({ layout: 'awd', tireRear: '265/50R20' }).tireRear).toBeNull();
  });

  it('takes the three spots, and leaves one it does not know unsaid', () => {
    for (const spot of ['rail', 'floor', 'frame']) expect(profileOf({ layout: 'rear', spot }).spot).toBe(spot);
    expect(profileOf({ layout: 'rear', spot: 'roof' }).spot).toBeNull();
  });
});

describe('a tire size', () => {
  it('is read off a sidewall, whatever stands around it', () => {
    expect(readSize('LT245/75R16 120/116S')).toEqual({ kind: 'mm', boxes: ['245', '75', '16'] });
    expect(readSize('P 225/65 ZR 17')).toEqual({ kind: 'mm', boxes: ['225', '65', '17'] });
    expect(readSize('110/80-14')).toEqual({ kind: 'mm', boxes: ['110', '80', '14'] });
    expect(readSize('33x12.50R15LT')).toEqual({ kind: 'in', boxes: ['33', '12.50', '15'] });
    expect(readSize('3.25-19')).toEqual({ kind: 'in', boxes: ['', '3.25', '19'] });
    for (const none of ['', null, undefined, 'none', '265']) expect(readSize(none)).toBeNull();
  });

  it('is read back whole at the ends of what the form takes', () => {
    expect(readSize('1/1R1')).toEqual({ kind: 'mm', boxes: ['1', '1', '1'] });
    expect(readSize('1000/100-100')).toEqual({ kind: 'mm', boxes: ['1000', '100', '100'] });
    expect(readSize('1000x100R100')).toEqual({ kind: 'in', boxes: ['1000', '100', '100'] });
    expect(readSize('90/65-6.5')).toEqual({ kind: 'mm', boxes: ['90', '65', '6.5'] });
  });

  it('gives its height, or none where the size has none on it', () => {
    expect(tireDiameterInches('265/50R20')).toBeCloseTo(30.43, 2);
    expect(tireDiameterInches('285/45R21')).toBeCloseTo(31.1, 1);
    expect(tireDiameterInches('80/90-17')).toBeCloseTo(22.67, 2);
    expect(tireDiameterInches('33x12.50R15')).toBe(33);
    expect(tireDiameterInches('3.25-19')).toBeNull();
  });
});
