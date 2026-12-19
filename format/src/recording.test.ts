import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { parseRecording, RecordingError } from './recording.ts';
import { summarize } from './summary.ts';
import { timing } from './timing.ts';

const fixture = new URL('../../fixtures/recording-v1.csv', import.meta.url);

const small = [
  '# vibration-buttometer recording',
  '# format=1',
  '# phone={"maker":"Google","model":"Pixel 9","android":"17"}',
  '# something_newer={"kept":true}',
  't,ax,ay,az,speed,speed_acc',
  '0.000000,0.10000,9.80000,0.20000,,',
  '0.002500,0.11000,9.81000,0.21000,,',
  '0.003000,,,,13.41,',
  '0.005000,0.12000,9.82000,0.22000,,',
  '',
].join('\n');

describe('parseRecording', () => {
  it('reads samples, fixes and notes', () => {
    const rec = parseRecording(small);
    expect(rec.format).toBe(1);
    expect(Array.from(rec.t)).toEqual([0, 0.0025, 0.005]);
    expect(Array.from(rec.ay)).toEqual([9.8, 9.81, 9.82]);
    expect(Array.from(rec.gps.speed)).toEqual([13.41]);
    expect(Number.isNaN(rec.gps.speedAcc[0])).toBe(true);
    expect(rec.notes.phone).toEqual({ maker: 'Google', model: 'Pixel 9', android: '17' });
    expect(rec.notes.something_newer).toEqual({ kept: true });
    expect(summarize(rec).stopped).toBe(false);
  });

  it('keeps the last of a note that repeats, such as progress', () => {
    const text = small.replace(
      '0.005000,',
      '# progress={"at":0.003,"samples":2}\n# progress={"at":0.004,"samples":2}\n0.005000,',
    );
    expect(parseRecording(text).notes.progress).toEqual({ at: 0.004, samples: 2 });
  });

  it('reads Windows line ends and a byte-order mark', () => {
    const rec = parseRecording('﻿' + small.replaceAll('\n', '\r\n'));
    expect(rec.t.length).toBe(3);
  });

  it('drops a last line cut off mid-write', () => {
    expect(parseRecording(small + '0.007500,0.13').t.length).toBe(3);
    // A fix torn inside its accuracy still has six cells; the missing newline gives it away.
    expect(parseRecording(small + '0.008000,,,,13.50,0.5').gps.t.length).toBe(1);
  });

  it('refuses what it is not', () => {
    expect(() => parseRecording('"Time (s)","Acceleration x (m/s^2)"\n')).toThrow(RecordingError);
    expect(() => parseRecording(small.replace('format=1', 'format=2'))).toThrow(/newer/);
    expect(() => parseRecording(small.replace('# format=1\n', ''))).toThrow(/format/);
    expect(() => parseRecording(small.replace('t,ax,ay', 'time,ax,ay'))).toThrow(/columns/);
    expect(() => parseRecording(small.replace('0.002500,0.11000,', '0.002500,'))).toThrow(/cells/);
  });

  it('reads the example the recorder wrote', () => {
    const rec = parseRecording(readFileSync(fixture, 'utf8'));
    const sum = summarize(rec);
    const end = rec.notes.end as Record<string, number>;
    expect(sum.stopped).toBe(true);
    expect(sum.samples).toBe(end.samples);
    expect(sum.gpsFixes).toBe(end.gps);
    expect(sum.gaps).toBe(end.gaps);
    expect(sum.seconds).toBeCloseTo(end.seconds, 6);
    expect(rec.notes.sensor).toMatchObject({ min_delay_us: 2500, asked_us: 0 });
    expect(rec.notes.profile).toMatchObject({ layout: 'rear', cylinders: 8 });
    expect(rec.notes.progress).toMatchObject({ samples: 5, gps: 1 });
  });
});

describe('timing', () => {
  it('reads the rate from the median interval and finds a gap', () => {
    const t = [0, 0.0025, 0.005, 0.0075, 0.04, 0.0425, 0.045];
    const r = timing(t);
    expect(r.rateHz).toBeCloseTo(400, 9);
    expect(r.gaps).toBe(1);
    expect(r.gapSeconds).toBeCloseTo(0.0325 - 0.0025, 9);
    expect(r.seconds).toBeCloseTo(0.045, 12);
  });

  it('gives nothing for fewer than two samples', () => {
    expect(timing([1])).toEqual({ samples: 1, seconds: 0, rateHz: 0, gaps: 0, gapSeconds: 0 });
  });
});
