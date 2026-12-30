/**
 * A device that isn't there, for the walk through the app (walk.ts): its storage, its recorder, its Back button, what
 * opens outside the app, and the server at the other end. Each `Circumstances` is one device on one day, and it
 * answers the same way every time, so a walk can be done again press by press.
 */
import type { RecorderPlugin, RecorderStatus, RecordingEntry } from '@buttometer/recorder';
import { type DriveAnswer, RESULTS_VERSION, type Results } from '@buttometer/format';

import noRatio from '../../../fixtures/answers/no-ratio.json';
import pickup from '../../../fixtures/answers/pickup.json';
import twoSizes from '../../../fixtures/answers/two-sizes.json';
import { type Drive, DRIVES_KEY } from '../drives.ts';
import type { Vehicle } from '../form.ts';
import { FIRST_LAUNCH_KEY, OPENING_KEY, READY_KEY, RESULTS_KEY } from '../kept.ts';
import { Reader } from '../reader.ts';
import { Refused, type Server } from '../server.ts';
import { GARAGE_KEY, type KeyStore, RECORDINGS_KEY } from '../vehicles.ts';

/** A recording already on the device, by what its row says of it, or by the vehicle and what its drive read as. */
export type Row = 'opened' | 'new' | 'five stars' | 'gps' | 'short' | 'vehicle' | 'not read' | 'not opened' | 'not sent' | 'two sizes' | 'no ratio' | 'no ratio, its vehicle removed';

export interface Circumstances {
  /** What is so on this device, as a failing walk names it. */
  name: string;
  /** How far the first open got: never opened, opened before the app had the page to understand, or done with. */
  opened?: 'never' | 'before' | 'done';
  /** Get ready doesn't come before each recording. */
  noGetReady?: boolean;
  vehicles?: number;
  /** The first vehicle was saved before a tire size was required. */
  lacks?: boolean;
  rows?: readonly Row[];
  /** A recording is under way when the app opens. */
  recording?: boolean;
  /** Location: allowed already, allowed when the device asks, or refused then, for good or but for an approximate one. */
  location?: 'allowed' | 'asked' | 'refused' | 'approximate';
  /** What fails: a refusal in the recorder's own words where it has a code, a fault where it has none. */
  fails?: Partial<Record<'start' | 'stop' | 'list' | 'deleteRecording', { code?: string; message: string }>>;
  /** The device has no room left for what the app keeps. */
  full?: boolean;
  noBrowser?: boolean;
  noMail?: boolean;
  /** A screen fails to draw. */
  breaks?: boolean;
  /** What the server does with a drive. */
  server?: 'reads it' | 'no signal' | 'busy' | 'app too old' | 'still reading' | 'upload under way' | 'reading' | 'fails';
  /** What becomes of a recording about to be sent. */
  text?: 'damaged' | 'gone';
  /** Only the drives differ here, so the walk leaves the vehicles, the settings, Instructions and a new recording to the other devices. */
  drivesOnly?: boolean;
}

/** Where the walk's clock stands. */
export const TODAY = Date.UTC(2026, 11, 18, 15, 30);

const READ = { shape: pickup.shape, results: pickup.results as unknown as Results };
const FIVE = { shape: pickup.shape, results: { ...pickup.results, answers: pickup.results.answers.filter((a) => a.stars === 5) } as unknown as Results };
const unread = (unreadable: 'gps' | 'short' | 'vehicle') => ({ shape: RESULTS_VERSION, results: { unreadable } as Results });

const answered = (a: { shape: number; results: object }) => ({ shape: a.shape, results: a.results as Results });

const KEPT: Partial<Record<Row, { shape: number; results: Results }>> = {
  opened: READ, new: READ, 'five stars': FIVE, gps: unread('gps'), short: unread('short'), vehicle: unread('vehicle'),
  'two sizes': answered(twoSizes), 'no ratio': answered(noRatio), 'no ratio, its vehicle removed': answered(noRatio),
};
const DRIVE: Record<Row, Omit<Drive, 'id' | 'keep'>> = {
  'two sizes': { state: 'in' },
  'no ratio': { state: 'in' },
  'no ratio, its vehicle removed': { state: 'in' },
  opened: { state: 'in' },
  new: { state: 'in', isNew: true },
  'five stars': { state: 'in' },
  gps: { state: 'in' },
  short: { state: 'in' },
  vehicle: { state: 'in' },
  'not read': { state: 'to-send', refused: true },
  'not opened': { state: 'to-send', unopened: true },
  'not sent': { state: 'to-send' },
};

