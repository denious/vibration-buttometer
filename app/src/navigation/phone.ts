/**
 * A device that isn't there, for the walk through the app (walk.ts): its storage, its recorder, its Back button, what
 * opens outside the app, and the server at the other end. Each `Circumstances` is one device on one day, and it
 * answers the same way every time, so a walk can be done again press by press.
 */
import type { DriveSending, RecorderPlugin, RecorderStatus } from '@buttometer/recorder';
import { type DriveAnswer, RESULTS_VERSION, type Results } from '@buttometer/format';

import noRatio from '../../../fixtures/answers/no-ratio.json';
import pickup from '../../../fixtures/answers/pickup.json';
import twoSizes from '../../../fixtures/answers/two-sizes.json';
import { type Drive, Drives, DRIVES_KEY, OLD_DRIVES_KEY, OLD_NOTES_KEY, resultOf } from '../drives.ts';
import type { Vehicle } from '../form.ts';
import { FIRST_LAUNCH_KEY, type Kept, keptText, OLD_RESULTS_KEY, OPENING_KEY, READY_KEY } from '../kept.ts';
import { Reader } from '../reader.ts';
import type { Server } from '../server.ts';
import { GARAGE_KEY, type KeyStore } from '../vehicles.ts';
import { type Does, finished, Native, refusal } from './native.ts';

/** A recording already on the device, by what its row says of it, or by the vehicle and what its drive read as. */
export type Row = 'opened' | 'new' | 'gps' | 'short' | 'vehicle' | 'not read' | 'not opened' | 'not sent' | 'two sizes' | 'no ratio' | 'no ratio, its vehicle removed';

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
  /** The app has just been updated from one that kept its drives and results elsewhere, and hasn't its own list yet. */
  updated?: boolean;
  /** A recording is under way when the app opens. */
  recording?: boolean;
  /** Location: allowed already, allowed when the device asks, or refused then, for good or but for an approximate one. */
  location?: 'allowed' | 'asked' | 'refused' | 'approximate';
  /** What fails: a refusal in the recorder's own words where it has a code, a fault where it has none. */
  fails?: Partial<Record<'start' | 'stop' | 'list' | 'result' | 'deleteDrive', { code?: string; message: string }>>;
  /** The device has no room left for what the app keeps. */
  full?: boolean;
  noBrowser?: boolean;
  noMail?: boolean;
  /** A screen fails to draw. */
  breaks?: boolean;
  /** What the server does with a drive. */
  server?: 'reads it' | 'no signal' | 'busy' | 'app too old' | 'still reading' | 'upload under way' | 'reading' | 'fails';
  /** What becomes of a recording about to be sent. */
  file?: 'damaged' | 'gone';
  /** Only the drives differ here, so the walk leaves the vehicles, the settings, Instructions and a new recording to the other devices. */
  drivesOnly?: boolean;
}

/** Where the walk's clock stands. */
export const TODAY = Date.UTC(2026, 11, 18, 15, 30);

const unread = (unreadable: 'gps' | 'short' | 'vehicle'): Kept => ({ shape: RESULTS_VERSION, results: { unreadable } });
const answered = (a: { shape: number; results: object }): Kept => ({ shape: a.shape, results: a.results as Results });
const READ = answered(pickup);

const KEPT: Partial<Record<Row, Kept>> = {
  opened: READ, new: READ, gps: unread('gps'), short: unread('short'), vehicle: unread('vehicle'),
  'two sizes': answered(twoSizes), 'no ratio': answered(noRatio), 'no ratio, its vehicle removed': answered(noRatio),
};
/** A drive with no result yet: what the app has written down of it, and what the recorder says of its sending. */
const ON_ITS_WAY: Partial<Record<Row, { drive: Pick<Drive, 'state' | 'refused' | 'unopened'>; sending: DriveSending['state'] }>> = {
  // The server had it, and couldn't read it.
  'not read': { drive: { state: 'to-send', refused: true }, sending: 'sent' },
  'not opened': { drive: { state: 'to-send', unopened: true }, sending: 'unopened' },
  'not sent': { drive: { state: 'to-send' }, sending: 'waiting' },
};
const SENDS: Partial<Record<NonNullable<Circumstances['server']>, Does>> = { 'no signal': 'signal', busy: 'busy', 'app too old': 'too-old', 'upload under way': 'holds' };

const VEHICLES: readonly Vehicle[] = [
  { id: 'a', name: '2004 Chevy Silverado', layout: 'rear', power: 'gas', driveshaft: true, halfShafts: 'none', tire: '245/75R16', tireRear: null, axle: 3.73, cylinders: 8, usedAt: TODAY - 1000, lastSpot: 'rail' },
  { id: 'b', name: '2016 Nissan Rogue', layout: 'awd', power: 'gas', driveshaft: true, halfShafts: 'both', tire: '225/65R17', tireRear: null, axle: null, cylinders: 4, usedAt: TODAY - 2000 },
];

