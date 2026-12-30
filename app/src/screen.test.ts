import type { RecorderStatus } from '@buttometer/recorder';
import { describe, expect, it } from 'vitest';

import type { Vehicle } from './form.ts';
import {
  canDelete,
  checkHeading,
  checkLead,
  clock,
  endLine,
  gpsNow,
  lengthText,
  type ListRow,
  liveWarnings,
  offeredPick,
  listShows,
  opensResults,
  pickFootRecords,
  pickLeadsTo,
  pickScrollsAsOne,
  recordingLabel,
  recordingTitle,
  refusalScrolls,
  startedText,
  startingSpot,
  timeLine,
  timeShare,
} from './screen.ts';

// The sample statuses and recordings of round v1.2.
const RECORDING: RecorderStatus = {
  recording: true, file: '4b19e2d7.csv', seconds: 192, samples: 77453, rateHz: 403.4, gaps: 0, gapSeconds: 0, gpsFixes: 190,
  gpsFresh: true, speed: 13.94, speedAcc: 0.18, error: null, stopped: null, locationOn: true, limitSeconds: 1800,
};
const at = (iso: string) => new Date(iso).getTime(); // the device's own time
const ROW: ListRow = { file: 'c41f07b2.csv', vehicle: '2004 Chevy Silverado', startedAt: at('2026-12-04T10:30:13'), recording: false, seconds: 23.4, stopped: 'stop' };
const SILVERADO: Vehicle = { id: 'silverado', name: '2004 Chevy Silverado', layout: 'rear', power: 'gas', driveshaft: true, halfShafts: 'none', tire: '245/75R16', tireRear: null, axle: 4.1, cylinders: 8, usedAt: 1 };

describe('the check card', () => {
  it('says once it records what is left to do before moving off, and nothing before that (B50, B67)', () => {
    expect([checkHeading(RECORDING), checkHeading({ ...RECORDING, recording: false }), checkHeading(null)]).toEqual(['Recording', 'Find what shakes your vehicle', 'Find what shakes your vehicle']);
    expect(checkLead(RECORDING)).toBe('Secure the device before driving. Park, then tap Stop.');
    expect(checkLead(null)).toBeNull();
  });

  it('gives the time against the limit', () => {
    expect(timeLine(RECORDING)).toBe('3:12 of 30:00');
    expect([timeShare(RECORDING), timeShare({ ...RECORDING, seconds: 5000 })]).toEqual(['10.7%', '100.0%']);
    expect(clock(59.9)).toBe('0:59');
  });

  it('gives GPS as a mechanic reads it: the speed, lost, or waiting', () => {
    expect(gpsNow(RECORDING)).toBe('31.2 mph');
    expect(gpsNow({ ...RECORDING, gpsFresh: false, gpsFixes: 701 })).toBe('Signal lost');
    expect(gpsNow({ ...RECORDING, gpsFresh: false, gpsFixes: 0 })).toBe('Waiting for a signal');
  });

  it('warns while recording only that location is off', () => {
    expect(liveWarnings({ ...RECORDING, gaps: 3 })).toEqual([]);
    expect(liveWarnings({ ...RECORDING, locationOn: false })).toEqual(['Location is turned off. Turn it on to record your speed.']);
  });
});

