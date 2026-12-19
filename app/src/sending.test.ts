import { describe, expect, it } from 'vitest';

import { keepLine, keepOn, payloadOf, SEND_LEAD, SENT, setKeep } from './sending.ts';
import type { KeyStore } from './vehicles.ts';

const store = (): KeyStore & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};

/** A short recording in the format, as the recorder writes it (docs/recording-format.md). */
const FIXTURE = [
  '# vibration-buttometer recording',
  '# format=1',
  '# app={"name":"Vibration Buttometer","version":"0.8.0"}',
  '# phone={"maker":"Google","model":"Pixel 9","android":"17"}',
  '# sensor={"name":"ICM45631 Accelerometer","vendor":"Invensense","min_delay_us":2500,"asked_us":0}',
  '# profile={"layout":"awd","tire":"225/65R17","axle":2.466,"cylinders":4,"transmission":"cvt"}',
  't,ax,ay,az,speed,speed_acc',
  '0.000000000,-0.87508,9.13014,2.46229,,',
  '0.002478100,-0.92005,9.03834,2.37797,,',
  '0.512345000,,,,13.41,0.38',
  '# progress={"at":30.000412,"samples":12106,"gps":60,"seconds":29.9981,"rate_hz":403.553,"gaps":0,"gap_seconds":0}',
  '# end={"samples":363180,"gps":1798,"seconds":900.012,"rate_hz":403.533,"gaps":0,"gap_seconds":0,"stopped":"stop"}',
  '',
].join('\n');

describe('the switch that keeps a drive (B39)', () => {
  it('is on until turned off', () => {
    const s = store();
    expect(keepOn(s)).toBe(true);
    setKeep(s, false);
    expect(keepOn(s)).toBe(false);
    setKeep(s, true);
    expect(keepOn(s)).toBe(true);
  });

  it('says what happens to a drive either way, and never that nothing is sent', () => {
    expect(keepLine(true, 'first')).toBe('On: after it’s read, the drive is kept as diagnostics, to improve how drives are read. You can turn this off here or in Settings.');
    expect(keepLine(true, 'settings')).not.toContain('Settings');
    expect(keepLine(false, 'first')).toBe(keepLine(false, 'settings'));
    expect(keepLine(false, 'settings')).toMatch(/^Off: once the drive is read, its recording is deleted/);
    expect(SEND_LEAD.settings).toContain('Each drive is sent');
  });
});

describe('sending each drive', () => {
  it('names every note that is sent in what the screens say is sent', () => {
    expect(SENT).toHaveLength(4);
    for (const word of ['system’s version', 'transmission', 'where the device was', 'any error']) expect(SENT.join(' ')).toContain(word);
  });

  it('sends the recording with the notes that reading it needs, and drops any other', () => {
    const extra = FIXTURE.replace('# format=1', '# format=1\n# owner={"name":"someone"}\n# working={"version":5}');
    const p = payloadOf(extra);
    expect(p).not.toContain('owner=');
    expect(p).not.toContain('working=');
    expect(p.startsWith('# vibration-buttometer recording')).toBe(true);
    for (const key of ['format', 'app', 'phone', 'sensor', 'profile', 'end']) expect(p).toContain(`# ${key}=`);
    // every row goes, untouched
    const rows = (t: string) => t.split('\n').filter((l) => l && !l.startsWith('#'));
    expect(rows(p)).toEqual(rows(FIXTURE));
  });

  it('holds no date, clock time or position: the format has none to send', () => {
    const p = payloadOf(FIXTURE);
    expect(p).not.toMatch(/\b20\d\d-\d\d-\d\d|\d\d:\d\d:\d\d|lat|lon/i);
    expect(p.split('\n').find((l) => l.startsWith('t,'))).toBe('t,ax,ay,az,speed,speed_acc');
  });
});