const VEHICLES: readonly Vehicle[] = [
  { id: 'a', name: '2004 Chevy Silverado', layout: 'rear', power: 'gas', driveshaft: true, halfShafts: 'none', tire: '245/75R16', tireRear: null, axle: 3.73, cylinders: 8, usedAt: TODAY - 1000, lastSpot: 'rail' },
  { id: 'b', name: '2016 Nissan Rogue', layout: 'awd', power: 'gas', driveshaft: true, halfShafts: 'both', tire: '225/65R17', tireRear: null, axle: null, cylinders: 4, usedAt: TODAY - 2000 },
];

const RECORDING = '# vibration-buttometer recording\n# format=1\nt,ax,ay,az,speed,speed_acc\n';

/** A drive's ID, and so its file's name, is 32 hex digits. */
const fileOf = (n: number) => `${n.toString(16).padStart(32, '0')}.csv`;

const finished = (file: string): RecordingEntry => ({ file, bytes: 1, recording: false, samples: 1, gps: 1, seconds: 900, rateHz: 400, gaps: 0, gapSeconds: 0, stopped: 'stop' });

export class Device {
  readonly is: Circumstances;
  readonly storage: KeyStore;
  readonly recorder: Pick<RecorderPlugin, 'start' | 'stop' | 'status' | 'list' | 'deleteRecording' | 'checkPermissions' | 'askLocation' | 'openOutside'>;
  readonly reader: Reader;
  /** What the app has asked of the device, in order. Its status isn't here: the app asks for that by itself. */
  readonly did: string[] = [];
  /** How many times the walk has typed a name, so that no two are alike. */
  touches = 0;
  /** Calls still to be answered, and those that never will be. */
  pending = 0;
  held = 0;
  /** Who listens to the system's events: Back, and the app coming to the front. */
  readonly listeners = new Map<string, Set<() => void>>();
  private under: string | null = null;
  private entries: RecordingEntry[];
  /** Whether the app may have location now. */
  allowed: boolean;
  private made = 100;
  /** The looks at whether location is allowed: a phone answers them one behind the other, while the app goes on. */
  private checks: Promise<void> = Promise.resolve();

  constructor(is: Circumstances) {
    this.is = is;
    this.allowed = (is.location ?? 'allowed') === 'allowed';
    const rows = (is.rows ?? []).map((row, i) => ({ row, file: fileOf(i + 1), startedAt: TODAY - (i + 1) * 86_400_000 }));
    this.entries = rows.map((r) => finished(r.file));
    if (is.recording) {
      this.under = fileOf(99);
      rows.push({ row: 'not sent', file: this.under, startedAt: TODAY - 900_000 });
    }
    const kept = new Map<string, string>();
    const keep = (key: string, value: unknown) => kept.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    if (is.opened === 'before') keep(FIRST_LAUNCH_KEY, 'done');
    else if (is.opened !== 'never') keep(OPENING_KEY, 'understood');
    if (is.noGetReady) keep(READY_KEY, 'off');
    keep(GARAGE_KEY, { vehicles: VEHICLES.slice(0, is.vehicles ?? 0).map((v, i) => (is.lacks && !i ? { ...v, tire: null } : v)), chosen: null });
    const onVehicle = (row: Row) => (row === 'no ratio, its vehicle removed' ? { vehicle: '1998 Jeep Cherokee', vehicleId: 'gone' } : { vehicle: VEHICLES[0].name, vehicleId: VEHICLES[0].id });
    keep(RECORDINGS_KEY, Object.fromEntries(rows.map((r) => [r.file, { ...onVehicle(r.row), startedAt: r.startedAt }])));
    keep(DRIVES_KEY, Object.fromEntries(rows.map((r) => [r.file, { id: r.file.slice(0, -4), keep: true, ...DRIVE[r.row] }])));
    keep(RESULTS_KEY, Object.fromEntries(rows.flatMap((r) => (KEPT[r.row] ? [[r.file, KEPT[r.row]]] : []))));
    this.storage = {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => {
        if (key === GARAGE_KEY) this.did.push('keeps the vehicles');
        if (is.full && key === GARAGE_KEY) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        kept.set(key, value);
      },
    };
    this.recorder = {
      start: () => this.answer('starts recording', () => {
        this.allowed ||= is.location === 'asked';
        if (!this.allowed) throw refusal({ code: 'LOCATION_DENIED', message: 'Location isn’t allowed.' });
        this.mayFail('start');
        this.under = fileOf(this.made++);
        return { file: this.under };
      }),
      stop: () => this.answer('stops recording', () => {
        const how = is.fails?.stop;
        if (how && how.code !== 'NOT_RECORDING') throw refusal(how);
        if (!this.under) throw refusal({ code: 'NOT_RECORDING', message: 'Nothing is recording.' });
        this.entries = [finished(this.under), ...this.entries];
        this.under = null;
        this.mayFail('stop');
        return this.status();
      }),
      status: () => Promise.resolve(this.status()),
      list: () => this.answer('lists the recordings', () => {
        this.mayFail('list');
        const running = this.under ? [{ file: this.under, bytes: 0, recording: true }] : [];
        return { recordings: [...running, ...this.entries], folder: '' };
      }),
      deleteRecording: ({ file }) => this.answer('deletes a recording', () => {
        this.mayFail('deleteRecording');
        this.entries = this.entries.filter((r) => r.file !== file);
      }),
      checkPermissions: () => {
        const turn = (this.checks = this.checks.then(() => new Promise<void>((done) => setImmediate(done))));
        return this.answer('checks for location', () => turn.then(() => ({ location: this.allowed ? 'granted' : 'prompt' })));
      },
      askLocation: () => this.answer('asks for location', () => {
        this.allowed ||= is.location === 'asked';
        return { location: this.allowed ? ('granted' as const) : is.location === 'approximate' ? ('approximate' as const) : ('denied' as const) };
      }),
      openOutside: ({ url }) => {
        const opened = !(url.startsWith('mailto:') ? is.noMail : is.noBrowser);
        return this.answer(`${opened ? 'opens' : 'has nothing to open'} ${url}`, () => ({ opened }));
      },
    };
    this.reader = new Reader({ store: this.storage, server: this.server(), text: () => this.text(), now: () => TODAY });
    for (const call of ['read', 'catchUp'] as const) {
      const real = this.reader[call].bind(this.reader) as (x: never) => Promise<unknown>;
      Object.assign(this.reader, { [call]: (x: never) => this.wait(real(x)) });
    }
  }