/** A drive's ID, and so its file's name, is 32 hex digits. */
const fileOf = (n: number) => `${n.toString(16).padStart(32, '0')}.csv`;

export class Device {
  readonly is: Circumstances;
  readonly storage: KeyStore;
  /** What sends the drives and keeps the results. */
  private readonly native = new Native();
  readonly recorder: Omit<RecorderPlugin, 'measureRate' | 'addNote'>;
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
  /** Whether the app may have location now. */
  allowed: boolean;
  private made = 100;
  /** The looks at whether location is allowed: a phone answers them one behind the other, while the app goes on. */
  private checks: Promise<void> = Promise.resolve();

  constructor(is: Circumstances) {
    this.is = is;
    this.allowed = (is.location ?? 'allowed') === 'allowed';
    const { native } = this;
    native.does = is.file === 'damaged' ? 'unopened' : ((is.server && SENDS[is.server]) ?? 'sends');
    const drives: [string, Drive][] = (is.rows ?? []).map((row, i) => {
      const file = fileOf(i + 1);
      const kept = KEPT[row];
      const way = ON_ITS_WAY[row];
      // A recording goes once its result is in the app's own files; an app from before that kept both.
      if (kept && !is.updated) native.results.set(file, keptText(kept));
      else if (is.file !== 'gone') native.recordings.push(finished(file));
      if (way && is.file !== 'gone') native.sending.set(file, { file, state: way.sending });
      const on = row === 'no ratio, its vehicle removed' ? { vehicle: '1998 Jeep Cherokee', vehicleId: 'gone' } : { vehicle: VEHICLES[0].name, vehicleId: VEHICLES[0].id };
      return [file, { id: file.slice(0, -4), ...on, startedAt: TODAY - (i + 1) * 86_400_000, seconds: 900, stopped: 'stop', state: 'to-send', ...way?.drive, ...(kept ? resultOf(kept) : {}), ...(row === 'new' ? { isNew: true } : {}) }];
    });
    if (is.recording) {
      this.under = fileOf(99);
      drives.push([this.under, { id: this.under.slice(0, -4), vehicle: VEHICLES[0].name, vehicleId: VEHICLES[0].id, startedAt: TODAY - 900_000, state: 'recording' }]);
    }
    const kept = new Map<string, string>();
    const keep = (key: string, value: unknown) => kept.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    if (is.opened === 'before') keep(FIRST_LAUNCH_KEY, 'done');
    else if (is.opened !== 'never') keep(OPENING_KEY, 'understood');
    if (is.noGetReady) keep(READY_KEY, 'off');
    keep(GARAGE_KEY, { vehicles: VEHICLES.slice(0, is.vehicles ?? 0).map((v, i) => (is.lacks && !i ? { ...v, tire: null } : v)), chosen: null });
    if (is.updated) {
      keep(OLD_NOTES_KEY, Object.fromEntries(drives.map(([file, { vehicle, vehicleId, startedAt }]) => [file, { vehicle, vehicleId, startedAt }])));
      keep(OLD_DRIVES_KEY, Object.fromEntries(drives.map(([file, { id, state, isNew }]) => [file, { id, state, isNew, keep: true }])));
      keep(OLD_RESULTS_KEY, Object.fromEntries(drives.flatMap(([file], i) => (KEPT[is.rows![i]] ? [[file, KEPT[is.rows![i]]]] : []))));
    } else keep(DRIVES_KEY, { listed: true, drives: Object.fromEntries(drives) });
    this.storage = {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => {
        if (key === GARAGE_KEY) this.did.push('keeps the vehicles');
        if (is.full && key === GARAGE_KEY) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        kept.set(key, value);
      },
      removeItem: (key) => void kept.delete(key),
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
        if (is.file !== 'gone') native.ended(this.under);
        this.under = null;
        this.mayFail('stop');
        return this.status();
      }),
      status: () => Promise.resolve(this.status()),
      list: () => this.answer('lists the recordings', async () => {
        this.mayFail('list');
        const running = this.under ? [{ file: this.under, bytes: 0, recording: true }] : [];
        const { recordings, folder } = await native.list();
        return { recordings: [...running, ...recordings], folder };
      }),
      deleteDrive: (which) => this.answer('deletes a drive', () => {
        this.mayFail('deleteDrive');
        return native.deleteDrive(which);
      }),
      // What the app asks by itself isn't written down, as its status isn't.
      setSending: (told) => this.wait(native.setSending(told)),
      send: (which) => this.wait(native.send(which)),
      sendings: () => this.wait(native.sendings()),
      addListener: (event, listener) => this.wait(native.addListener(event, listener)),
      keepResult: (kept) => this.wait(native.keepResult(kept)),
      result: async (which) => {
        this.mayFail('result');
        return this.wait(native.result(which));
      },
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
    this.reader = new Reader({ drives: new Drives(this.storage), store: this.storage, recorder: this.recorder, server: this.server(), address: 'https://drives.example', now: () => TODAY });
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

  private server(): Server {
    const does = this.is.server ?? 'reads it';
    return {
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
