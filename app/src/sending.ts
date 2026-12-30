/**
 * What is sent of each drive, and the switch that keeps it (design blocker B39). Every drive is sent, since that is
 * how it is read; the switch says whether it is kept afterward.
 *
 * What is sent is the recording, its notes cut to the ones that reading it and the diagnostics need: the samples
 * and GPS speed on the clock from the recording's start, the phone's model, system and sensor, the vehicle's answers
 * with where the device was, the build, and how the drive went. What the app keeps beside it stays behind: the vehicle's name and when it started (vehicles.ts).
 * The recording format holds no date, clock time, position or ID (docs/recording-format.md), and a note this list
 * doesn't name is dropped, so a note added later is sent only once it is added here.
 */
import { FIRST_LINE } from '@buttometer/format';

import type { KeyStore } from './vehicles.ts';

export const KEEP_KEY = 'buttometer.sending';

/** The notes that are sent; any other is dropped. */
export const SENT_NOTES: readonly string[] = ['format', 'app', 'phone', 'sensor', 'profile', 'source', 'progress', 'error', 'end'];

/** B39, B49: the switch says what happens to a drive once it is read. What is sent is said in full in the privacy policy. */
export function keepLine(on: boolean): string {
  return on
    ? 'On: each drive is kept on the server as diagnostics, to improve how drives are read.'
    : 'Off: each recording is deleted from the server once it is read, and each result once this device has it.';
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
