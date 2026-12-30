/**
 * The switch that keeps a drive on the server (design blocker B39). Every drive is sent, since that is how it is
 * read; the switch says whether it is kept afterward. The recorder sends it, cut to what reading it and the
 * diagnostics need. What the app keeps beside a recording never goes: the vehicle's name and when it started (drives.ts).
 */
import type { KeyStore } from './vehicles.ts';

export const KEEP_KEY = 'buttometer.sending';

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
