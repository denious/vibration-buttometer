import type { RecorderStatus } from '@buttometer/recorder';
import { describe, expect, it } from 'vitest';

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
  locationAsked,
  offeredPick,
  opensResults,
  recordingLabel,
  recordingTitle,
  refusalShows,
  startedText,
  timeLine,
  timeShare,
} from './screen.ts';
import type { Vehicle } from './vehicles.ts';

// The sample statuses and recordings of round v1.2.
const RECORDING: RecorderStatus = {
  recording: true, file: '4b19e2d7.csv', seconds: 192, samples: 77453, rateHz: 403.4, gaps: 0, gapSeconds: 0, gpsFixes: 190,
  gpsFresh: true, speed: 13.94, speedAcc: 0.18, error: null, stopped: null, locationOn: true, limitSeconds: 1800,
};
const at = (iso: string) => new Date(iso).getTime(); // the device's own time
const SILVERADO: ListRow = { file: 'c41f07b2.csv', vehicle: '2004 Chevy Silverado', startedAt: at('2026-12-04T10:30:13'), recording: false, seconds: 23.4, stopped: 'stop' };

describe('the check card', () => {
  it('reads Recording or Ready to record, with its line', () => {
    expect([checkHeading(RECORDING), checkHeading({ ...RECORDING, recording: false }), checkHeading(null)]).toEqual(['Recording', 'Ready to record', 'Ready to record']);
    expect(checkLead(RECORDING)).toBe('Drive the road test. Stop once you’re parked.');
    expect(checkLead(null)).toBe('Start while parked. The screen can go off while you drive.');
  });

  it('gives the time against the limit', () => {
    expect(timeLine(RECORDING)).toBe('3:12 of 30:00');
    expect([timeShare(RECORDING), timeShare({ ...RECORDING, seconds: 5000 })]).toEqual(['10.7%', '100.0%']);
    expect(clock(59.9)).toBe('0:59');
  });

  it('gives GPS as a mechanic reads it: the speed, lost, or waiting', () => {
    expect(gpsNow(RECORDING)).toBe('31.2 mph');
    expect(gpsNow({ ...RECORDING, gpsFresh: false, gpsFixes: 701 })).toBe('Lost for now');
    expect(gpsNow({ ...RECORDING, gpsFresh: false, gpsFixes: 0 })).toBe('Waiting for a fix');
  });

  it('warns while recording only that location is off', () => {
    expect(liveWarnings({ ...RECORDING, gaps: 3 })).toEqual([]);
    expect(liveWarnings({ ...RECORDING, locationOn: false })).toEqual(['Location is off. Turn it on; the speed comes from GPS.']);
  });
});

describe('the recordings', () => {
  it('read as their vehicle, when they started and how long they ran', () => {
    expect(recordingTitle(SILVERADO)).toBe('2004 Chevy Silverado');
    expect(startedText(at('2026-12-04T10:30:13'))).toBe('2026-12-04 10:30:13');
    expect(startedText(at('2027-01-09T00:05:00'))).toBe('2027-01-09 00:05:00');
    expect([lengthText(SILVERADO), lengthText({ ...SILVERADO, seconds: 981.2 }), lengthText({ ...SILVERADO, recording: true }), lengthText({ ...SILVERADO, seconds: undefined })]).toEqual([
      '0:23',
      '16:21',
      null,
      null,
    ]);
    expect(recordingLabel(SILVERADO)).toBe('2004 Chevy Silverado, 2026-12-04 10:30:13');
  });

  it('say how they ended only when they stopped early, or at the limit as a plain line', () => {
    expect(endLine(SILVERADO)).toBeNull();
    expect(endLine({ ...SILVERADO, stopped: undefined, cutOff: true })).toEqual({ early: true, text: 'Stopped early: the app closed or the device shut off.' });
    expect(endLine({ ...SILVERADO, stopped: 'ended' })).toEqual({ early: true, text: 'Stopped early by device.' });
    expect(endLine({ ...SILVERADO, stopped: 'error', failure: 'space' })?.text).toBe('Stopped early: the device ran out of space.');
    expect(endLine({ ...SILVERADO, stopped: 'error' })?.text).toBe('Stopped early by an error.');
    expect(endLine({ ...SILVERADO, recording: true, cutOff: true })).toBeNull();
  });

  it('name the limit a recording ran under, not the one the app has now', () => {
    expect(endLine({ ...SILVERADO, stopped: 'limit', seconds: 1799.6 })).toEqual({ early: false, text: 'Stopped at the 30:00 limit.' });
    expect(endLine({ ...SILVERADO, stopped: 'limit', seconds: 3600.02 })).toEqual({ early: false, text: 'Stopped at the 60:00 limit.' });
  });

  it('offer Delete on a finished recording only', () => {
    expect(canDelete({ recording: false })).toBe(true);
    expect(canDelete({ recording: true })).toBe(false);
  });
});

describe("Start's pick", () => {
  it('selects the first by last use, else none (B14)', () => {
    const silverado: Vehicle = { id: 'silverado', name: '2004 Chevy Silverado', layout: 'rear', tire: null, axle: null, cylinders: 8, transmission: 'stepped', usedAt: 1 };
    const rogue: Vehicle = { ...silverado, id: 'rogue', name: '2016 Nissan Rogue', usedAt: 3 };
    expect(offeredPick([silverado, rogue])).toBe('rogue');
    expect(offeredPick([rogue, silverado])).toBe('rogue');
    expect(offeredPick([])).toBeNull();
  });

  it('opens a finished recording’s results, never the one under way’s (B20)', () => {
    expect(opensResults({ recording: false })).toBe(true);
    expect(opensResults({ recording: true })).toBe(false);
  });
});

describe('location', () => {
  it('has its page first unless precise location is allowed already (B44)', () => {
    expect(locationAsked('granted')).toBe(false);
    for (const state of ['prompt', 'prompt-with-rationale', 'denied']) expect(locationAsked(state)).toBe(true);
  });
});

describe('the form', () => {
  it('says a refusal in its own sentence, but marks an empty name without one', () => {
    expect(refusalShows({ message: 'There is already a vehicle named 2004 Chevy Silverado.' })).toBe(true);
    expect(refusalShows({ message: '' })).toBe(false);
    expect(refusalShows(null)).toBe(false);
  });
});
