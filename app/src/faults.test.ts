import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startErrorText } from './errors.ts';
import { codeOf, listNote, locationRefusal, startRefusal } from './faults.ts';
import { LOCATION_REFUSALS } from './opening.ts';
import { LIST_NOTES } from './screen.ts';

const refusal = (code: string) => Object.assign(new Error('java.io.IOException: EIO'), { code });

describe('the recorder’s refusals, in the screens’ own words', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => undefined));
  afterEach(() => void vi.restoreAllMocks());

  it('each that keeps a recording from starting says how to put it right', () => {
    expect(['LOCATION_OFF', 'NO_SPACE', 'NO_SENSOR'].map((code) => startRefusal(refusal(code)))).toEqual(['off', 'space', 'sensor']);
    expect(console.error).not.toHaveBeenCalled();
    for (const why of ['off', 'space', 'sensor', 'start'] as const) expect(startErrorText(why)).toMatch(/^[A-Z].+\.$/);
  });

  it('precise location refused is said on the page on location', () => {
    expect(['LOCATION_DENIED', 'LOCATION_APPROXIMATE', 'LOCATION_OFF'].map((code) => locationRefusal(refusal(code)))).toEqual(['denied', 'approximate', null]);
    expect(LOCATION_REFUSALS.denied).not.toBe(LOCATION_REFUSALS.approximate);
  });

  it('a raw exception is never shown, and is kept in the console', () => {
    const raw = new TypeError("Cannot read properties of undefined (reading 'rateHz')");
    for (const e of [raw, refusal('OPEN_FAILED'), 'a string thrown']) {
      expect([startRefusal(e), listNote(e)]).toEqual(['start', 'fails']);
      expect(console.error).toHaveBeenCalledWith(e);
    }
    expect([codeOf(raw), codeOf(null), codeOf(refusal('NO_SPACE'))]).toEqual(['', '', 'NO_SPACE']);
  });

  it('a recording already gone says that', () => {
    expect(LIST_NOTES[listNote(refusal('NO_RECORDING'))]).toBe('That recording was already deleted from this device.');
  });
});
