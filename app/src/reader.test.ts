import { type DriveAnswer, RESULTS_VERSION } from '@buttometer/format';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Drive, driveOf, DRIVES_KEY, keepDrivesFor, markOpened, setDrive } from './drives.ts';
import { keepResults, keptResults, RESULTS_KEY } from './kept.ts';
import { compressed, Reader, TRIES } from './reader.ts';
import { setKeep } from './sending.ts';
import { Refused, type Server } from './server.ts';
import type { Live } from './way.ts';

const A = 'a0'.repeat(16);
const FILE = `${A}.csv`;
const RECORDING = '# vibration-buttometer recording\n# format=1\n# owner="someone"\nt,ax,ay,az,speed,speed_acc\n0.1,1,2,3,,\n';
const READ: DriveAnswer = { state: 'read', shape: RESULTS_VERSION, readBy: '6.5', results: { unreadable: 'short' } };
const OFFLINE = () => new TypeError('Failed to fetch');

/** The web view's storage, which lives through a full close; the rest of the app does not. */
function store() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

/** A server that reads a drive once asked `readsAfter` times. */
class FakeServer implements Server {
  /** The drives a phone's ID leads to; `taken` is all that ever came. */
  drives = new Map<string, { asked: number }>();
  taken = new Map<string, { body: string; keep: boolean }>();
  sends = 0;
  /** Sends begun, those that failed too. */
  tried = 0;
  asks: boolean[] = [];
  readsAfter = 0;
  online = true;
  refuse: Refused | null = null;
  answer: DriveAnswer = READ;

  async send(id: string, recording: Blob, keep: boolean, share?: (share: number) => void) {
    this.tried++;
    if (!this.online) throw OFFLINE();
    if (this.refuse) throw this.refuse;
    for (const s of [0.004, 0.42, 0.424, 1]) share?.(s);
    this.sends++;
    const body = await new Response(recording.stream().pipeThrough(new DecompressionStream('gzip'))).text();
    if (!this.drives.has(id)) this.drives.set(id, { asked: 0 });
    this.taken.set(id, { body, keep });
  }
  async ask(id: string, hold: boolean): Promise<DriveAnswer> {
    if (!this.online) throw OFFLINE();
    if (this.refuse) throw this.refuse;
    this.asks.push(hold);
    const d = this.drives.get(id);
    if (!d) throw new Refused('not-here');
    return d.asked++ < this.readsAfter ? { state: 'reading' } : this.answer;
  }
  async forget(id: string) {
    if (!this.online) throw OFFLINE();
    this.drives.delete(id);
  }
}

