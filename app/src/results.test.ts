import { readFileSync } from 'node:fs';

import { type AnswerReading, type DriveAnswer, type DriveReading, type Effort } from '@buttometer/format';
import { describe, expect, it } from 'vitest';

import {
  allAtFive,
  ANSWER_KEYS,
  answerCauses,
  answerId,
  answerName,
  bySpeed,
  type Car,
  carOf,
  chartBands,
  chartModel,
  chartViews,
  chartY,
  FOR_ALL,
  forAllFour,
  gAxis,
  gTicks,
  lineName,
  notCheckedText,
  orderAnswers,
  ordinal,
  ratioNote,
  ratioWay,
  spotFrom,
  spotText,
  stagesFound,
  starMarks,
  starsLabel,
  tireFrom,
  tiresRead,
  timeTicks,
  tooCloseText,
} from './results.ts';
import { unreadableText } from './way.ts';

const example = (name: string) => JSON.parse(readFileSync(new URL(`../../fixtures/answers/${name}.json`, import.meta.url), 'utf8')) as Extract<DriveAnswer, { state: 'read' }>;
const read = (name: string) => example(name).results as DriveReading;
const named = (name: string) => {
  const r = read(name);
  return orderAnswers(r.answers).map((a) => `${answerName(a, carOf(r))}: ${a.stars ?? '-'}`);
};

describe('the shop’s words for the lines', () => {
  it('names each line by its order', () => {
    expect(lineName({ source: 'tire', order: 1 })).toBe('Tire, 1st order');
    expect(lineName({ source: 'driveshaft', order: 2 })).toBe('Driveshaft, 2nd order');
    expect([11, 12, 13, 21, 22].map(ordinal)).toEqual(['11th', '12th', '13th', '21st', '22nd']);
  });

  it('lists the pairs too close to separate, but for one with a line of the engine’s, which isn’t shown (B56)', () => {
    const tire = { source: 'tire', order: 4 } as const;
    expect(tooCloseText([[tire, { source: 'driveshaft', order: 1 }]])).toBe('Tire, 4th order and Driveshaft, 1st order');
    expect(tooCloseText([[tire, { source: 'engine', firing: true }]])).toBe('None.');
  });
});

describe('the round’s words for the answers (B34, B53, B54)', () => {
  const car = (layout: Car['layout'], halfShafts: Car['halfShafts'] = 'none'): Car => ({ layout, halfShafts });

  it('names the propshaft on all-wheel drive, the axle whose joints or tires an answer is of, and stars as a number of five', () => {
    expect(answerName({ key: 'shaft-balance' }, car('rear'))).toBe('Driveshaft balance');
    expect(answerName({ key: 'shaft-balance' }, car('awd'))).toBe('Propshaft balance');
    expect((['front', 'rear', 'both'] as const).map((at) => answerName({ key: 'axle-joints' }, car('awd', at)))).toEqual(['Front axle joints', 'Rear axle joints', 'Axle joints']);
    expect(answerName({ key: 'wheel-balance', axle: 'rear' }, car('awd', 'both'))).toBe('Rear wheel and tire balance');
    expect(answerCauses({ key: 'axle-joints' }, car('awd', 'both'))).toContain('front or rear');
    expect(starMarks(3)).toEqual([true, true, true, false, false]);
    expect([starsLabel(4), starsLabel(null)]).toEqual(['4 of 5 stars', 'Not checked']);
  });

  it('knows a drive from before the parts were said by its layout', () => {
    const { driveshaft: _, halfShafts: __, ...old } = read('sound');
    expect(carOf(old)).toEqual({ layout: 'awd', halfShafts: 'both' });
  });

  it('worst first, the same order between equals with the front before the rear, the not-checked last, and nothing of the engine', () => {
    const a = orderAnswers([
      { key: 'idle' as const, stars: 1 as const },
      { key: 'brakes' as const, stars: null },
      { key: 'wheel-balance' as const, axle: 'rear' as const, stars: 4 as const },
      { key: 'tire-round' as const, axle: 'front' as const, stars: 4 as const },
      { key: 'wheel-balance' as const, axle: 'front' as const, stars: 4 as const },
      { key: 'shaft-balance' as const, stars: 1 as const },
    ]);
    expect(a.map(answerId)).toEqual(['shaft-balance', 'wheel-balance-front', 'wheel-balance-rear', 'tire-round-front', 'brakes']);
    expect(ANSWER_KEYS).not.toContain('idle');
    expect(allAtFive([{ stars: 5 }, { stars: 5 }])).toBe(true);
    expect(allAtFive([{ stars: 5 }, { stars: null }])).toBe(false);
  });

  it('says why an answer wasn’t checked', () => {
    const text = (why: AnswerReading['why'], key: AnswerReading['key'] = 'brakes') => notCheckedText({ key, why });
    expect(text('brake')).toBe('This drive had no braking, which is needed to rate the brakes.');
    expect(text('light')).toBe('This drive had too little moderate braking to rate the brakes. Record again and brake moderately three times or more, where it is safe.');
    expect(text('light', 'axle-joints')).toBe(
      'This drive had too little moderate acceleration to rate the axle joints. Record again and accelerate moderately from a stop twice or more, where it is safe.',
    );
    expect(text('other')).toBe('This drive had too little data to rate this part.');
    // a newer server's own reason reads as that too
    expect(text('rain' as AnswerReading['why'])).toBe('This drive had too little data to rate this part.');
    expect(text('ratio', 'u-joints')).toBeNull();
  });

  it('the spot as How it was read says it, a recording from before read as the floor (B32)', () => {
    expect([spotText('rail'), spotText('frame'), spotText(null)]).toEqual(['On a seat rail', 'On the frame', 'On the floor']);
    expect(spotFrom(null)).toBe('The recording doesn’t say where the device was. It was read as on the floor.');
    expect(spotFrom('floor')).toBeNull();
  });
});

