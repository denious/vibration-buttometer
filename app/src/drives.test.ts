import { RESULTS_VERSION, type Results } from '@buttometer/format';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Drive, Drives, DRIVES_KEY, isNamedById, OLD_DRIVES_KEY, OLD_NOTES_KEY, resultOf } from './drives.ts';
import { OLD_RESULTS_KEY } from './kept.ts';
import { finished } from './navigation/native.ts';
import type { KeyStore } from './vehicles.ts';

const [A, B, C] = ['a0', 'b1', 'c2'].map((x) => `${x.repeat(16)}.csv`);
const ROGUE = { id: 'r', name: '2016 Nissan Rogue' };
const SHORT: Results = { unreadable: 'short' };

function memory(): KeyStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}
const said = (store: KeyStore, key: string, value: unknown) => store.setItem(key, JSON.stringify(value));

let store: ReturnType<typeof memory>;
beforeEach(() => {
  store = memory();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('the app’s own list of drives', () => {
  it('stands at the next open as it was, before anything is asked of the recorder (B75)', () => {
    const before = new Drives(store);
    before.add(A, ROGUE, 1000);
    before.add(B, ROGUE, 2000);
    before.correct([finished(B), { ...finished(A), stopped: 'limit' }], [A, B]);
    before.change(A, { ...resultOf({ shape: RESULTS_VERSION, results: SHORT }), isNew: true });
    const again = new Drives(store);
    expect(again.known).toBe(true);
    expect(again.rows(new Map())).toEqual([
      { file: B, recording: false, vehicle: ROGUE.name, startedAt: 2000, seconds: 900, cutOff: undefined, stopped: 'stop', failure: undefined, way: { state: 'waiting' } },
      { file: A, recording: false, vehicle: ROGUE.name, startedAt: 1000, seconds: 900, cutOff: undefined, stopped: 'limit', failure: undefined, way: { state: 'in', unreadable: 'short', isNew: true } },
    ]);
    expect(again.rows(new Map([[B, { state: 'sending', share: 0.4 }]]))[0].way).toEqual({ state: 'sending', share: 0.4 });
  });

  it('keeps the row of a drive whose recording is gone, with all it says, until the drive is deleted', () => {
    const drives = new Drives(store);
    drives.add(A, ROGUE, 1000);
    drives.correct([finished(A)], [A]);
    drives.change(A, resultOf({ shape: RESULTS_VERSION, results: SHORT }));
    drives.correct([], [A]);
    expect(new Drives(store).rows(new Map())).toMatchObject([{ file: A, vehicle: ROGUE.name, seconds: 900, way: { state: 'in' } }]);
    drives.drop(A);
    expect(new Drives(store).files()).toEqual([]);
  });

  it('is empty and known on a new phone, and where what is saved doesn’t read', () => {
    for (const saved of [null, 'not json', '[1]', '{"listed":true,"drives":{"a.csv":{"vehicle":3}}}']) {
      const s = memory();
      if (saved) s.setItem(DRIVES_KEY, saved);
      const drives = new Drives(s);
      expect([drives.files(), drives.known]).toEqual([[], true]);
    }
  });

  it('follows a recording under way, one that ended with the app closed, and one started since the recorder was asked', () => {
    const drives = new Drives(store);
    drives.add(A, ROGUE, 1000);
    const asked = drives.files();
    drives.add(B, ROGUE, 2000);
    expect(drives.rows(new Map())[0]).toEqual({ file: B, recording: true, vehicle: ROGUE.name, startedAt: 2000 });
    // Closed as it recorded, and cut off: the recorder says how long it is.
    drives.correct([{ ...finished(A), cutOff: true, seconds: 12 }], asked);
    expect([drives.get(A), drives.get(B)]).toMatchObject([{ state: 'to-send', cutOff: true, seconds: 12 }, { state: 'recording' }]);
  });

  it('says each change once, and nothing of a drive that is gone', () => {
    const drives = new Drives(store);
    drives.add(A, ROGUE, 1000);
    const told = vi.fn();
    drives.watch(told);
    drives.change(A, { state: 'sent' });
    drives.change(A, { state: 'sent' });
    drives.change(B, { state: 'sent' });
    drives.drop(B);
    expect(told).toHaveBeenCalledTimes(1);
  });

  it('loses nothing to a full storage while the app runs, and writes it all once there is room', () => {
    const drives = new Drives(store);
    const set = store.setItem;
    store.setItem = () => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    };
    drives.add(A, ROGUE, 1000);
    drives.add(B, ROGUE, 2000);
    expect(drives.files()).toEqual([B, A]);
    store.setItem = set;
    expect(new Drives(store).files()).toEqual([]);
    drives.change(A, { state: 'sent' });
    expect(new Drives(store).files()).toEqual([B, A]);
  });
});

describe('a drive’s ID', () => {
  it('is its file’s name, or one of its own, kept, for a recording from before names were that long', () => {
    const old = '1a2b3c4d.csv';
    expect([isNamedById(A), isNamedById(old)]).toEqual([true, false]);
    const drives = new Drives(store);
    drives.add(A, ROGUE, 1000);
    drives.add(old, ROGUE, 500);
    const id = drives.get(old)!.id;
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(new Drives(store).get(old)?.id).toBe(id);
    expect(drives.get(A)?.id).toBe('a0'.repeat(16));
  });
});

describe('the list an app before 0.12.0 left', () => {
  const NOTES = {
    [A]: { vehicle: ROGUE.name, vehicleId: 'r', startedAt: 3000 },
    [B]: { vehicle: ROGUE.name, startedAt: 2000 },
    [C]: { vehicle: ROGUE.name, startedAt: 1000 },
  };

  it('comes over whole, each drive with its ID, its state and what its result was, and is let go of once it is saved', () => {
    said(store, OLD_NOTES_KEY, NOTES);
    said(store, OLD_DRIVES_KEY, {
      [A]: { id: 'a0'.repeat(16), state: 'in', keep: true, isNew: true },
      [B]: { id: 'd4'.repeat(16), state: 'to-send', keep: true, refused: true },
    } satisfies Record<string, Partial<Drive> & { keep: boolean }>);
    said(store, OLD_RESULTS_KEY, { [A]: { shape: 5, results: SHORT } });
    const drives = new Drives(store);
    // What was recorded since, and how each ended, only the recorder can say.
    expect(drives.known).toBe(false);
    expect(drives.rows(new Map()).map((r) => [r.file, r.way])).toEqual([
      [A, { state: 'in', unreadable: 'short', isNew: true }],
      [B, { state: 'failed' }],
      [C, { state: 'waiting' }],
    ]);
    expect([drives.get(A)?.vehicleId, drives.get(B)?.id, drives.get(C)?.id]).toEqual(['r', 'd4'.repeat(16), 'c2'.repeat(16)]);
    expect(store.getItem(OLD_NOTES_KEY)).not.toBeNull();
    drives.correct([finished(A), finished(B), finished(C)], [A, B, C]);
    expect(drives.known).toBe(true);
    expect([OLD_NOTES_KEY, OLD_DRIVES_KEY].map((key) => store.getItem(key))).toEqual([null, null]);
    expect(new Drives(store).get(B)).toMatchObject({ id: 'd4'.repeat(16), refused: true, seconds: 900 });
  });

  it('stays where it is until the new one is saved', () => {
    said(store, OLD_NOTES_KEY, NOTES);
    const drives = new Drives(store);
    store.setItem = () => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    };
    drives.correct([finished(A)], [A]);
    expect(new Drives(store).files()).toEqual([A, B, C]);
  });

  it('leaves out what it noted no vehicle for, and drives of a shape that isn’t drawn go again (B11)', () => {
    said(store, OLD_NOTES_KEY, { [A]: NOTES[A], [B]: { startedAt: 1 }, [C]: null });
    said(store, OLD_DRIVES_KEY, { [A]: { id: 'a0'.repeat(16), state: 'in' } });
    said(store, OLD_RESULTS_KEY, { [A]: { version: '5.4', results: SHORT } });
    const drives = new Drives(store);
    expect(drives.files()).toEqual([A]);
    expect([drives.get(A)?.state, drives.get(A)?.shape, drives.isRead(A)]).toEqual(['in', 0, false]);
    expect(drives.rows(new Map())[0].way).toEqual({ state: 'waiting' });
  });
});
