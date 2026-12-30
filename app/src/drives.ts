/**
 * The app's own list of drives: of each, a small record with all that its row shows and where it has got to on its
 * way to being read. It is in the web view's storage, read before the first frame, so the rows stand at once; what
 * the recorder says then corrects it. A row lives on after its recording is gone, until it is deleted.
 *
 * While the app runs the list is held here, and it is written whole at each change. So a device with no room for one
 * write, or an app killed before it, loses little: the next write holds it too, and at the next open the recorder
 * says how the drive ended, whether it was sent, and what its result is.
 */
import { DRIVE_ID, type Unreadable } from '@buttometer/format';
import type { RecordingEntry } from '@buttometer/recorder';

import { isDrawn, type Kept, OldResults } from './kept.ts';
import type { ListRow } from './screen.ts';
import type { KeyStore } from './vehicles.ts';
import { type Live, wayOf } from './way.ts';

export const DRIVES_KEY = 'buttometer.list';
/** An app before 0.12.0 kept the same in two places: what it noted at a recording's start, and how its drive went. */
export const OLD_NOTES_KEY = 'buttometer.recordings';
export const OLD_DRIVES_KEY = 'buttometer.drives';

export interface Drive extends Pick<RecordingEntry, 'seconds' | 'cutOff' | 'stopped' | 'failure'> {
  /** The drive's ID on the server: the recording's own random name. It belongs to this drive alone. */
  id: string;
  /** The vehicle's name when the recording started, and when that was, ms: never written into the recording itself. */
  vehicle: string;
  startedAt: number;
  /** The vehicle's own ID, which its name can change under; none on a drive from before 0.11.1. */
  vehicleId?: string;
  /** Being recorded; ended, and to go to the server; there; or its result kept on the phone. */
  state: 'recording' | 'to-send' | 'sent' | 'in';
  /** Of its result, once that is kept: its shape, and why the drive can't be read, where it can't. */
  shape?: number;
  unreadable?: Unreadable;
  /** The phone has what it came for, and the server hasn't been told yet. */
  forget?: boolean;
  /** The server won't take it, or couldn't read it: not sent again by itself, only when its row is tapped. */
  refused?: boolean;
  /** Its recording couldn't be opened to be sent (design blocker B48): tried again only when its row is tapped. */
  unopened?: boolean;
  /** Its result came in and hasn't been opened yet, which its row says (design blocker B40). */
  isNew?: boolean;
}

/** What a kept result leaves on its drive's record. */
export function resultOf({ shape, results }: Kept): Pick<Drive, 'state' | 'shape' | 'unreadable' | 'refused' | 'unopened'> {
  return { state: 'in', shape, unreadable: 'unreadable' in results ? results.unreadable : undefined, refused: false, unopened: false };
}

const nameOf = (file: string) => file.replace(/\.csv$/, '');

/** Whether a recording's name is its drive's ID. One from before names were that long has an ID of its own. */
export function isNamedById(file: string): boolean {
  return DRIVE_ID.test(nameOf(file));
}