describe('the axle ratio’s note (B58)', () => {
  const on = (axle: DriveReading['axle'], layout: DriveReading['layout'] = 'rear') => ({ ...read('pickup'), axle, layout });

  it('says what the drive made of a ratio left empty, under both of the driveshaft’s answers alone', () => {
    const calculated = on({ ratio: '3.08', from: 'read' });
    for (const key of ['shaft-balance', 'u-joints'] as const) expect(ratioNote({ key }, calculated)).toBe('Calculated axle ratio: 3.08. If incorrect, enter the correct ratio and record again.');
    expect(ratioNote({ key: 'wheel-balance' }, calculated)).toBeNull();
    expect(ratioNote({ key: 'u-joints' }, on({ ratio: '3.73', from: 'entered' }))).toBeNull();
  });

  it('or that it couldn’t; on all-wheel drive it is the rear’s', () => {
    expect(ratioNote({ key: 'u-joints' }, on(null, 'awd'))).toBe('The rear axle ratio wasn’t entered and couldn’t be calculated from this drive. Enter it and record again.');
    expect([ratioWay(on(null)), ratioWay(on(null, 'awd'))]).toEqual(['Enter the axle ratio', 'Enter the rear axle ratio']);
  });
});

describe('an answer’s chart (B35)', () => {
  it('plain below the first edge, closing up above it; the bands five stars at the bottom', () => {
    const bands = chartBands([8, 16, 32, 64], 96, 8);
    expect(bands.map((b) => b.stars)).toEqual([5, 4, 3, 2, 1]);
    expect(bands[0].lo).toBe(0);
    expect(bands[4].hi).toBeCloseTo(1);
    // the same step in mg takes less height higher up
    expect(chartY(16, 96, 8) - chartY(8, 96, 8)).toBeGreaterThan(chartY(64, 96, 8) - chartY(56, 96, 8));
  });

  it('against speed, the stops as one point at zero and a gap where a band has no reading', () => {
    expect(bySpeed([0, 0, 12, 22], [2, 4, 5, 7])).toEqual([
      { mph: 0, x: 3 },
      { mph: null, x: null },
      { mph: 12.5, x: 5 },
      { mph: 17.5, x: null },
      { mph: 22.5, x: 7 },
    ]);
    expect(timeTicks(900).map((k) => k.text)).toEqual(['0', '5', '10', '15 min']);
  });

  it('a touch reads the time and the speed on the time view, and nothing against speed', () => {
    const chart = { t: [0, 10, 20, 30, 40], mph: [0, 20, 30, 20, 0], x: [null, 4, null, 5, null], lost: true };
    const wheel: AnswerReading = { key: 'wheel-balance', stars: 4, why: null, edges: [20, 40, 80, 160], chart };
    const time = chartModel(wheel, 'time', 31, 40)!;
    expect([time.touched, time.readout, time.timeAt!(0.5)]).toEqual([true, '0:30 into the drive, 20 mph', 20]);
    const speed = chartModel(wheel, 'speed', 31, 40)!;
    expect(speed).toMatchObject({ views: ['time', 'speed'], view: 'speed', timeView: false, touched: false, readout: null, timeAt: null, gapNote: 'The line breaks where the vibration couldn’t be measured.' });
  });
});

