import { type DriveAnswer, RESULTS_VERSION, type Results } from '@buttometer/format';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Drive, Drives, DRIVES_KEY, OLD_DRIVES_KEY, OLD_NOTES_KEY } from './drives.ts';
import { keptText, OLD_RESULTS_KEY, OLDEST_DRAWN } from './kept.ts';
import { finished, Native } from './navigation/native.ts';
import { Reader, type ReaderParts, TRIES } from './reader.ts';
import { setKeep } from './sending.ts';
import { Refused, type Server } from './server.ts';
import type { KeyStore } from './vehicles.ts';
import type { Live } from './way.ts';

const ADDRESS = 'https://drives.example';
const ID = 'a0'.repeat(16);
const FILE = `${ID}.csv`;
const FILES = [FILE, `${'b1'.repeat(16)}.csv`, `${'c2'.repeat(16)}.csv`];
const VEHICLE = { id: 's', name: '2004 Chevy Silverado' };
const SHORT: Results = { unreadable: 'short' };
const READ: DriveAnswer = { state: 'read', shape: RESULTS_VERSION, readBy: '6.5', results: SHORT };
const KEPT = keptText({ shape: RESULTS_VERSION, results: SHORT });
const HOUR = 3_600_000;
const OFFLINE = () => new TypeError('Failed to fetch');