describe('a drive read by the server', () => {
  let kept: ReturnType<typeof store>;
  let server: FakeServer;
  /** The app opened afresh on the same phone. */
  const open = () => new Reader({ store: kept, server, text: async () => RECORDING });
  const drive = (): Drive => driveOf(kept, FILE);

  beforeEach(() => {
    kept = store();
    server = new FakeServer();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('is sent once under its own file’s name, compressed and cut to what reading it needs, and its answer kept', async () => {
    server.readsAfter = 1;
    expect(await open().read(FILE)).toEqual({ came: 'results', results: { unreadable: 'short' } });
    expect([...server.taken.keys()]).toEqual([A]);
    expect(server.taken.get(A)).toEqual({ body: RECORDING.replace('# owner="someone"\n', ''), keep: true });
    expect(server.asks).toEqual([true, true]);
    expect(keptResults(kept, FILE)).toEqual({ unreadable: 'short' });
    expect(drive()).toMatchObject({ state: 'in', keep: true });
    await open().catchUp([FILE]);
    expect(server.sends).toBe(1);
    expect(server.asks).toHaveLength(2);
  });

  it('with no signal it waits, and goes by itself when there is one', async () => {
    server.online = false;
    expect(await open().read(FILE)).toEqual({ came: 'waiting' });
    expect(drive().state).toBe('to-send');
    server.online = true;
    expect(await open().catchUp([FILE])).toEqual({ [FILE]: { came: 'results', results: { unreadable: 'short' } } });
  });

  it('closed mid-send, it goes again at the next open, under the same ID, and counts once', async () => {
    server.send = () => new Promise(() => undefined);
    void open().read(FILE);
    await vi.waitFor(() => expect(kept.getItem(DRIVES_KEY)).toContain('to-send'));
    const id = drive().id;
    server = new FakeServer();
    await open().catchUp([FILE]);
    expect([[...server.taken.keys()], server.sends]).toEqual([[id], 1]);
  });

  it('closed mid-wait, the next open asks without sending again', async () => {
    server.readsAfter = 1;
    expect(await open().catchUp([FILE])).toEqual({ [FILE]: { came: 'reading' } });
    expect(server.asks).toEqual([false]);
    expect((await open().catchUp([FILE]))[FILE]).toMatchObject({ came: 'results' });
    expect(server.sends).toBe(1);
  });

  it('after its tries it is still being read, which is not a failure', async () => {
    server.readsAfter = 100;
    expect(await open().read(FILE)).toEqual({ came: 'reading' });
    expect(server.asks).toHaveLength(TRIES);
    expect(drive().state).toBe('sent');
  });

  it('signal lost after the send: still being read', async () => {
    const r = open();
    const ask = server.ask.bind(server);
    server.ask = async (id, hold) => {
      await ask(id, hold);
      throw OFFLINE();
    };
    expect(await r.read(FILE)).toEqual({ came: 'reading' });
  });

  it('gone from the server after all, it goes again, once', async () => {
    server.readsAfter = 100;
    await open().catchUp([FILE]);
    server.drives.clear();
    server.readsAfter = 0;
    expect((await open().read(FILE)).came).toBe('results');
    expect(server.sends).toBe(2);
    server.ask = () => Promise.reject(new Refused('not-here'));
    kept = store();
    server.sends = 0;
    expect(await open().read(FILE)).toEqual({ came: 'reading' });
    expect(server.sends).toBe(2);
  });

  it.each([['on', true], ['off', false]])('with the switch %s, the server is told once the answer is in, at the next open if it must', async (_, keep) => {
    setKeep(kept, keep);
    const forget = server.forget.bind(server);
    server.forget = () => Promise.reject(OFFLINE());
    expect((await open().read(FILE)).came).toBe('results');
    expect(server.taken.get(A)!.keep).toBe(keep);
    expect(drive()).toMatchObject({ state: 'in', forget: true });
    server.forget = forget;
    await open().catchUp([FILE]);
    expect(server.drives.has(A)).toBe(false);
    expect(drive().forget).toBe(false);
    expect(keptResults(kept, FILE)).toEqual({ unreadable: 'short' });
  });

  it('the server not taking drives now is a wait; one it can’t read is a failure; one too old for it says so', async () => {
    server.refuse = new Refused('later', 60);
    expect(await open().read(FILE)).toEqual({ came: 'waiting' });
    server.refuse = new Refused('app-too-old');
    expect(await open().read(FILE)).toEqual({ came: 'too-old' });
    server.refuse = null;
    server.answer = { state: 'failed' };
    expect(await open().read(FILE)).toEqual({ came: 'failed' });
  });

  it('says how far each drive has got: sending by the whole percent, being read, and still being read after the tries', async () => {
    server.readsAfter = TRIES + 1;
    const said: (Live | null)[] = [];
    const r = open();
    r.watch((live) => said.push(live.get(FILE) ?? null));
    await r.read(FILE);
    expect(said).toEqual([
      null,
      { state: 'sending', share: 0 },
      { state: 'sending', share: 0.42 },
      { state: 'sending', share: 1 },
      { state: 'reading' },
      { state: 'reading' },
      { state: 'reading' },
      { state: 'still' },
    ]);
    // Asked again, it goes on being still read, until the answer takes its place; unopened, it is new.
    said.length = 0;
    await r.catchUp([FILE]);
    expect(said.at(-1)).toEqual({ state: 'still' });
    await r.catchUp([FILE]);
    expect(said.at(-1)).toBeNull();
    expect(drive().isNew).toBe(true);
    markOpened(kept, FILE);
    expect(drive()).toMatchObject({ state: 'in', isNew: false });
  });

  it('what stops one drive stops the rest, with one try for them all: no signal, and an app too old', async () => {
    const others = ['b1'.repeat(16), 'c2'.repeat(16)].map((id) => `${id}.csv`);
    const r = open();
    let live: ReadonlyMap<string, Live> = new Map();
    r.watch((now) => (live = now));
    server.online = false;
    await r.catchUp([FILE, ...others]);
    expect(server.tried).toBe(1);
    expect([FILE, ...others].map((f) => live.get(f)?.state)).toEqual(['waiting', 'waiting', 'waiting']);
    server.online = true;
    server.refuse = new Refused('app-too-old');
    await r.catchUp([FILE, ...others]);
    expect(server.tried).toBe(2);
    expect([FILE, ...others].map((f) => live.get(f)?.state)).toEqual(['too-old', 'too-old', 'too-old']);
    server.refuse = null;
    await r.catchUp([FILE, ...others]);
    expect(server.sends).toBe(3);
    expect(live.size).toBe(0);
  });

  it('a server that isn’t taking drives is left alone for as long as it says, and that isn’t called a want of signal', async () => {
    let now = 1_000_000;
    const r = new Reader({ store: kept, server, text: async () => RECORDING, now: () => now });
    let live: ReadonlyMap<string, Live> = new Map();
    r.watch((l) => (live = l));
    server.refuse = new Refused('later', 120);
    await r.read(FILE);
    expect(live.get(FILE)).toEqual({ state: 'waiting', busy: true });
    server.refuse = null;
    now += 119_000;
    await r.catchUp([FILE]);
    expect([server.sends, live.get(FILE)]).toEqual([0, { state: 'waiting', busy: true }]);
    now += 1_000;
    expect((await r.catchUp([FILE]))[FILE].came).toBe('results');
  });

  describe('after an update that draws a newer shape', () => {
    const OLDER = { ...READ, shape: RESULTS_VERSION - 1 };
    const FILES = [FILE, `${'b1'.repeat(16)}.csv`, `${'c2'.repeat(16)}.csv`];
    const shapes = () => FILES.map((f) => keptResults(kept, f) !== null);
    /** The drives as the app before left them: their answers in, in the older shape. */
    const readBefore = () => {
      for (const f of FILES) {
        keepResults(kept, f, { unreadable: 'short' }, OLDER.shape);
        setDrive(kept, f, { ...driveOf(kept, f), state: 'in' });
      }
    };

    it('sends the drives read before again, one ahead of the rest', async () => {
      readBefore();
      server.readsAfter = 1;
      const r = open();
      await r.catchUp(FILES);
      expect(server.sends).toBe(1);
      for (let round = 0; round < 3; round++) await r.catchUp(FILES);
      expect([server.sends, shapes()]).toEqual([3, [true, true, true]]);
    });

    it('against a server older than itself sends that one, says so, and tries again an hour on', async () => {
      readBefore();
      server.readsAfter = 1;
      server.answer = OLDER;
      let now = 1_000_000;
      const r = new Reader({ store: kept, server, text: async () => RECORDING, now: () => now });
      let live: ReadonlyMap<string, Live> = new Map();
      r.watch((l) => (live = l));
      for (let round = 0; round < 6; round++) await r.catchUp(FILES);
      expect(await r.read(FILE)).toEqual({ came: 'waiting' });
      expect([server.sends, server.drives.size, shapes()]).toEqual([1, 0, [false, false, false]]);
      expect(FILES.map((f) => live.get(f))).toEqual(FILES.map(() => ({ state: 'waiting', busy: true })));
      server.answer = READ;
      now += 3_600_000;
      for (let round = 0; round < 4; round++) await r.catchUp(FILES);
      expect([server.sends, shapes()]).toEqual([4, [true, true, true]]);
    });

    it('sends again one whose older answer was waiting on the server, which says nothing of the server now', async () => {
      server.answer = OLDER;
      server.readsAfter = 1;
      // Each sent by an app that was closed before its answer came.
      for (const f of FILES) await open().catchUp([f]);
      expect(server.sends).toBe(3);
      server.ask = async function (this: FakeServer, id: string) {
        const d = this.drives.get(id);
        if (!d) throw new Refused('not-here');
        return this.taken.get(id)!.keep && this.sends <= 3 ? OLDER : READ;
      };
      const r = open();
      for (let round = 0; round < 4; round++) await r.catchUp(FILES);
      expect(shapes()).toEqual([true, true, true]);
    });

    it('doesn’t wait for one that comes to nothing', async () => {
      readBefore();
      server.answer = { state: 'failed' };
      const r = open();
      await r.catchUp(FILES.slice(0, 1));
      server.answer = READ;
      for (let round = 0; round < 2; round++) await r.catchUp(FILES);
      expect(shapes()).toEqual([false, true, true]);
    });
  });

  it('one tapped to go again and then closed before its answer is asked for at the next open', async () => {
    server.answer = { state: 'failed' };
    await open().read(FILE);
    server.answer = READ;
    server.readsAfter = 1;
    expect(await open().read(FILE)).toMatchObject({ came: 'results' });
    expect(drive()).toMatchObject({ state: 'in', refused: false });
  });

  it('one whose recording can’t be opened is never called a want of signal: it stays, and holds up no other, until its row is opened (B48)', async () => {
    const other = `${'b1'.repeat(16)}.csv`;
    let opens = false;
    const text = async (file: string) => {
      // What the web view's file server throws is the network's own error too.
      if (file === FILE && !opens) throw new TypeError('Failed to fetch');
      return RECORDING;
    };
    const r = () => new Reader({ store: kept, server, text });
    const out = await r().catchUp([FILE, other]);
    expect([out[FILE], out[other].came]).toEqual([{ came: 'unopened' }, 'results']);
    expect(drive()).toMatchObject({ state: 'to-send', unopened: true });
    opens = true;
    expect(await r().catchUp([FILE, other])).toEqual({});
    expect(await r().read(FILE)).toMatchObject({ came: 'results' });
    expect(drive()).toMatchObject({ state: 'in', unopened: false });
  });

  it('one deleted meanwhile is left to the list to say, and nothing is kept of it as a failure', async () => {
    const gone = Object.assign(new Error('That recording is already gone from this device.'), { code: 'NO_RECORDING' });
    const r = new Reader({ store: kept, server, text: async () => Promise.reject(gone) });
    await expect(r.read(FILE)).rejects.toBe(gone);
    expect(drive()).toMatchObject({ refused: false, state: 'to-send' });
    expect(drive().unopened).toBeFalsy();
  });

  it('an answer the device has no room for isn’t lost in silence: its row says it wasn’t read', async () => {
    const r = open();
    const set = kept.setItem.bind(kept);
    kept.setItem = (k, v) => {
      if (k === RESULTS_KEY) throw new DOMException('full', 'QuotaExceededError');
      set(k, v);
    };
    expect(await r.read(FILE)).toEqual({ came: 'failed' });
    expect(drive()).toMatchObject({ refused: true });
    expect(drive().forget).toBeFalsy();
  });

  it('one the server couldn’t read isn’t sent again at every open, only when its row is opened', async () => {
    server.answer = { state: 'failed' };
    await open().read(FILE);
    expect(server.drives.has(A)).toBe(false);
    expect(await open().catchUp([FILE])).toEqual({});
    expect(server.sends).toBe(1);
    server.answer = READ;
    expect((await open().read(FILE)).came).toBe('results');
    expect(server.sends).toBe(2);
  });

  it('one the server won’t take isn’t sent again at every open, only when its row is opened', async () => {
    server.refuse = new Refused('too-large');
    expect(await open().read(FILE)).toEqual({ came: 'failed' });
    server.refuse = null;
    await open().catchUp([FILE]);
    expect(server.sends).toBe(0);
    expect((await open().read(FILE)).came).toBe('results');
  });

  it('a recording that can’t be read off the device is its own fault, and holds up no other', async () => {
    const gone = Object.assign(new Error('That recording is already gone from this device.'), { code: 'NO_RECORDING' });
    const r = new Reader({ store: kept, server, text: (f) => (f === 'old.csv' ? Promise.reject(gone) : Promise.resolve(RECORDING)) });
    await expect(r.read('old.csv')).rejects.toBe(gone);
    expect(Object.keys(await r.catchUp(['old.csv', FILE]))).toEqual([FILE]);
  });

  it('the drive on screen and the catching up share one send', async () => {
    const r = open();
    await Promise.all([r.read(FILE), r.catchUp([FILE])]);
    expect(server.sends).toBe(1);
  });
});

describe('a drive’s ID', () => {
  it('is its file’s name, or one of its own, kept, for a recording from before names were that long', () => {
    const s = store();
    expect(driveOf(s, FILE).id).toBe(A);
    const old = driveOf(s, '1a2b3c4d.csv').id;
    expect(old).toMatch(/^[0-9a-f]{32}$/);
    expect(driveOf(s, '1a2b3c4d.csv').id).toBe(old);
    keepDrivesFor(s, [FILE]);
    expect(driveOf(s, '1a2b3c4d.csv').id).not.toBe(old);
  });

  it('what is sent unzips to what was recorded', async () => {
    const back = await new Response((await compressed(RECORDING)).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    expect(back).toBe(RECORDING);
  });
});