describe('a chart by how hard, in g (B55)', () => {
  const chart = { t: [0, 10], mph: [30, 0], x: [1, 2], lost: false };
  const efforts: Effort[] = [
    { t: 130, mph: 44, g: 0.16, x: 3, rated: false },
    { t: 250, mph: 35, g: 0.26, x: 12, rated: true },
    { t: 400, mph: 41, g: 0.31, x: null, rated: true },
  ];
  const brakes: AnswerReading = { key: 'brakes', stars: 5, why: null, edges: [20, 40, 80, 160], chart, efforts, ratedFrom: 0.24 };

  it('stands in place of speed for the brakes and the axle joints, and beside it for the U-joints', () => {
    expect(chartViews(brakes)).toEqual(['time', 'braking']);
    expect(chartViews({ ...brakes, key: 'axle-joints' })).toEqual(['time', 'pulling']);
    expect(chartViews({ ...brakes, key: 'u-joints' })).toEqual(['time', 'speed', 'pulling']);
    expect(chartViews({ ...brakes, key: 'u-joints', efforts: [] })).toEqual(['time', 'speed']);
  });

  it('is all there is of a drive braked or pulled away in too gently, and an answer not checked has none otherwise', () => {
    const light = { ...brakes, stars: null, why: 'light' as const, chart: null };
    expect(chartModel(light, 'time', null, 900)).toMatchObject({ views: ['braking'], view: 'braking' });
    expect(chartModel({ ...light, key: 'axle-joints' }, 'time', null, 900)).toMatchObject({ views: ['pulling'], view: 'pulling' });
    expect(chartModel({ ...light, key: 'u-joints', why: 'ratio' }, 'time', null, 900)).toBeNull();
    expect(chartModel({ ...light, efforts: [] }, 'time', null, 900)).toBeNull();
  });

  it('has a dot a braking, hollow under where the bands begin, and a touch takes the nearest', () => {
    const c = chartModel(brakes, 'braking', null, 900)!;
    expect(c.dots.map((d) => [d.x, d.kind])).toEqual([
      ['40.00%', 'light'],
      ['65.00%', 'effort'],
    ]);
    expect(c.ratedFrom).toBe('60.00%');
    expect(c.timeAt!(0.6)).toBe(250);
    const touched = chartModel(brakes, 'braking', 250, 900)!;
    expect(touched).toMatchObject({ touched: true, touchX: '65.00%', readout: 'Moderate or harder braking at 4:10 into the drive, from 35 mph' });
    expect(chartModel(brakes, 'braking', 130, 900)!.readout).toBe('Light braking at 2:10 into the drive, from 44 mph');
    expect(chartModel({ ...brakes, key: 'axle-joints' }, 'pulling', 130, 900)).toMatchObject({ ratedFrom: '60.00%', readout: 'Light acceleration at 2:10 into the drive, up to 44 mph' });
    expect(chartModel({ ...brakes, key: 'axle-joints' }, 'pulling', 250, 900)!.readout).toBe('Moderate or harder acceleration at 4:10 into the drive, up to 35 mph');
  });

  it('reaches to 0.4 g, and further where a drive did', () => {
    expect([gAxis(0.12), gAxis(0.37), gAxis(0.47)]).toEqual([0.4, 0.4, 0.5]);
    expect(gTicks(0.4, 1).map((k) => k.text)).toEqual(['0', '0.1', '0.2', '0.3', '0.4 g']);
    expect(gTicks(0.4, 2).map((k) => k.text)).toEqual(['0', '0.2', '0.4 g']);
  });
});