/** The web view's storage, which lives through a full close; the rest of the app does not. */
function storage(): KeyStore {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

/** A server that has read a drive once it has been asked for it `readsAfter` times. */
class FakeServer implements Server {
  readonly drives = new Map<string, { asked: number }>();
  /** Each request for an answer, and whether it could be held. */
  asks: boolean[] = [];
  readsAfter = 0;
  online = true;
  refuse: Refused | null = null;
  answer: DriveAnswer = READ;

  async ask(id: string, hold: boolean): Promise<DriveAnswer> {
    this.asks.push(hold);
    if (!this.online) throw OFFLINE();
    if (this.refuse) throw this.refuse;
    const d = this.drives.get(id);
    if (!d) throw new Refused('not-here');
    return d.asked++ < this.readsAfter ? { state: 'reading' } : this.answer;
  }

  async forget(id: string): Promise<void> {
    if (!this.online) throw OFFLINE();
    this.drives.delete(id);
  }
}

let store: KeyStore;
let native: Native;
let server: FakeServer;
let clock: number;

beforeEach(() => {
  store = storage();
  native = new Native();
  server = new FakeServer();
  native.arrives = (id) => void server.drives.set(id, { asked: 0 });
  clock = 1_000_000;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

/** The app opened afresh on the same phone, the one before it closed. */
function open(parts: Partial<ReaderParts> = {}): Reader {
  native.appClosed();
  const on = parts.store ?? store;
  return new Reader({ drives: new Drives(on), store: on, recorder: native, server, address: ADDRESS, now: () => clock, ...parts });
}

/** Everything that is on its way to somewhere has got there. */
const quiet = () => new Promise<void>((done) => setImmediate(done));

/** A look after the drives, as at every open and then now and again. */
async function round(r: Reader): Promise<void> {
  await r.look();
  await r.catchUp();
  await quiet();
}

/** Drives on the app's list, the first the last recorded, each with its recording on the phone. */
function had(change: Partial<Drive>, files: readonly string[] = [FILE]): void {
  const drives = Object.fromEntries(files.map((file, i) => [file, { id: file.slice(0, -4), vehicle: VEHICLE.name, startedAt: 1000 - i, state: 'to-send', ...change }]));
  store.setItem(DRIVES_KEY, JSON.stringify({ listed: true, drives }));
  native.recordings = files.map(finished);
}

/** Drives the native side has sent, whose answers the app hasn't had. */
function hadSent(files: readonly string[] = [FILE]): void {
  had({ state: 'sent' }, files);
  for (const file of files) {
    native.sending.set(file, { file, state: 'sent' });
    server.drives.set(file.slice(0, -4), { asked: 0 });
  }
}

/** What is under way, as it was last said. */
function following(r: Reader): (file: string) => Live | undefined {
  let live: ReadonlyMap<string, Live> = new Map();
  r.watch((l) => (live = l));
  return (file) => live.get(file);
}

const drive = (r: Reader, file = FILE) => r.drives.get(file);

describe('a drive from Stop to its result', () => {
  it('is sent by the recorder, asked for with requests the server holds, and its result kept in the app’s files', async () => {
    server.readsAfter = 1;
    const r = open();
    r.drives.add(FILE, VEHICLE, clock);
    native.ended(FILE);
    await r.look();
    await r.catchUp();
    await r.read(FILE);
    expect(native.sent).toEqual([{ id: ID, keep: true }]);
    expect(server.asks.slice(1)).toEqual([true]);
    expect([...native.results]).toEqual([[FILE, KEPT]]);
    expect(drive(r)).toMatchObject({ state: 'in', shape: RESULTS_VERSION, unreadable: 'short', isNew: true, forget: false, vehicle: VEHICLE.name });
    expect(await r.results(FILE)).toEqual(SHORT);
    // The server has let go of it, and the next open asks nothing.
    expect(server.drives.size).toBe(0);
    const asked = server.asks.length;
    await round(open());
    expect([native.sent.length, server.asks.length]).toEqual([1, asked]);
  });

  it('is asked about as soon as it has arrived, with no round of its own', async () => {
    native.does = 'signal';
    had({});
    const r = open();
    const live = following(r);
    await round(r);
    expect([drive(r)?.state, live(FILE)]).toEqual(['to-send', { state: 'waiting' }]);
    native.does = 'sends';
    native.go();
    await quiet();
    expect(server.asks).toEqual([false]);
    expect(drive(r)?.state).toBe('in');
  });

  it('on screen as it arrives, it is asked for with held requests', async () => {
    native.does = 'holds';
    had({});
    const r = open();
    await round(r);
    await r.read(FILE);
    expect(server.asks).toEqual([]);
    native.does = 'sends';
    native.go();
    await quiet();
    expect(server.asks).toEqual([true]);
    expect(drive(r)?.state).toBe('in');
  });

  it('goes on with the app closed: the next open asks, and sends nothing again', async () => {
    native.does = 'holds';
    had({});
    await round(open());
    native.appClosed();
    native.does = 'sends';
    native.go();
    server.readsAfter = 1;
    const r = open();
    const live = following(r);
    await round(r);
    expect([server.asks, live(FILE)]).toEqual([[false], { state: 'reading' }]);
    await round(open());
    expect([native.results.has(FILE), native.sent.length]).toEqual([true, 1]);
  });

  it('says how far it has got: sending, being read, and still being read after the tries', async () => {
    server.readsAfter = TRIES + 1;
    native.does = 'holds';
    had({});
    const r = open();
    const said: (Live | null)[] = [];
    r.watch((live) => {
      const now = live.get(FILE) ?? null;
      if (JSON.stringify(now) !== JSON.stringify(said.at(-1))) said.push(now);
    });
    await round(r);
    native.does = 'sends';
    native.go();
    await quiet();
    await r.read(FILE);
    expect(said).toEqual([null, { state: 'waiting' }, { state: 'sending', share: 0.4 }, { state: 'reading' }, { state: 'still' }]);
    expect(drive(r)?.state).toBe('sent');
    // Asked again, it goes on being still read, until its result takes the place of that.
    said.length = 0;
    await round(r);
    expect(said).toEqual([{ state: 'still' }, null]);
    expect(drive(r)).toMatchObject({ state: 'in', isNew: true });
  });

  it('with no signal once it is there, it is still being read', async () => {
    hadSent();
    server.online = false;
    const r = open();
    const live = following(r);
    await r.read(FILE);
    expect([drive(r)?.state, live(FILE)]).toEqual(['sent', { state: 'still' }]);
  });

  it('on screen and in a round at once, it is asked for once', async () => {
    hadSent();
    const r = open();
    await Promise.all([r.read(FILE), r.catchUp()]);
    await quiet();
    expect([server.asks.length, native.results.size]).toEqual([1, 1]);
  });

  it('under a name that isn’t an ID, it goes under its record’s own', async () => {
    const old = '1a2b3c4d.csv';
    had({ id: 'd4'.repeat(16) }, [old]);
    const r = open();
    await round(r);
    expect(native.sent.map((s) => s.id)).toEqual(['d4'.repeat(16)]);
    expect(drive(r, old)?.state).toBe('in');
  });
});

/**
 * The app closed at each step it takes on the phone or toward the server, before the step and after it. From then on
 * nothing it does reaches either.
 */
function mortal(at: number, after: boolean) {
  const life = { steps: 0, over: false };
  const never = () => new Promise<never>(() => undefined);
  const watched = <T extends object>(of: T, isStorage = false): T =>
    new Proxy(of, {
      get: (target, name) => {
        const call = Reflect.get(target, name) as (...given: unknown[]) => unknown;
        if (typeof call !== 'function') return call;
        return (...given: unknown[]) => {
          if (name === 'getItem') return call.apply(target, given);
          const lost = isStorage ? undefined : never();
          if (life.over) return lost;
          if (life.steps++ !== at) return call.apply(target, given);
          life.over = true;
          if (after) void call.apply(target, given);
          return lost;
        };
      },
    });
  return { life, parts: { store: watched(store, true), recorder: watched(native), server: watched(server) } };
}

describe('the app closed at any moment', () => {
  const from: Record<string, { before(): void; does(r: Reader): Promise<void>; files: string[]; sends: number }> = {
    'from Stop to a result': {
      before: () => {
        open().drives.add(FILE, VEHICLE, clock);
        native.ended(FILE);
      },
      does: async (r) => {
        await r.look();
        void r.catchUp();
        await r.read(FILE);
      },
      files: [FILE],
      sends: 1,
    },
    'at the first open after an app that kept it all in the web view’s storage': {
      before: () => {
        beforeTheUpdate();
      },
      does: round,
      files: FILES,
      sends: 1,
    },
  };

  it.each(Object.keys(from))('%s, the next open brings every drive its result, sent once', async (name) => {
    const { before, does, files, sends } = from[name];
    const start = () => {
      store = storage();
      native = new Native();
      server = new FakeServer();
      native.arrives = (id) => void server.drives.set(id, { asked: 0 });
      before();
    };
    start();
    const whole = mortal(Infinity, false);
    await does(open(whole.parts));
    await quiet();
    expect(whole.life.steps).toBeGreaterThan(10);
    for (let at = 0; at < whole.life.steps; at++) {
      for (const after of [false, true]) {
        start();
        const { parts, life } = mortal(at, after);
        void does(open(parts));
        await quiet();
        expect(life.over).toBe(true);
        const r = open();
        for (let rounds = 0; rounds < 3; rounds++) await round(r);
        const closed = `closed ${after ? 'after' : 'before'} step ${at}`;
        expect({ closed, read: r.drives.files().filter((f) => r.drives.isRead(f)), kept: [...native.results.keys()].sort() }).toEqual({ closed, read: files, kept: files });
        expect({ closed, sent: native.sent.length, there: server.drives.size, recordings: native.recordings }).toEqual({ closed, sent: sends, there: 0, recordings: [] });
        expect({ closed, left: [OLD_NOTES_KEY, OLD_DRIVES_KEY, OLD_RESULTS_KEY].map((key) => store.getItem(key)) }).toEqual({ closed, left: [null, null, null] });
      }
    }
  });
});

/** The phone as 0.11.2 left it: a drive whose result has been opened, one whose result hasn't and is still on the server, and one that waits. */
function beforeTheUpdate(): void {
  const notes = Object.fromEntries(FILES.map((file, i) => [file, { vehicle: VEHICLE.name, vehicleId: VEHICLE.id, startedAt: 1000 - i }]));
  const [opened, isNew, waits] = FILES;
  store.setItem(OLD_NOTES_KEY, JSON.stringify(notes));
  store.setItem(
    OLD_DRIVES_KEY,
    JSON.stringify({
      [opened]: { id: opened.slice(0, -4), state: 'in', keep: true, forget: false, isNew: false },
      [isNew]: { id: isNew.slice(0, -4), state: 'in', keep: true, forget: true, isNew: true },
      [waits]: { id: waits.slice(0, -4), state: 'to-send', keep: true },
    }),
  );
  store.setItem(OLD_RESULTS_KEY, JSON.stringify({ [opened]: { shape: 5, results: SHORT }, [isNew]: { shape: 5, results: SHORT } }));
  native.recordings = FILES.map(finished);
  server.drives.set(isNew.slice(0, -4), { asked: 1 });
}

describe('an update from 0.11.2', () => {
  it('moves what the web view’s storage held into the app’s files, and sends what waited', async () => {
    beforeTheUpdate();
    const r = open();
    expect(r.drives.known).toBe(false);
    await round(r);
    expect(r.drives.known).toBe(true);
    expect(FILES.map((file) => drive(r, file))).toMatchObject([{ state: 'in' }, { state: 'in', isNew: true, forget: false }, { state: 'in', isNew: true }]);
    expect(drive(r)?.isNew).toBeFalsy();
    expect(native.sent.map((s) => s.id)).toEqual([FILES[2].slice(0, -4)]);
    expect(JSON.parse(native.results.get(FILE)!)).toEqual({ shape: 5, results: SHORT });
    expect([OLD_NOTES_KEY, OLD_DRIVES_KEY, OLD_RESULTS_KEY].map((key) => store.getItem(key))).toEqual([null, null, null]);
  });

  it('keeps each result where it was until the app’s files have it, and draws it from there', async () => {
    beforeTheUpdate();
    native.full = true;
    const r = open();
    await round(r);
    expect(Object.keys(JSON.parse(store.getItem(OLD_RESULTS_KEY)!) as object)).toEqual(FILES.slice(0, 2));
    expect(native.recordings).toHaveLength(3);
    expect(await r.results(FILE)).toEqual(SHORT);
    native.full = false;
    const next = open();
    await round(next);
    expect([store.getItem(OLD_RESULTS_KEY), native.results.size]).toEqual([null, 3]);
    expect(await next.results(FILE)).toEqual(SHORT);
  });

  it('moves nothing until the recordings have been listed: a drive’s length is on its recording, which goes with the move', async () => {
    beforeTheUpdate();
    const list = vi.spyOn(native, 'list').mockRejectedValue(new Error('A fault'));
    const r = open();
    await expect(r.look()).rejects.toThrow('A fault');
    await r.catchUp();
    await quiet();
    expect([r.drives.known, Object.keys(JSON.parse(store.getItem(OLD_RESULTS_KEY)!) as object)]).toEqual([false, FILES.slice(0, 2)]);
    expect(await r.results(FILE)).toEqual(SHORT);
    list.mockRestore();
    await round(r);
    expect([store.getItem(OLD_RESULTS_KEY), drive(r)?.seconds]).toEqual([null, finished(FILE).seconds]);
    expect(finished(FILE).seconds).toBeGreaterThan(0);
  });

  it('lets go of the results of drives that were deleted', async () => {
    beforeTheUpdate();
    store.setItem(OLD_NOTES_KEY, JSON.stringify({ [FILES[1]]: { vehicle: VEHICLE.name, startedAt: 999 } }));
    const r = open();
    await round(r);
    expect([r.drives.files(), [...native.results.keys()], store.getItem(OLD_RESULTS_KEY)]).toEqual([[FILES[1]], [FILES[1]], null]);
  });
});

describe('the switch and the address', () => {
  it('are told to the recorder at every open and at each change, and the next upload goes by them', async () => {
    const r = open();
    await round(r);
    expect(native.told).toEqual({ address: ADDRESS, keep: true });
    setKeep(store, false);
    await r.tell();
    expect(native.told).toEqual({ address: ADDRESS, keep: false });
    r.drives.add(FILE, VEHICLE, clock);
    native.ended(FILE);
    await round(r);
    expect(native.sent).toEqual([{ id: ID, keep: false }]);
    native.told = null;
    await round(open());
    expect(native.told).toEqual({ address: ADDRESS, keep: false });
  });

  it('not told, they are told at the next round, and the drives are seen to meanwhile', async () => {
    hadSent();
    const real = native.setSending.bind(native);
    native.setSending = () => Promise.reject(new Error('Couldn’t write that down.'));
    const r = open();
    await round(r);
    expect([native.told, native.results.size]).toEqual([null, 1]);
    native.setSending = real;
    await round(r);
    expect(native.told).toEqual({ address: ADDRESS, keep: true });
  });

  it.each([['on', true], ['off', false]])('with the switch %s, the server is told once the result is kept, at the next open if it must', async (_, keep) => {
    setKeep(store, keep);
    had({});
    const forget = server.forget.bind(server);
    server.forget = () => Promise.reject(OFFLINE());
    const r = open();
    await round(r);
    expect(drive(r)).toMatchObject({ state: 'in', forget: true });
    server.forget = forget;
    const next = open();
    await round(next);
    expect([server.drives.size, drive(next)?.forget]).toEqual([0, false]);
  });
});

describe('what waits, or comes to nothing', () => {
  it.each([
    ['signal', { state: 'waiting' }],
    ['busy', { state: 'waiting', busy: true }],
    ['too-old', { state: 'too-old' }],
  ] as const)('sending that waits for %s says so on every row, asks nothing, and goes on by itself', async (does, says) => {
    native.does = does;
    had({}, FILES);
    const r = open();
    const live = following(r);
    await round(r);
    expect(FILES.map(live)).toEqual([says, says, says]);
    expect(server.asks).toEqual([]);
    native.does = 'sends';
    native.go();
    await quiet();
    expect(FILES.map((file) => drive(r, file)?.state)).toEqual(['in', 'in', 'in']);
  });

  it('what stops one answer stops the rest, with one request for them all', async () => {
    hadSent(FILES);
    const r = open();
    const live = following(r);
    server.online = false;
    await round(r);
    expect(server.asks).toHaveLength(1);
    server.online = true;
    server.refuse = new Refused('app-too-old');
    await round(r);
    expect(server.asks).toHaveLength(2);
    expect(FILES.map(live)).toEqual([{ state: 'too-old' }, { state: 'too-old' }, { state: 'too-old' }]);
    server.refuse = null;
    await round(r);
    expect(FILES.map((file) => drive(r, file)?.state)).toEqual(['in', 'in', 'in']);
    expect(FILES.map(live)).toEqual([undefined, undefined, undefined]);
  });

  it('a server that isn’t taking calls is left alone for as long as it says', async () => {
    hadSent();
    const r = open();
    const live = following(r);
    server.refuse = new Refused('later', 120);
    await round(r);
    expect(live(FILE)).toEqual({ state: 'still' });
    server.refuse = null;
    clock += 119_000;
    await round(r);
    expect(server.asks).toHaveLength(1);
    clock += 1_000;
    await round(r);
    expect(drive(r)?.state).toBe('in');
  });

  it('gone from the server after all, it goes again, though no more than once an hour', async () => {
    hadSent();
    server.drives.clear();
    const r = open();
    await round(r);
    expect([native.sent.length, drive(r)?.state]).toEqual([1, 'in']);

    hadSent([FILES[1]]);
    native.arrives = () => undefined;
    server.drives.clear();
    const losing = open();
    const live = following(losing);
    for (let rounds = 0; rounds < 4; rounds++) await round(losing);
    expect([native.sent.length, live(FILES[1])]).toEqual([2, { state: 'still' }]);
    clock += HOUR;
    await round(losing);
    expect(native.sent).toHaveLength(3);
  });

  it('one the server couldn’t read goes again only when its row is tapped', async () => {
    hadSent();
    server.answer = { state: 'failed' };
    const r = open();
    await round(r);
    expect(drive(r)).toMatchObject({ refused: true, forget: false });
    expect(server.drives.size).toBe(0);
    server.answer = READ;
    const next = open();
    await round(next);
    expect(native.sent).toEqual([]);
    await next.read(FILE);
    await quiet();
    expect([native.sent.length, drive(next)]).toMatchObject([1, { state: 'in', refused: false }]);
  });

  it('one tapped to go again waits where the server can’t be told first, or it would answer as it did', async () => {
    had({ refused: true, forget: true });
    native.sending.set(FILE, { file: FILE, state: 'sent' });
    server.drives.set(ID, { asked: 0 });
    server.online = false;
    const r = open();
    const live = following(r);
    await r.read(FILE);
    expect([native.sent, live(FILE), drive(r)?.refused]).toEqual([[], { state: 'waiting' }, false]);
    server.online = true;
    await round(open());
    expect([native.sent.length, native.results.size]).toEqual([1, 1]);
  });

  it.each(['refused', 'unopened'] as const)('one that ends as %s says so, holds up no other, and goes again only when its row is tapped', async (does) => {
    native.odd.set(FILE, does);
    had({}, FILES);
    const r = open();
    await round(r);
    expect(FILES.map((file) => drive(r, file))).toMatchObject([{ state: 'to-send', [does]: true }, { state: 'in' }, { state: 'in' }]);
    native.odd.clear();
    const next = open();
    await round(next);
    expect([native.sent.length, drive(next)]).toMatchObject([2, { [does]: true }]);
    await next.read(FILE);
    await quiet();
    expect(drive(next)).toMatchObject({ state: 'in', [does]: false });
  });

  it('one whose recording is gone, with no result, leaves the list', async () => {
    had({});
    native.recordings = [];
    const r = open();
    await round(r);
    expect(r.drives.files()).toEqual([]);
  });

  it('one whose recording went while it waited to go again is the list’s to say', async () => {
    had({ refused: true });
    native.recordings = [];
    const r = open();
    await expect(r.read(FILE)).rejects.toMatchObject({ code: 'NO_RECORDING' });
    expect(r.drives.files()).toEqual([]);
  });
});

describe('a result', () => {
  it('that can’t be kept isn’t lost: its drive stays as it was, here and at the server, and is tried again', async () => {
    hadSent();
    native.full = true;
    const r = open();
    const live = following(r);
    for (let rounds = 0; rounds < 2; rounds++) await round(r);
    expect([drive(r)?.state, live(FILE), server.drives.size, native.recordings.length]).toEqual(['sent', { state: 'still' }, 1, 1]);
    native.full = false;
    await round(r);
    expect([drive(r)?.state, live(FILE), server.drives.size]).toEqual(['in', undefined, 0]);
  });

  it('that doesn’t read back has its drive go again', async () => {
    had({ state: 'in', shape: RESULTS_VERSION });
    native.results.set(FILE, '{"shape":');
    const r = open();
    await round(r);
    expect(await r.results(FILE)).toBeNull();
    await quiet();
    expect([native.sent.length, await r.results(FILE)]).toEqual([1, SHORT]);
  });

  it('that doesn’t read back, its recording gone, leaves the list', async () => {
    had({ state: 'in', shape: RESULTS_VERSION });
    native.recordings = [];
    const r = open();
    await expect(r.results(FILE)).rejects.toMatchObject({ code: 'NO_RECORDING' });
    expect(r.drives.files()).toEqual([]);
  });

  it('comes in with the web view’s storage full, and the next open finds it', async () => {
    const r = open();
    r.drives.add(FILE, VEHICLE, clock);
    const set = store.setItem;
    store.setItem = () => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    };
    native.ended(FILE);
    await round(r);
    expect(drive(r)).toMatchObject({ state: 'in', isNew: true });
    store.setItem = set;
    const next = open();
    expect(drive(next)?.state).toBe('recording');
    await round(next);
    expect(drive(next)).toMatchObject({ state: 'in', isNew: true, vehicle: VEHICLE.name });
    expect(native.sent).toHaveLength(1);
  });
});

describe('deleting a drive', () => {
  it('is one act of the recorder’s, and its row goes with it', async () => {
    had({ state: 'in', shape: RESULTS_VERSION }, FILES);
    native.results.set(FILE, KEPT);
    const r = open();
    await r.delete(FILE);
    expect([r.drives.files(), native.results.size, native.recordings.length]).toEqual([FILES.slice(1), 0, 2]);
  });

  it('that fails leaves the row; one already gone takes it away and says so', async () => {
    had({ refused: true }, FILES);
    const real = native.deleteDrive.bind(native);
    native.deleteDrive = () => Promise.reject(Object.assign(new Error('Couldn’t delete the recording.'), { code: 'DELETE_FAILED' }));
    const r = open();
    await expect(r.delete(FILE)).rejects.toMatchObject({ code: 'DELETE_FAILED' });
    expect(r.drives.files()).toEqual(FILES);
    native.deleteDrive = real;
    native.recordings = [];
    await expect(r.delete(FILE)).rejects.toMatchObject({ code: 'NO_RECORDING' });
    expect(r.drives.files()).toEqual(FILES.slice(1));
  });

  it('while it is being asked about keeps nothing of it', async () => {
    hadSent();
    let answer!: (a: DriveAnswer) => void;
    server.ask = () => new Promise((done) => (answer = done));
    const r = open();
    const reading = r.read(FILE);
    await quiet();
    await r.delete(FILE);
    answer(READ);
    await reading;
    await quiet();
    expect([r.drives.files(), native.results.size]).toEqual([[], 0]);
  });

  it('while its result is being kept waits for that, then takes both away', async () => {
    hadSent();
    const keep = native.keepResult.bind(native);
    let go!: () => void;
    native.keepResult = (kept) => new Promise<void>((done) => (go = done)).then(() => keep(kept));
    const r = open();
    const reading = r.read(FILE);
    await quiet();
    const deleting = r.delete(FILE);
    await quiet();
    go();
    await Promise.all([reading, deleting]);
    await quiet();
    expect([r.drives.files(), native.results.size, native.recordings]).toEqual([[], 0, []]);
  });
});

describe('after an update that needs a newer shape of an answer', () => {
  const NEWER = RESULTS_VERSION + 1;
  const NEW: DriveAnswer = { ...READ, shape: NEWER };
  const later = () => open({ shape: NEWER });
  const read = (r: Reader) => FILES.map((file) => r.drives.isRead(file));

  it('a result of a shape the app draws stands as it is, its recording gone', async () => {
    had({ state: 'in', shape: OLDEST_DRAWN }, FILES);
    native.recordings = [];
    for (const file of FILES) native.results.set(file, keptText({ shape: OLDEST_DRAWN, results: SHORT }));
    const r = later();
    await round(r);
    expect([read(r), native.sent, server.asks]).toEqual([[true, true, true], [], []]);
    expect(await r.results(FILE)).toEqual(SHORT);
  });

  /** Drives an app from before every result could be drawn for good had read, their recordings on the phone. */
  const readLongBefore = () => {
    had({ state: 'in', shape: OLDEST_DRAWN - 1 }, FILES);
    server.answer = NEW;
  };

  it('the drives of a lower shape go again, one ahead of the rest', async () => {
    readLongBefore();
    server.readsAfter = 1;
    const r = later();
    const live = following(r);
    await round(r);
    expect(native.sent).toHaveLength(1);
    expect(FILES.slice(1).map(live)).toEqual([{ state: 'waiting' }, { state: 'waiting' }]);
    for (let rounds = 0; rounds < 4; rounds++) await round(r);
    expect([native.sent.length, read(r)]).toEqual([3, [true, true, true]]);
  });

  it('against a server older than the app one goes, its row says the server is busy, and an hour on it goes again', async () => {
    readLongBefore();
    server.answer = READ;
    const r = later();
    const live = following(r);
    for (let rounds = 0; rounds < 4; rounds++) await round(r);
    const busy = { state: 'waiting', busy: true };
    expect([native.sent.length, server.drives.size, read(r)]).toEqual([1, 0, [false, false, false]]);
    expect(FILES.map(live)).toEqual([busy, busy, busy]);
    // Still older an hour on: the same one goes, and no other.
    clock += HOUR;
    for (let rounds = 0; rounds < 4; rounds++) await round(r);
    expect(native.sent.map((s) => s.id)).toEqual([ID, ID]);
    server.answer = NEW;
    clock += HOUR;
    for (let rounds = 0; rounds < 5; rounds++) await round(r);
    expect([native.sent.length, read(r)]).toEqual([5, [true, true, true]]);
  });

  it('one whose older answer was waiting at the server goes again, which says nothing of the server now', async () => {
    hadSent(FILES);
    server.ask = async (id) => {
      server.asks.push(false);
      if (!server.drives.has(id)) throw new Refused('not-here');
      return native.sent.some((s) => s.id === id) ? NEW : READ;
    };
    const r = later();
    for (let rounds = 0; rounds < 5; rounds++) await round(r);
    expect([native.sent.length, read(r)]).toEqual([3, [true, true, true]]);
  });

  it('one that comes to nothing doesn’t hold up the rest', async () => {
    readLongBefore();
    const ask = server.ask.bind(server);
    server.ask = (id, hold) => (id === ID ? Promise.resolve({ state: 'failed' }) : ask(id, hold));
    const r = later();
    for (let rounds = 0; rounds < 4; rounds++) await round(r);
    expect(read(r)).toEqual([false, true, true]);
  });
});
