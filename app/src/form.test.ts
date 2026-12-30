import { canHave, type Layout, LAYOUTS, type Power, POWERS as EVERY_POWER, profileOf, type SizeBoxes, tireDiameterInches } from '@buttometer/format';
import { describe as group, expect, it } from 'vitest';

import {
  type Answers,
  answersOf,
  asksAxle,
  asksCylinders,
  axleLabel,
  blankAnswers,
  broughtForward,
  describe,
  halfShaftsOf,
  heightText,
  missingIn,
  type PartKey,
  PARTS,
  partsOf,
  profileFor,
  rearBoxes,
  refusalHolds,
  sizeProblem,
  type TireAnswer,
  toFix,
  type Vehicle,
  vehicleFrom,
  vehicleLacks,
  withBox,
  withDrive,
  withPart,
  withPower,
  withTwoSizes,
} from './form.ts';

const picked = (layout: Layout, power: Power, a: Answers = blankAnswers()) => withPower(withDrive(a, layout), power);
const sized = (a: Answers, front: SizeBoxes, rear?: SizeBoxes): Answers => {
  let tire = front.reduce((t, x, i) => withBox(t, 'front', i, x), { ...a.tire, two: false });
  if (rear) tire = rear.reduce((t, x, i) => withBox(t, 'rear', i, x), withTwoSizes(tire, true));
  return { ...a, tire };
};
/** A form with nothing left to fix. */
const PICKUP: Answers = { ...sized(picked('rear', 'gas'), ['245', '75', '16']), name: '2004 Chevy Silverado', axle: '4.10', cylinders: '8' };
const marks = (a: Answers) => PARTS.map(({ key }) => `${partsOf(a)[key].on ? 'on' : 'off'}${partsOf(a)[key].open ? ', open' : ''}`);

group('the parts, by the drive and the power (B53)', () => {
  it('none is open, or ticked, until both are picked', () => {
    for (const a of [blankAnswers(), withDrive(blankAnswers(), 'front'), withPower(blankAnswers(), 'gas')]) expect(marks(a)).toEqual(['off', 'off', 'off']);
  });

  it('each drive and power ticks its own, and opens only what it can have', () => {
    expect(marks(picked('rear', 'gas'))).toEqual(['on, open', 'off', 'off, open']);
    expect(marks(picked('rear', 'electric'))).toEqual(['off, open', 'off', 'on, open']);
    expect(marks(picked('front', 'gas'))).toEqual(['off', 'on', 'off']);
    expect(marks(picked('awd', 'gas'))).toEqual(['on, open', 'on', 'on, open']);
    expect(marks(picked('awd', 'electric'))).toEqual(['off, open', 'on', 'on, open']);
    expect(marks(picked('4wd', 'gas'))).toEqual(['on, open', 'off, open', 'off, open']);
    expect(marks(picked('4wd', 'electric'))).toEqual(['off, open', 'on', 'on, open']);
    expect(marks(picked('none', 'gas'))).toEqual(['off, open', 'off', 'off']);
  });

  it('taking the driveshaft off fixes what has to be there, and putting it back undoes that', () => {
    const rear = withPart(picked('rear', 'gas'), 'driveshaft', false);
    expect(marks(rear)).toEqual(['off, open', 'off', 'on']);
    expect(marks(withPart(rear, 'driveshaft', true))).toEqual(['on, open', 'off', 'off, open']);
    // what was chosen before comes back with it
    const own = withPart(picked('4wd', 'gas'), 'halfFront', true);
    const without = withPart(own, 'driveshaft', false);
    expect(marks(without)).toEqual(['off, open', 'on', 'on, open']);
    expect(marks(withPart(without, 'driveshaft', true))).toEqual(['on, open', 'on, open', 'off, open']);
  });

  it('a part that is fixed stays as it is', () => {
    const civic = picked('front', 'gas');
    for (const { key } of PARTS) expect(withPart(civic, key, !partsOf(civic)[key].on)).toBe(civic);
  });

  it('every way through the choices ends on a vehicle that can be', () => {
    for (const layout of LAYOUTS) {
      for (const power of EVERY_POWER) {
        const seen = new Set<string>();
        const todo = [picked(layout, power)];
        for (let a = todo.pop(); a; a = todo.pop()) {
          const has = { driveshaft: partsOf(a).driveshaft.on, halfShafts: halfShaftsOf(a) };
          expect(canHave(layout, power, has), `${layout}, ${power}, ${JSON.stringify(has)}`).toBe(true);
          if (seen.has(JSON.stringify(a))) continue;
          seen.add(JSON.stringify(a));
          for (const { key } of PARTS) todo.push(withPart(a, key as PartKey, !partsOf(a)[key].on));
        }
      }
    }
  });
});

