import { WebPlugin } from '@capacitor/core';

import type { DriveSending, RateReading, RecorderPlugin, RecorderStatus, RecordingEntry, Profile } from './definitions';
import { rateHz } from './rate';

const LIST_KEY = 'buttometer.standin.recordings';
const LOCATION_KEY = 'buttometer.standin.location';
const SETTING_KEY = 'buttometer.standin.sending';
const SENDINGS_KEY = 'buttometer.standin.sendings';
/** A drive's kept result, under its file's name. */
const RESULT_KEY = 'buttometer.standin.result.';
/**
 * What goes wrong, set in the browser's console and taken away there: `signal`, `busy` and `too-old` keep a drive
 * waiting, `refused` and `unopened` end its sending, and `full` leaves no room for a result.
 */
const TRY_KEY = 'buttometer.standin.try';
/** How long an upload takes, ms, and how often the stand-in looks after what is on its way. */
const SENDS_IN_MS = 5000;
const TICK_MS = 100;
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

/** A drive on its way, as the stand-in writes it down. */
interface Going {
  state: DriveSending['state'];
  why?: DriveSending['why'];
  /** When its upload began, by the clock, so that it goes on with the page closed, as on a phone. */
  since?: number;
  /** The drive's ID on the server, where its file's name isn't one. */
  id?: string;
}

/** A refusal with the code the phone's recorder gives it. */
function refusal(code: string, message: string): Error {
  return Object.assign(new Error(message), { code });
}

/**
 * The browser's stand-in, for building and checking the screens on a PC. Recording is simulated:
 * samples at the Pixel's rate, GPS after two seconds and a speed that climbs to about 45 mph. The list
 * keeps the simulated recordings in the browser's storage, and nothing is written to a file. Each is sent by itself
 * once it ends: played by the clock where the app has no server's address, and put up for real, with no samples in
 * it, where it has one. A recording goes once its result is kept, as in a store build.
 */
export class RecorderWeb extends WebPlugin implements RecorderPlugin {
  private startedAt = 0;
  private file = '';
  private last: RecorderStatus = idle;
  private limitSeconds = LIMIT_SECONDS;
  private ticking: ReturnType<typeof setInterval> | undefined;
  /** The uploads this page began: one a closed page left behind starts over. */
  private readonly uploading = new Set<string>();
  private said = '';

  private static one: RecorderWeb | undefined;