describe('the server’s example answers, drawn', () => {
  it('a pickup whose driveshaft shakes: the driveshaft worst, with a chart to draw', () => {
    const r = read('pickup');
    const [worst] = orderAnswers(r.answers);
    expect(answerName(worst, carOf(r))).toBe('Driveshaft balance');
    expect(worst.stars).toBeLessThan(4);
    for (const view of ['time', 'speed'] as const) {
      const m = chartModel(worst, view, null, r.seconds)!;
      expect(m.path).toMatch(/^M/);
      expect(m.bands).toHaveLength(5);
    }
    expect(stagesFound(r).map((s) => s.name)).toEqual(['Steady speeds', 'Speeding up', 'Braking']);
    expect(tireFrom(r.tire)).toMatch(/^Measured from the tire’s vibration and GPS speed\. The sidewall size gives \d\.\d% (more|fewer)\.$/);
    const brakes = r.answers.find((a) => a.key === 'brakes')!;
    expect(chartModel(brakes, 'braking', null, r.seconds)!.dots.map((d) => d.kind).sort()).toEqual(['effort', 'effort', 'effort', 'light']);
  });

  it('a sound all-wheel-drive car, braked and pulled away in once: its propshaft and both axles’ joints named, and those the drive was too gentle for not checked', () => {
    expect(named('sound')).toEqual(['Wheel and tire balance: 5', 'Tire out of round: 5', 'Propshaft balance: 5', 'U-joints: 5', 'Brakes: -', 'Axle joints: -']);
    expect(read('sound').answers.filter((a) => a.stars == null).map((a) => a.why)).toEqual(['light', 'light']);
  });

  it('an electric car on two tire sizes: each axle’s tires by themselves, the rear out of balance (B54)', () => {
    const r = read('two-sizes');
    expect(named('two-sizes')).toEqual([
      'Rear wheel and tire balance: 3', 'Front wheel and tire balance: 5', 'Front tire out of round: 5', 'Rear tire out of round: 5', 'Brakes: 5', 'Axle joints: 5',
    ]);
    expect(tiresRead(r).map((t) => t.name)).toEqual(['Front tires, 265/50R20', 'Rear tires, 285/45R21']);
    for (const a of r.answers) expect(forAllFour(a, r)).toBeNull();
  });

  it('two sizes on a short drive, with no axle ratio: one answer for all four tires, and the driveshaft’s not checked (B54, B58)', () => {
    const r = read('no-ratio');
    const wheel = r.answers.find((a) => a.key === 'wheel-balance')!;
    expect(FOR_ALL.opened[forAllFour(wheel, r)!]).toContain('too little steady driving');
    expect(forAllFour(r.answers.find((a) => a.key === 'brakes')!, r)).toBeNull();
    expect(tiresRead(r)).toHaveLength(1);
    expect(tiresRead(r)[0].name).toBe('All four tires');
    for (const key of ['shaft-balance', 'u-joints'] as const) {
      const a = r.answers.find((x) => x.key === key)!;
      expect([a.stars, notCheckedText(a), chartModel(a, 'time', null, r.seconds)]).toEqual([null, null, null]);
      expect(ratioNote(a, r)).toContain('couldn’t be calculated from this drive');
    }
  });

  it('the app’s example drive: one part to fix, the rest fine, and every answer with its charts (B42)', () => {
    const r = read('example');
    const answers = orderAnswers(r.answers);
    expect([answers[0].key, answers[0].stars]).toEqual(['shaft-balance', 1]);
    expect(answers.slice(1).every((a) => a.stars! >= 4)).toBe(true);
    for (const a of answers) for (const view of chartViews(a)) expect(chartModel(a, view, null, r.seconds), `${a.key} by ${view}`).not.toBeNull();
    expect(chartViews(answers.find((a) => a.key === 'brakes')!)).toEqual(['time', 'braking']);
    expect(ratioNote(answers[0], r)).toBeNull();
  });

  it('each drive that can’t be read, with a sentence for its reason', () => {
    for (const why of ['short', 'gps', 'vehicle'] as const) {
      expect(example(why).results).toEqual({ unreadable: why });
      expect(unreadableText(why)).toMatch(/\.$/);
    }
  });
});