/** A drive's ID on the server: its file's name, or where that isn't one, 128 random bits of its own. */
function idFor(file: string): string {
  return isNamedById(file) ? nameOf(file) : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** What is saved under a key, an object by file; none where it doesn't read. */
function saved(store: KeyStore, key: string): Record<string, unknown> {
  try {
    const v = JSON.parse(store.getItem(key) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** A record with all a row can't do without. */
function isDrive(v: unknown): v is Drive {
  const d = v as Partial<Drive> | null;
  return !!d && typeof d === 'object' && typeof d.id === 'string' && typeof d.vehicle === 'string' && typeof d.startedAt === 'number' && typeof d.state === 'string';
}

/** The drives as an app before 0.12.0 left them. One it noted no vehicle for stays unlisted, as it was there (B11). */
function fromBefore(store: KeyStore): [string, Drive][] {
  const before = saved(store, OLD_DRIVES_KEY) as Record<string, Partial<Drive> | undefined>;
  const results = new OldResults(store);
  return Object.entries(saved(store, OLD_NOTES_KEY)).flatMap(([file, noted]) => {
    const { vehicle, startedAt, vehicleId } = (noted ?? {}) as Partial<Drive>;
    const was = before[file];
    const kept = results.get(file);
    const drive = {
      id: was?.id && DRIVE_ID.test(was.id) ? was.id : idFor(file), vehicle, startedAt, vehicleId,
      state: was?.state ?? 'to-send', shape: results.shape(file),
      forget: was?.forget, refused: was?.refused, unopened: was?.unopened, isNew: was?.isNew,
      ...(kept ? resultOf(kept) : {}),
    };
    return isDrive(drive) && drive.vehicle ? [[file, drive]] : [];
  });
}

export class Drives {
  private readonly store: KeyStore;
  private readonly all: Map<string, Drive>;
  private watcher: (() => void) | null = null;
  /** Whether the list is known: not on the first open after an app before 0.12.0, until the recorder has said its own. */
  known: boolean;

  constructor(store: KeyStore) {
    this.store = store;
    const { listed, drives } = saved(store, DRIVES_KEY) as { listed?: boolean; drives?: Record<string, unknown> };
    const had = drives && typeof drives === 'object' ? Object.entries(drives).filter((e): e is [string, Drive] => isDrive(e[1])) : fromBefore(store);
    this.all = new Map(had);
    this.known = listed ?? !had.length;
  }

  /** Is told of every change. One watcher: the reader. */
  watch(watcher: () => void): void {
    this.watcher = watcher;
  }

  get(file: string): Drive | undefined {
    return this.all.get(file);
  }

  /** Every drive, the last recorded first. */
  files(): string[] {
    return [...this.all].sort(([, a], [, b]) => b.startedAt - a.startedAt).map(([file]) => file);
  }

  /** The list as it is drawn, with where each drive has got to (B40): what is kept of it, and what is under way. */
  rows(live: ReadonlyMap<string, Live>): ListRow[] {
    return this.files().map((file) => {
      const d = this.all.get(file)!;
      const { vehicle, startedAt, seconds, cutOff, stopped, failure } = d;
      const recording = d.state === 'recording';
      return { file, recording, vehicle, startedAt, seconds, cutOff, stopped, failure, ...(recording ? {} : { way: wayOf(d, live.get(file)) }) };
    });
  }

  /** A recording has started, on this vehicle (design blocker B7). */
  add(file: string, vehicle: { id: string; name: string }, startedAt: number): void {
    this.all.set(file, { id: idFor(file), vehicle: vehicle.name, vehicleId: vehicle.id, startedAt, state: 'recording' });
    this.save();
  }

  /** Something new about a drive. Nothing comes of it for one that has been deleted meanwhile. */
  change(file: string, change: Partial<Drive>): void {
    const was = this.all.get(file);
    if (!was || (Object.keys(change) as (keyof Drive)[]).every((k) => was[k] === change[k])) return;
    this.all.set(file, { ...was, ...change });
    this.save();
  }

  drop(file: string): void {
    if (this.all.delete(file)) this.save();
  }

  /**
   * The recorder's own list: how each recording ended, and which one is under way. `asked` names the drives there
   * were when it was asked for: a recording started since isn't in it, and isn't touched.
   */
  correct(recordings: readonly RecordingEntry[], asked: readonly string[]): void {
    const said = new Map(recordings.map((r) => [r.file, r]));
    for (const file of asked) {
      const [d, r] = [this.all.get(file), said.get(file)];
      if (!d) continue;
      if (r?.recording) this.all.set(file, { ...d, state: 'recording' });
      else this.all.set(file, { ...d, ...(r ? { seconds: r.seconds, cutOff: r.cutOff, stopped: r.stopped, failure: r.failure } : {}), state: d.state === 'recording' ? 'to-send' : d.state });
    }
    this.known = true;
    this.save();
  }

  /** Whether its result is kept and the app draws it. */
  isRead(file: string): boolean {
    const d = this.all.get(file);
    return d?.state === 'in' && isDrawn(d.shape);
  }

  private save(): void {
    try {
      const text = JSON.stringify({ listed: this.known, drives: Object.fromEntries(this.all) });
      if (text !== this.store.getItem(DRIVES_KEY)) this.store.setItem(DRIVES_KEY, text);
      // What an app before 0.12.0 kept is all in it now.
      for (const key of [OLD_NOTES_KEY, OLD_DRIVES_KEY]) this.store.removeItem(key);
    } catch (e) {
      console.error(e); // the next change writes it all again
    }
    this.watcher?.();
  }
}
