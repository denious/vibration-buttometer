/**
 * Results as an earlier app kept them, drawn by this one. A drive's recording goes once its result is kept, so a
 * result can't be asked for again: every later app draws it as it is.
 *
 * The files in saved/ are what phones hold. They are NEVER changed, whatever the app or the server becomes: where a
 * test here fails, the app is what is put right. A new shape of a result gets a file of its own beside them.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { openingOn, step } from './flow.ts';
import { isDrawn, type Kept, keptFrom, keptText, OLDEST_DRAWN } from './kept.ts';
import { Phone, type View } from './Phone.tsx';
import { answerId, answerName, carOf, chartViews, starsLabel } from './results.ts';
import { unreadableText } from './way.ts';

/** Each shape phones hold, and what its file comes to (SHA-256): the server's examples of that shape, their charts cut short. */
const SAVED: Record<number, string> = {
  5: '12e2d26b3e08c87d97dbe9edb559e30e5719c8b7f8ad99ec7e88b52772e6982b',
};

const saved = (shape: number) => JSON.parse(readFileSync(new URL(`./saved/shape-${shape}.json`, import.meta.url), 'utf8')) as Record<string, Kept>;
const every = Object.keys(SAVED).flatMap((shape) => Object.entries(saved(Number(shape))).map(([drive, kept]) => [`shape ${shape}: ${drive}`, kept] as const));

const ENV = { newId: () => 'new', now: () => 0 };
const FILE = `${'a0'.repeat(16)}.csv`;
/** The app with a kept result open, as its row opens it. */
function opened({ results }: Kept): View {
  const closed = { flow: openingOn('check'), garage: { vehicles: [], chosen: null }, getReady: true, allowed: true };
  return { ...step(closed, { type: 'openResults', file: FILE }, ENV), status: null, vehicleName: null, list: [], listKnown: true, keep: true, notices: { libraries: [], licenses: {} }, results };
}
const drawn = (view: View) => renderToStaticMarkup(createElement(Phone, { view, act: () => undefined }));

describe('a result an earlier app kept', () => {
  it('is drawn from shape 5 on, for good', () => {
    expect(OLDEST_DRAWN).toBe(5);
    expect([undefined, 0, 4, 5, 6, 99].map(isDrawn)).toEqual([false, false, false, true, true, true]);
    expect(Object.keys(SAVED).map(Number)).toContain(OLDEST_DRAWN);
  });

  it.each(Object.entries(SAVED))('of shape %s is still what phones hold: its file is never changed', (shape, is) => {
    expect(createHash('sha256').update(JSON.stringify(saved(Number(shape)))).digest('hex')).toBe(is);
  });

  it.each(every)('%s, is read back as it was kept', (_, kept) => {
    expect(keptFrom(keptText(kept))).toEqual(kept);
  });

  it.each(every)('%s, is drawn whole: each answer on its row, then opened in each view it has', (_, kept) => {
    const view = opened(kept);
    const { results } = kept;
    const page = drawn(view);
    if ('unreadable' in results) return expect(page).toContain(unreadableText(results.unreadable));
    const car = carOf(results);
    for (const a of results.answers) {
      expect(page).toContain(answerName(a, car));
      expect(page).toContain(starsLabel(a.stars));
      const answer = step(view, { type: 'openAnswer', id: answerId(a) }, ENV);
      const views = chartViews(a);
      for (const chartView of views.length ? views : (['time'] as const)) {
        const one = drawn({ ...view, ...answer, flow: { ...answer.flow, chartView } });
        expect(one).toContain(answerName(a, car));
        expect(one.includes('class="plot')).toBe(views.length > 0);
        expect(one).not.toMatch(/NaN|undefined|Infinity/);
      }
    }
  });
});