  /**
   * One for the page, however often it is asked for: Capacitor makes one for each call that comes before the first is
   * there, and keeps the last, so a listener on an earlier one would hear nothing.
   */
  constructor() {
    super();
    if (RecorderWeb.one) return RecorderWeb.one;
    RecorderWeb.one = this;
    this.look();
  }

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
    this.note(s.file, { state: 'waiting' });
    return s;
  }

  async setSending(options: { address: string | null; keep: boolean }): Promise<void> {
    localStorage.setItem(SETTING_KEY, JSON.stringify({ address: options.address, keep: options.keep }));
    this.look();
  }

  async send(options: { file: string; id?: string }): Promise<void> {
    if (!this.stored().some((r) => r.file === options.file)) throw refusal('NO_RECORDING', 'That recording is already gone from this device.');
    const now = this.goings()[options.file]?.state;
    if (now === 'waiting' || now === 'sending') return;
    this.note(options.file, { state: 'waiting', ...(options.id ? { id: options.id } : {}) });
  }

  async sendings(): Promise<{ drives: DriveSending[] }> {
    return { drives: this.drives() };
  }

  async keepResult(options: { file: string; text: string }): Promise<{ recording: 'deleted' | 'kept' }> {
    if (localStorage.getItem(TRY_KEY) === 'full') throw refusal('WRITE_FAILED', 'The result couldn’t be kept.');
    localStorage.setItem(RESULT_KEY + options.file, options.text);
    localStorage.setItem(LIST_KEY, JSON.stringify(this.stored().filter((r) => r.file !== options.file)));
    this.note(options.file, null);
    return { recording: 'deleted' };
  }

  async result(options: { file: string }): Promise<{ text: string | null }> {
    return { text: localStorage.getItem(RESULT_KEY + options.file) };
  }

  async deleteDrive(options: { file: string }): Promise<void> {
    const { file } = options;
    if (file === this.file && this.startedAt) throw refusal('RECORDING', 'That recording is still running. Stop it first.');
    const kept = this.stored().filter((r) => r.file !== file);
    if (kept.length === this.stored().length && !this.goings()[file] && localStorage.getItem(RESULT_KEY + file) === null) {
      throw refusal('NO_RECORDING', 'That recording is already gone from this device.');
    }
    localStorage.setItem(LIST_KEY, JSON.stringify(kept));
    localStorage.removeItem(RESULT_KEY + file);
    this.note(file, null);
  }

  private goings(): Record<string, Going> {
    try {
      return (JSON.parse(localStorage.getItem(SENDINGS_KEY) ?? '{}') ?? {}) as Record<string, Going>;
    } catch {
      return {};
    }
  }

  private setting(): { address: string | null; keep: boolean } {
    return JSON.parse(localStorage.getItem(SETTING_KEY) ?? '{"address":null,"keep":true}') as { address: string | null; keep: boolean };
  }

  /** Writes down where a drive has got to, null for nowhere any more, and says it to the app. */
  private note(file: string, going: Going | null): void {
    const { [file]: _, ...rest } = this.goings();
    localStorage.setItem(SENDINGS_KEY, JSON.stringify(going ? { ...rest, [file]: going } : rest));
    this.look();
  }

  private drives(): DriveSending[] {
    return Object.entries(this.goings()).map(([file, { state, why, since }]) => ({
      file,
      state,
      ...(state === 'waiting' && why ? { why } : {}),
      ...(state === 'sending' ? { share: Math.min(0.99, Math.floor((100 * (Date.now() - (since ?? 0))) / SENDS_IN_MS) / 100) } : {}),
    }));
  }

  /** Says what has changed, and looks again for as long as a drive is on its way. */
  private look(): void {
    const drives = this.drives();
    const now = JSON.stringify(drives);
    if (now !== this.said) this.notifyListeners('sendings', { drives });
    this.said = now;
    const onTheWay = drives.some((d) => d.state === 'waiting' || d.state === 'sending');
    if (onTheWay) this.ticking ??= setInterval(() => this.move(), TICK_MS);
    else {
      clearInterval(this.ticking);
      this.ticking = undefined;
    }
  }

  /** Each drive on its way, one step on. */
  private move(): void {
    const wrong = localStorage.getItem(TRY_KEY);
    const holds = wrong === 'signal' || wrong === 'busy' || wrong === 'too-old' ? wrong : null;
    const { address } = this.setting();
    for (const [file, g] of Object.entries(this.goings())) {
      if (g.state !== 'waiting' && g.state !== 'sending') continue;
      if (holds) {
        if (g.why !== holds) this.note(file, { state: 'waiting', why: holds, id: g.id });
      } else if (wrong === 'refused' || wrong === 'unopened') {
        this.note(file, { state: wrong, id: g.id });
      } else if (address ? !this.uploading.has(file) : g.state === 'waiting') {
        this.note(file, { state: 'sending', since: Date.now(), id: g.id });
        if (address) void this.upload(address, file, g.id);
      } else if (!address && Date.now() - (g.since ?? 0) >= SENDS_IN_MS) {
        this.note(file, { state: 'sent', id: g.id });
      }
    }
    this.look();
  }

  /** A recording with no samples, put up as the phone's is. */
  private async upload(address: string, file: string, id = file.replace(/\.csv$/, '')): Promise<void> {
    this.uploading.add(file);
    let then: Going;
    try {
      const text = '# vibration-buttometer recording\n# format=1\nt,ax,ay,az,speed,speed_acc\n';
      const body = await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
      const { status } = await fetch(`${address.replace(/\/$/, '')}/v1/drives/${id}?keep=${this.setting().keep ? 'yes' : 'no'}`, { method: 'PUT', body, headers: { 'content-type': 'application/gzip' } });
      then = status === 202 ? { state: 'sent' } : status === 410 ? { state: 'waiting', why: 'too-old' } : status === 429 || status >= 500 ? { state: 'waiting', why: 'busy' } : { state: 'refused' };
    } catch {
      then = { state: 'waiting', why: 'signal' };
    }
    // Not one deleted meanwhile.
    if (this.goings()[file]) this.note(file, { ...then, id });
    // One that waits is left alone for a moment, not tried at every look.
    if (then.state === 'waiting') await new Promise((done) => setTimeout(done, SENDS_IN_MS));
    this.uploading.delete(file);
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