group('what is asked, and what is missing', () => {
  it('the axle ratio with a driveshaft, and the cylinders with an engine behind it too', () => {
    const asks = (a: Answers) => [asksAxle(a), asksCylinders(a)];
    expect(asks(blankAnswers())).toEqual([false, false]);
    expect(asks(picked('rear', 'gas'))).toEqual([true, true]);
    expect(asks(picked('front', 'gas'))).toEqual([false, false]);
    expect(asks(withPart(picked('awd', 'electric'), 'driveshaft', true))).toEqual([true, false]);
    expect([axleLabel(picked('awd', 'gas')), axleLabel(picked('rear', 'gas'))]).toEqual(['Rear axle ratio', 'Axle ratio']);
  });

  it('a number no longer asked goes', () => {
    expect(withDrive(PICKUP, 'front')).toMatchObject({ axle: '', cylinders: '' });
    expect(withPart(withPower(PICKUP, 'electric'), 'driveshaft', true)).toMatchObject({ axle: '', cylinders: '' });
    expect(withDrive(PICKUP, 'awd')).toMatchObject({ axle: '4.10', cylinders: '8' });
  });

  it('Save waits for all but the axle ratio, from the top down, and goes to the first', () => {
    expect(missingIn(blankAnswers())).toEqual(['name', 'layout', 'power', 'tire']);
    expect(missingIn(picked('rear', 'gas'))).toEqual(['name', 'cylinders', 'tire']);
    expect(missingIn({ ...PICKUP, axle: '' })).toEqual([]);
    expect(toFix(PICKUP, [], 'a')).toBeNull();
    expect(toFix(blankAnswers(), [], 'a')).toMatchObject({ error: null, at: { field: 'name', box: null } });
    // one refused stands above one missing on the form, so it comes first
    expect(toFix({ ...PICKUP, axle: '41', cylinders: '' }, [], 'a')).toMatchObject({ missing: ['cylinders'], error: { field: 'axle' }, at: { field: 'axle', box: null } });
    expect(toFix({ ...PICKUP, tire: withTwoSizes(blankAnswers().tire, true) }, [], 'a')).toMatchObject({ missing: ['tire', 'tireRear'], at: { field: 'tire', box: 0 } });
  });

  it('refuses in a sentence that says how to put it right', () => {
    const silverado = vehicleFrom(PICKUP, 's');
    const why = (a: Partial<Answers>, id = 'new') => toFix({ ...PICKUP, name: 'Shop truck', ...a }, [silverado], id)?.error?.message;
    expect(why({ name: '2004 chevy silverado' })).toBe('A vehicle named 2004 chevy silverado already exists. Enter a different name.');
    expect(why({ name: '2004 chevy silverado' }, 's')).toBeUndefined();
    for (const axle of ['41', '1.5', 'x', '4e0', '-3']) expect(why({ axle })).toBe('Enter an axle ratio from 1.6 to 6.5, such as 3.73.');
    for (const cylinders of ['8.5', '0', '17', 'V8']) expect(why({ cylinders })).toBe('Enter a whole number of cylinders, from 1 to 16.');
  });

  it('a refusal goes once its box is closed', () => {
    const axle = { field: 'axle' as const, message: '' };
    expect(refusalHolds(axle, PICKUP)).toBe(true);
    expect(refusalHolds(axle, withDrive(PICKUP, 'front'))).toBe(false);
    expect(refusalHolds({ field: 'tireRear', message: '' }, PICKUP)).toBe(false);
  });
});