  /** The system's Back. Where nothing listens, Android's own answer for a page with nowhere to go back to: nothing. */
  fire(event: 'backButton' | 'resume'): void {
    for (const told of this.listeners.get(event) ?? []) told();
  }

  listen(event: string, told: () => void): { remove(): Promise<void> } {
    const all = this.listeners.get(event) ?? new Set();
    this.listeners.set(event, all.add(told));
    return { remove: async () => void all.delete(told) };
  }

  private async answer<T>(asked: string, how: () => T | Promise<T>): Promise<T> {
    this.did.push(asked);
    return this.wait(Promise.resolve().then(how));
  }

  private async wait<T>(p: Promise<T>): Promise<T> {
    this.pending++;
    try {
      return await p;
    } finally {
      this.pending--;
    }
  }

  /** A call that isn't answered while anybody looks. */
  private hold<T>(): Promise<T> {
    this.held++;
    return new Promise(() => undefined);
  }

  private mayFail(call: keyof NonNullable<Circumstances['fails']>): void {
    const how = this.is.fails?.[call];
    if (how) throw refusal(how);
  }

  private status(): RecorderStatus {
    const recording = this.under !== null;
    return {
      recording, file: this.under ?? '', seconds: recording ? 60 : 900, samples: 1, rateHz: 400, gaps: 0, gapSeconds: 0, gpsFixes: 1, gpsFresh: true,
      speed: 20, speedAcc: 0.4, error: null, stopped: recording ? null : 'stop', locationOn: true, limitSeconds: 3600,
    };
  }

  private async text(): Promise<string> {
    if (this.is.text === 'gone') throw refusal({ code: 'NO_RECORDING', message: 'That recording is already gone from this device.' });
    if (this.is.text === 'damaged') throw new Error('The file couldn’t be opened.');
    return RECORDING;
  }

  private server(): Server {
    const does = this.is.server ?? 'reads it';
    return {
      send: (_id, _recording, _keep, share) => {
        if (does === 'no signal') return Promise.reject(new TypeError('No signal'));
        if (does === 'busy') return Promise.reject(new Refused('later'));
        if (does === 'app too old') return Promise.reject(new Refused('app-too-old'));
        if (does !== 'upload under way') return Promise.resolve();
        share?.(0.4);
        return this.hold();
      },
      ask: (): Promise<DriveAnswer> => {
        if (does === 'reading') return this.hold();
        if (does === 'still reading') return Promise.resolve({ state: 'reading' });
        if (does === 'fails') return Promise.resolve({ state: 'failed' });
        return Promise.resolve({ state: 'read', readBy: '', ...READ });
      },
      forget: () => Promise.resolve(),
    };
  }
}

function refusal({ code, message }: { code?: string; message: string }): Error {
  return Object.assign(new Error(message), code ? { code } : {});
}
