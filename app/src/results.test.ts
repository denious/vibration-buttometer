import { readFileSync } from 'node:fs';

import type { DriveAnswer, DriveReading } from '@buttometer/format';
import { describe, expect, it } from 'vitest';

import {
  allAtFive,
  answerName,
  bySpeed,
  chartBands,
  chartModel,
  chartY,
  lineName,
  notCheckedText,
  orderAnswers,
  ordinal,
  spotFrom,
  spotText,
  stageItem,
  stagesFound,
  starMarks,
  starsLabel,
  tireFrom,
  timeTicks,
} from './results.ts';
import { unreadableText } from './way.ts';

describe('the shop’s words for the lines', () => {
  it('names each line by its order', () => {
    expect(lineName({ source: 'tire', order: 1 })).toBe('Tire, 1st order');
    expect(lineName({ source: 'driveshaft', order: 2 })).toBe('Driveshaft, 2nd order');
    expect([11, 12, 13, 21, 22].map(ordinal)).toEqual(['11th', '12th', '13th', '21st', '22nd']);
    expect(lineName({ source: 'engine', firing: true })).toBe('Engine firing');
    expect(lineName({ source: 'engine', order: 0.5 })).toBe('Engine, ½ order');
  });
});

describe('the round’s words for the answers (B34)', () => {
  it('names the propshaft on all-wheel drive, and stars as a number of five', () => {
    expect(answerName('shaft-balance', 'rear')).toBe('Driveshaft balance');
    expect(answerName('shaft-balance', 'awd')).toBe('Propshaft balance');
    expect(starMarks(3)).toEqual([true, true, true, false, false]);
    expect(starsLabel(4)).toBe('4 of 5 stars');
    expect(starsLabel(null)).toBe('Not checked');
    expect(notCheckedText('brake')).toBe('This drive had no braking to read it from.');
    expect(notCheckedText('stop')).toBe('This drive had no stop to read it from.');
  });

  it('worst first, the same order between equals, the not-checked last; all at five only when every one is', () => {
    const a = orderAnswers([
      { key: 'idle' as const, stars: 4 as const },
      { key: 'brakes' as const, stars: null },
      { key: 'wheel-balance' as const, stars: 4 as const },
      { key: 'shaft-balance' as const, stars: 1 as const },
    ]);
    expect(a.map((x) => x.key)).toEqual(['shaft-balance', 'wheel-balance', 'idle', 'brakes']);
    expect(allAtFive([{ stars: 5 }, { stars: 5 }])).toBe(true);
    expect(allAtFive([{ stars: 5 }, { stars: null }])).toBe(false);
  });

  it('the spot as How it was read says it, a recording from before read as the floor (B32)', () => {
    expect(spotText('rail')).toBe('On a seat rail');
    expect(spotText(null)).toBe('On the floor');
    expect(spotFrom(null)).toBe('Not in the recording, so read as on the floor.');
    expect(spotFrom('floor')).toBeNull();
  });

  it('the stages a drive had, with their times, and where the tire’s turns a mile came from', () => {
    expect(stageItem('brake', [90, 100, 47, 8])).toBe('1:30–1:40, 47 to 8 mph');
    expect(stageItem('runUp', [1746, 1763, 3050])).toBe('29:06–29:23, to 3,050 rpm');
    expect(tireFrom({ turnsPerMile: 720.7, from: 'measured', sidewallOver: 1.1 })).toBe('Measured from its lines against GPS speed; the sidewall’s size gives 1.1% more.');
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

  it('the engine answers have the time view alone, with their stops marked; a touch reads the time and the speed', () => {
    const chart = { t: [0, 10, 20, 30, 40], mph: [0, 0, 30, 0, 0], x: [3, 4, null, 5, 6], lost: false };
    const idle = chartModel({ key: 'idle', stars: 4, why: null, edges: [6, 12, 24, 48], chart }, 'speed', 30, 40);
    expect(idle.views).toEqual(['time']);
    expect(idle.timeView).toBe(true);
    expect(idle.stops).toHaveLength(2);
    expect(idle.readout).toBe('0:30 into the drive, 0 mph');
    const wheel = chartModel({ key: 'wheel-balance', stars: 4, why: null, edges: [20, 40, 80, 160], chart: { ...chart, lost: true } }, 'speed', 30, 40);
    expect(wheel.views).toEqual(['time', 'speed']);
    expect(wheel.timeView).toBe(false);
    expect(wheel.touched).toBe(false);
    expect(wheel.gapNote).toBe('Where the line breaks, the device couldn’t follow it.');
  });
});

describe('the server’s example answers, drawn', () => {
  const example = (name: string) => JSON.parse(readFileSync(new URL(`../../fixtures/answers/${name}.json`, import.meta.url), 'utf8')) as Extract<DriveAnswer, { state: 'read' }>;
  const read = (name: string) => example(name).results as DriveReading;

  it('a pickup whose driveshaft shakes: the driveshaft worst, with a chart to draw; the brakes not checked', () => {
    const r = read('pickup');
    const [worst, ...rest] = orderAnswers(r.answers);
    expect(answerName(worst.key, r.layout)).toBe('Driveshaft balance');
    expect(worst.stars).toBeLessThan(4);
    for (const view of ['time', 'speed'] as const) {
      const m = chartModel({ ...worst, chart: worst.chart! }, view, null, r.seconds);
      expect(m.path).toMatch(/^M/);
      expect(m.bands).toHaveLength(5);
    }
    expect(notCheckedText(rest[rest.length - 1].why)).toBe('This drive had no braking to read it from.');
    expect(stagesFound(r).length).toBeGreaterThan(0);
    expect(tireFrom(r.tire)).toMatch(/^Measured/);
  });

  it('a sound all-wheel-drive car: its propshaft named as one, and nothing under five stars', () => {
    const r = read('sound');
    expect(r.answers.filter((a) => a.stars !== null).every((a) => a.stars === 5)).toBe(true);
    expect(answerName('shaft-balance', r.layout)).toBe('Propshaft balance');
  });

  it('the app’s example drive: one part to fix, the rest fine, and every answer with its chart (B42)', () => {
    const r = read('example');
    const answers = orderAnswers(r.answers);
    expect([answers[0].key, answers[0].stars]).toEqual(['shaft-balance', 1]);
    expect(answers.slice(1).every((a) => a.stars! >= 4)).toBe(true);
    for (const a of answers) for (const view of ['time', 'speed'] as const) expect(chartModel({ ...a, chart: a.chart! }, view, null, r.seconds).path).toMatch(/^M/);
    expect(r.layout).toBe('rear');
  });

  it('each drive that can’t be read, with a sentence for its reason', () => {
    for (const why of ['short', 'gps', 'vehicle'] as const) {
      expect(example(why).results).toEqual({ unreadable: why });
      expect(unreadableText(why)).toMatch(/\.$/);
    }
  });
});