group('the tire size (B52)', () => {
  it('its three numbers, each within its own range, the first wrong one named', () => {
    const problem = (kind: 'mm' | 'in', ...boxes: SizeBoxes) => sizeProblem(kind, boxes);
    expect(problem('mm', '', '', '')).toBeNull();
    expect(problem('mm', '265', '50', '20')).toBeNull();
    expect(problem('in', '33', '12.50', '15')).toBeNull();
    expect(problem('mm', '1001', '50', '20')).toEqual({ box: 0, message: 'Enter the width in millimeters, from 1 to 1000, such as 265.' });
    expect(problem('mm', '265', '0', '20')).toMatchObject({ box: 1 });
    expect(problem('mm', '265', '50', '101')).toMatchObject({ box: 2 });
    expect(problem('in', '', '3.25', '19')).toEqual({ box: 0, message: 'Enter the tire height. Measure it if it isn’t on the sidewall.' });
    for (const x of ['1e2', '0x10', '12.', 'R20', '-5']) expect(problem('mm', x, '50', '20'), x).toMatchObject({ box: 0 });
  });

  it('says how tall the tire is once all three are in', () => {
    expect(heightText('mm', ['265', '50', '20'])).toBe('30.4 in tall');
    expect(heightText('in', ['33', '12.50', '15'])).toBe('33.0 in tall');
    expect(heightText('mm', ['265', '', '20'])).toBe('');
  });

  it('the rear follows the front until it has its own, and each kind keeps its numbers', () => {
    const front = sized(blankAnswers(), ['265', '50', '20']).tire;
    expect(rearBoxes(front)).toEqual(['265', '50', '20']);
    const two = withBox(withTwoSizes(front, true), 'rear', 0, '285');
    expect(rearBoxes(two)).toEqual(['285', '50', '20']);
    expect(rearBoxes({ ...two, kind: 'in' })).toEqual(['', '', '']);
    expect(rearBoxes(withTwoSizes(two, false))).toEqual(['265', '50', '20']);
  });

  it('a motorcycle or scooter starts with its own size at the rear, and another drive without', () => {
    const bike = withDrive(blankAnswers(), 'none');
    expect(bike.tire.two).toBe(true);
    expect(withDrive(bike, 'rear').tire.two).toBe(false);
    // unless the rear has numbers of its own
    expect(withDrive(sized(bike, ['120', '70', '17'], ['180', '55', '17']), 'rear').tire.two).toBe(true);
  });

  it('is saved as the sidewall prints it, and a rear that is no different isn’t a second size', () => {
    const v = (a: Answers) => vehicleFrom(a, 'a');
    expect(v(PICKUP)).toMatchObject({ tire: '245/75R16', tireRear: null });
    expect(v(sized(PICKUP, ['265', '50', '20'], ['285', '45', '21']))).toMatchObject({ tire: '265/50R20', tireRear: '285/45R21' });
    expect(v(sized(PICKUP, ['265', '50', '20'], ['265', '50 ', '20'])).tireRear).toBeNull();
    expect(v({ ...sized(picked('none', 'gas'), ['110', '80', '14'], ['130', '70', '13']), name: 'Scooter' })).toMatchObject({ tire: '110/80-14', tireRear: '130/70-13' });
    const inches = { ...PICKUP, tire: ['33', '12.50', '15'].reduce<TireAnswer>((t, x, i) => withBox(t, 'front', i, x), { ...PICKUP.tire, kind: 'in' }) };
    expect(v(inches).tire).toBe('33x12.50R15');
  });

  it('whatever the form takes, the reading side gets a height from', () => {
    for (const [kind, boxes] of [['mm', ['1', '1', '1']], ['mm', ['1000', '100', '100']], ['in', ['1000', '100', '100']], ['mm', ['90.5', '65', '6.5']]] as const) {
      const tire = [...boxes].reduce<TireAnswer>((t, x, i) => withBox(t, 'front', i, x), { ...PICKUP.tire, kind });
      const v = vehicleFrom({ ...PICKUP, tire }, 'a');
      expect(tireDiameterInches(v.tire!)).toBeGreaterThan(0);
      expect(answersOf(v).tire[kind].front).toEqual(boxes);
    }
  });
});

