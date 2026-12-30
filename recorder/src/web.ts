import { WebPlugin } from '@capacitor/core';

import type { RateReading, RecorderPlugin, RecorderStatus, RecordingEntry, Profile } from './definitions';
import { rateHz } from './rate';

const LIST_KEY = 'buttometer.standin.recordings';
const LOCATION_KEY = 'buttometer.standin.location';
/** The Pixel 9's rate with phyphox, so the stand-in looks like a real drive on the check screen. */
const STAND_IN_RATE = 403.5;
/** The app's limit, as on the phone. */
const LIMIT_SECONDS = 60 * 60;

const idle: RecorderStatus = {
  recording: false,
  file: '',
  seconds: 0,
  samples: 0,
  rateHz: 0,
  gaps: 0,
  gapSeconds: 0,
  gpsFixes: 0,
  gpsFresh: false,
  speed: null,
  speedAcc: null,
  error: null,
  stopped: null,
  locationOn: true,
  limitSeconds: LIMIT_SECONDS,
};

/**
 * The browser's stand-in, for building and checking the screens on a PC. Recording is simulated:
 * samples at the Pixel's rate, GPS after two seconds and a speed that climbs to about 45 mph. The list
 * keeps the simulated recordings in the browser's storage. Nothing is written to a file.
 */
export class RecorderWeb extends WebPlugin implements RecorderPlugin {
  private startedAt = 0;
  private file = '';
  private last: RecorderStatus = idle;
  private limitSeconds = LIMIT_SECONDS;

  async start(options?: { profile?: Profile; limitSeconds?: number; spaceNeededBytes?: number }): Promise<{ file: string }> {
    if (this.startedAt) throw this.unavailable('A recording is already running.');
    this.startedAt = performance.now();
    this.limitSeconds = Math.min(Math.max(options?.limitSeconds ?? LIMIT_SECONDS, 1), LIMIT_SECONDS);
    this.file = `${Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')}.csv`;
    return { file: this.file };
  }

  async stop(): Promise<RecorderStatus> {
    if (!this.startedAt) throw this.unavailable('Nothing is recording.');
    return this.end('stop');
  }

  private end(how: string): RecorderStatus {
    const s = { ...this.simulate(), recording: false, stopped: how };
    this.startedAt = 0;
    this.last = s;
    const entry: RecordingEntry = {
      file: s.file,
      bytes: Math.round(s.samples * 38 + s.gpsFixes * 20),
      recording: false,
      samples: s.samples,
      gps: s.gpsFixes,
      seconds: s.seconds,
      rateHz: STAND_IN_RATE,
      gaps: 0,
      gapSeconds: 0,
      stopped: how,
    };
    localStorage.setItem(LIST_KEY, JSON.stringify([entry, ...this.stored()]));
    return s;
  }

  async status(): Promise<RecorderStatus> {
    if (this.startedAt && this.simulate().seconds >= this.limitSeconds) this.end('limit');
    return this.startedAt ? this.simulate() : { ...this.last, recording: false };
  }

  async list(): Promise<{ recordings: RecordingEntry[]; folder: string }> {
    const running: RecordingEntry[] = this.startedAt ? [{ file: this.file, bytes: 0, recording: true }] : [];
    return { recordings: [...running, ...this.stored()], folder: 'the browser (stand-in)' };
  }

  /** The stand-in keeps no files, so a note is checked and let go. */
  async addNote(options: { file: string; key: string; value: string }): Promise<void> {
    if (options.file === this.file && this.startedAt) throw new Error('That recording is still running.');
    if (!this.stored().some((r) => r.file === options.file)) throw new Error('That recording is already gone from this device.');
    if (!/^[a-z][a-z_]*$/.test(options.key) || !options.value || /[\r\n]/.test(options.value)) {
      throw new Error('A note is a lower-case name and one line of JSON.');
    }
  }

  /** Takes the recording off the stand-in's list. */
  async deleteRecording(options: { file: string }): Promise<void> {
    if (options.file === this.file && this.startedAt) throw this.unavailable('That recording is still running. Stop it first.');
    const kept = this.stored().filter((r) => r.file !== options.file);
    if (kept.length === this.stored().length) throw this.unavailable('That recording is already gone from this device.');
    localStorage.setItem(LIST_KEY, JSON.stringify(kept));
  }

  /** As on a new phone, location isn't allowed until it has been asked for. */
  async checkPermissions(): Promise<{ location: string }> {
    return { location: localStorage.getItem(LOCATION_KEY) ?? 'prompt' };
  }

  async openOutside(options: { url: string }): Promise<{ opened: boolean }> {
    window.open(options.url, '_blank', 'noreferrer');
    return { opened: true };
  }

  /** The browser shows no prompt; the stand-in answers as a phone whose owner allowed precise location. */
  async askLocation(): Promise<{ location: 'granted' | 'approximate' | 'denied' }> {
    localStorage.setItem(LOCATION_KEY, 'granted');
    return { location: 'granted' };
  }

  /**
   * Counts `devicemotion` events that carry a reading. A desktop browser sends at most an empty one,
   * so on a PC it reports no sensor and a rate of 0.
   */
  async measureRate(options: { seconds: number }): Promise<RateReading> {
    const times: number[] = [];
    const onMotion = (e: DeviceMotionEvent) => {
      if (typeof e.accelerationIncludingGravity?.x === 'number') times.push(e.timeStamp / 1000);
    };
    window.addEventListener('devicemotion', onMotion);
    await new Promise((resolve) => setTimeout(resolve, options.seconds * 1000));
    window.removeEventListener('devicemotion', onMotion);
    const seconds = times.length > 1 ? times[times.length - 1] - times[0] : 0;
    return {
      sensor: times.length > 1 ? 'devicemotion' : '',
      vendor: '',
      minDelayUs: 0,
      samples: times.length,
      seconds,
      rateHz: rateHz(times),
    };
  }

  private simulate(): RecorderStatus {
    const seconds = (performance.now() - this.startedAt) / 1000;
    const fixes = Math.max(0, Math.floor((seconds - 2) * 2));
    const speed = fixes ? Math.min(20, Math.max(0, (seconds - 5) * 1.5)) : null;
    return {
      recording: true,
      file: this.file,
      seconds,
      samples: Math.floor(seconds * STAND_IN_RATE),
      rateHz: seconds > 1 ? STAND_IN_RATE : 0,
      gaps: 0,
      gapSeconds: 0,
      gpsFixes: fixes,
      gpsFresh: fixes > 0,
      speed,
      speedAcc: fixes ? 0.4 : null,
      error: null,
      stopped: null,
      locationOn: true,
      limitSeconds: this.limitSeconds,
    };
  }

  private stored(): RecordingEntry[] {
    try {
      const v = JSON.parse(localStorage.getItem(LIST_KEY) ?? '[]');
      return Array.isArray(v) ? (v as RecordingEntry[]) : [];
    } catch {
      return [];
    }
  }
}