describe('the list of drives', () => {
  it('says there are none only once that is known (B75)', () => {
    expect([listShows([], false, false), listShows([], true, false)]).toEqual(['unknown', 'none']);
    expect([listShows([ROW], false, false), listShows([ROW], true, false)]).toEqual(['rows', 'rows']);
    expect(listShows([ROW], false, true)).toBe('failed');
  });

  it('read as their vehicle, when they started and how long they ran', () => {
    expect(recordingTitle(ROW)).toBe('2004 Chevy Silverado');
    expect(startedText(at('2026-12-04T10:30:13'))).toBe('2026-12-04 10:30:13');
    expect(startedText(at('2027-01-09T00:05:00'))).toBe('2027-01-09 00:05:00');
    expect([lengthText(ROW), lengthText({ ...ROW, seconds: 981.2 }), lengthText({ ...ROW, recording: true }), lengthText({ ...ROW, seconds: undefined })]).toEqual(['0:23', '16:21', null, null]);
    expect(recordingLabel(ROW)).toBe('2004 Chevy Silverado, 2026-12-04 10:30:13');
  });

  it('say how they ended only when they stopped early, or at the limit as a plain line', () => {
    expect(endLine(ROW)).toBeNull();
    expect(endLine({ ...ROW, stopped: undefined, cutOff: true })).toEqual({ early: true, text: 'Stopped early: the app closed or the device shut off.' });
    expect(endLine({ ...ROW, stopped: 'ended' })).toEqual({ early: true, text: 'Stopped early by the device.' });
    expect(endLine({ ...ROW, stopped: 'error', failure: 'space' })?.text).toBe('Stopped early: the device ran out of space.');
    expect(endLine({ ...ROW, stopped: 'error' })?.text).toBe('Stopped early by an error.');
    expect(endLine({ ...ROW, recording: true, cutOff: true })).toBeNull();
  });

  it('name the limit a recording ran under, not the one the app has now', () => {
    expect(endLine({ ...ROW, stopped: 'limit', seconds: 1799.6 })).toEqual({ early: false, text: 'Stopped at the 30:00 limit.' });
    expect(endLine({ ...ROW, stopped: 'limit', seconds: 3600.02 })).toEqual({ early: false, text: 'Stopped at the 60:00 limit.' });
  });

  it('offer Delete and their results once finished only (B20)', () => {
    expect([canDelete({ recording: false }), canDelete({ recording: true })]).toEqual([true, false]);
    expect([opensResults({ recording: false }), opensResults({ recording: true })]).toEqual([true, false]);
  });
});

describe('the pick', () => {
  it('selects the first by last use, else none (B14)', () => {
    const rogue: Vehicle = { ...SILVERADO, id: 'rogue', name: '2016 Nissan Rogue', usedAt: 3 };
    expect(offeredPick([SILVERADO, rogue])).toBe('rogue');
    expect(offeredPick([rogue, SILVERADO])).toBe('rogue');
    expect(offeredPick([])).toBeNull();
  });

  it('starts on the spot of the vehicle’s last drive, and a motorcycle or scooter always on the frame (B32, B50)', () => {
    expect(startingSpot({ ...SILVERADO, lastSpot: 'floor' })).toBe('floor');
    expect([startingSpot(SILVERADO), startingSpot(undefined)]).toEqual([null, null]);
    expect(startingSpot({ ...SILVERADO, layout: 'none', lastSpot: 'floor' })).toBe('frame');
  });

  it('leads to what is still to do before the recording, in this order: the form, location, Get ready (B44, B50, B53)', () => {
    expect(pickLeadsTo(false, true, true)).toBe('form');
    expect(pickLeadsTo(false, false, false)).toBe('location');
    expect(pickLeadsTo(true, true, false)).toBe('ready');
    expect(pickLeadsTo(true, false, false)).toBe('record');
  });

  it('has a foot that goes by what no pick changes, so that picking a vehicle moves nothing (B74)', () => {
    expect([pickFootRecords(true, false), pickFootRecords(true, true), pickFootRecords(false, false)]).toEqual([true, false, false]);
    // One that lacks something leads to its form from the same foot.
    expect(pickLeadsTo(true, false, true)).toBe('form');
    expect([pickScrollsAsOne(true, 2), pickScrollsAsOne(true, 1.3), pickScrollsAsOne(false, 2)]).toEqual([true, false, false]);
  });

  it('says why a recording can’t start at the foot, and at the largest text at the end of what scrolls (B77)', () => {
    expect([refusalScrolls(1), refusalScrolls(1.3), refusalScrolls(1.6), refusalScrolls(2)]).toEqual([false, false, false, true]);
  });
});