group('a vehicle saved', () => {
  it('opens on the answers it was saved with', () => {
    for (const a of [PICKUP, sized({ ...picked('awd', 'electric'), name: 'Gravity' }, ['265', '50', '20'], ['285', '45', '21']), { ...sized(picked('front', 'gas'), ['215', '55', '16']), name: 'Civic' }]) {
      const v = vehicleFrom(a, 'a');
      expect(vehicleFrom(answersOf(v), 'a', v)).toEqual(v);
      expect(vehicleLacks(v)).toBe(false);
    }
  });

  it('keeps what is no longer asked through a later save, and tells nobody', () => {
    const was: Vehicle = { ...vehicleFrom({ ...sized(picked('front', 'gas'), ['215', '55', '16']), name: 'Civic' }, 'c'), cylinders: 4, transmission: 'cvt', lastSpot: 'rail' };
    expect(vehicleFrom(answersOf(was), 'c', was)).toMatchObject({ cylinders: 4, transmission: 'cvt', lastSpot: 'rail' });
    expect(profileFor(was)).toMatchObject({ cylinders: null });
    expect(Object.keys(profileFor(was))).not.toContain('transmission');
    expect(describe(was)).toBe('FWD, 215/55R16');
  });

  it('its profile note reads as the answers given, and never names it', () => {
    const v = { ...vehicleFrom({ ...sized(withPart(picked('rear', 'gas'), 'halfRear', true), ['225', '50', '17'], ['255', '45', '17']), name: '2015 BMW 328i', cylinders: '4' }, 'b'), lastSpot: 'rail' as const };
    const note = profileFor(v);
    expect(Object.keys(note).sort()).toEqual(['axle', 'cylinders', 'driveshaft', 'halfShafts', 'layout', 'power', 'spot', 'tire', 'tireRear']);
    expect(JSON.stringify(note)).not.toContain('BMW');
    expect(profileOf(JSON.parse(JSON.stringify(note)))).toMatchObject({ layout: 'rear', power: 'gas', driveshaft: true, halfShafts: 'rear', tire: '225/50R17', tireRear: '255/45R17', axle: null, cylinders: 4, spot: 'rail' });
  });

  it('is said in one line', () => {
    expect(describe(vehicleFrom(PICKUP, 's'))).toBe('RWD, 245/75R16, axle 4.1, 8 cylinders');
    expect(describe(vehicleFrom({ ...PICKUP, axle: '' }, 's'))).toBe('RWD, 245/75R16, axle unknown, 8 cylinders');
    expect(describe(vehicleFrom(sized({ ...picked('awd', 'electric'), name: 'G' }, ['265', '50', '20'], ['285', '45', '21']), 'g'))).toBe('AWD, electric, 265/50R20 front, 285/45R21 rear');
  });
});

group('a vehicle from before the power and the parts were asked', () => {
  const before = (over: object) => broughtForward({ id: 'v', name: 'V', layout: 'awd' as Layout, tire: '225/65R17', axle: 2.466, cylinders: 4, transmission: 'cvt' as const, usedAt: 5, lastSpot: 'floor' as const, ...over });

  it('keeps its drive and what was said of it, with the parts it starts with', () => {
    expect(before({})).toEqual({
      id: 'v', name: 'V', layout: 'awd', power: 'gas', driveshaft: true, halfShafts: 'both', tire: '225/65R17', tireRear: null, axle: 2.466, cylinders: 4, transmission: 'cvt', usedAt: 5, lastSpot: 'floor',
    });
    expect(before({ tire: 'LT245/75R16 120/116S' }).tire).toBe('245/75R16');
    expect(vehicleLacks(before({}))).toBe(false);
  });

  it('with no cylinders says nothing of its power, which its form then asks', () => {
    const v = before({ cylinders: null });
    expect(v.power).toBeNull();
    expect(toFix(answersOf(v), [], 'v')).toMatchObject({ missing: ['power'], at: { field: 'power' } });
  });

  it('a belt or chain drive is a motorcycle or a scooter, its one size holding for both ends', () => {
    const v = before({ layout: 'none', tire: '150/60R17', axle: null, cylinders: null });
    expect(v).toMatchObject({ power: 'gas', driveshaft: false, halfShafts: 'none', tire: '150/60-17' });
    expect([vehicleLacks(v), answersOf(v).tire.two]).toEqual([false, false]);
  });

  it('with no tire size, or an old one with no height on it, has its form first', () => {
    expect(vehicleLacks(before({ tire: null }))).toBe(true);
    const old = before({ layout: 'none', tire: '3.25-19' });
    expect(answersOf(old).tire).toMatchObject({ kind: 'in', in: { front: ['', '3.25', '19'] } });
    expect(toFix(answersOf(old), [], 'v')).toMatchObject({ missing: [], error: { field: 'tire', box: 0 } });
  });

  it('one already saved with them is left as it is', () => {
    const v = vehicleFrom(PICKUP, 's');
    expect(broughtForward(v)).toBe(v);
  });
});
