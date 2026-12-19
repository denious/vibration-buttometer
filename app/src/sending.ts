/**
 * What is sent of each drive, the switch, and what the screens say of both (design blockers B36 and B39). Every drive
 * is sent, since that is how it is read; the switch says whether it is kept afterward.
 *
 * What is sent is the recording, its notes cut to the ones that reading it and the diagnostics need: the samples
 * and GPS speed on the clock from Start, the phone's model and sensor, the vehicle's answers, the build, and how
 * the drive went. What the app keeps beside it stays behind: the vehicle's name and when it started (vehicles.ts).
 * The recording format holds no date, clock time, position or ID (docs/recording-format.md), and a note this list
 * doesn't name is dropped, so a note added later is sent only once it is added here.
 */
import { FIRST_LINE } from '@buttometer/format';

import type { KeyStore } from './vehicles.ts';

export const KEEP_KEY = 'buttometer.sending';

/** The notes that are sent; any other is dropped. */
export const SENT_NOTES: readonly string[] = ['format', 'app', 'phone', 'sensor', 'profile', 'source', 'progress', 'error', 'end'];

/** B36, B39: what the first launch and Settings say is sent, and never is. */
export const SENT: readonly string[] = [
  'The device’s movement and GPS speed, timed from Start',
  'The device’s model, its system’s version and its sensor, so a fault in the device shows',
  'The vehicle’s answers: which wheels drive, the tire size, the axle, the cylinders, the transmission; and where the device was',
  'The app’s version, how the recording went, and any error',
];
export const NEVER_SENT: readonly string[] = ['The date or the time of day', 'Any position', 'Any ID for the device, the install or you', 'The vehicle’s name'];

/** B39: every drive is sent, whatever the switch says, since that is how it is read. */
export const SEND_LEAD = {
  first: 'That’s how it’s read: without sending there’s no answer.',
  settings: 'Each drive is sent, since that’s how it’s read. Without sending there’s no answer.',
} as const;

/** B39: the switch says what happens to a drive once it is read. */
export function keepLine(on: boolean, where: 'first' | 'settings'): string {
  if (!on) return 'Off: once the drive is read, its recording is deleted from the server. Its result is deleted there once this device has it.';
  return `On: after it’s read, the drive is kept as diagnostics, to improve how drives are read.${where === 'first' ? ' You can turn this off here or in Settings.' : ''}`;
}

/** Whether drives are kept after they are read: on until the owner turns it off. */
export function keepOn(store: KeyStore): boolean {
  return store.getItem(KEEP_KEY) !== 'off';
}

export function setKeep(store: KeyStore, on: boolean): void {
  store.setItem(KEEP_KEY, on ? 'on' : 'off');
}

/** B43: the privacy policy, on the app's website. */
export const PRIVACY_URL = 'https://buttometer.ouspenski.com/privacy';

/** A recording as it is sent: its first line, the notes in SENT_NOTES, the column header and every row. */
export function payloadOf(text: string): string {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    if (!line.startsWith('#')) {
      out.push(line);
      continue;
    }
    if (line.trimEnd() === FIRST_LINE) {
      out.push(line);
      continue;
    }
    const m = /^#\s*([A-Za-z_]+)=/.exec(line);
    if (m && SENT_NOTES.includes(m[1])) out.push(line);
  }
  return out.join('\n');
}
