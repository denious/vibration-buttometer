import { describe, expect, it } from 'vitest';

import type { Drive } from './drives.ts';
import { OLDEST_DRAWN } from './kept.ts';
import { driveHeading, driveLine, driveMeanwhile, isOver, type Live, percentSent, rowState, unreadableText, unreadableTitle, type Way, wayOf } from './way.ts';

const drive = (change: Partial<Drive>): Drive => ({ id: 'a0'.repeat(16), vehicle: '2016 Nissan Rogue', startedAt: 1, state: 'to-send', ...change });
const read = (change: Partial<Drive>) => drive({ state: 'in', shape: OLDEST_DRAWN, ...change });

describe('where a drive has got to (design blocker B40)', () => {
  it('is what the phone keeps of it, with the app just opened', () => {
    expect(wayOf(drive({}), undefined)).toEqual({ state: 'waiting' });
    expect(wayOf(drive({ state: 'sent' }), undefined)).toEqual({ state: 'reading' });
    expect(wayOf(read({}), undefined)).toEqual({ state: 'in' });
    expect(wayOf(read({ isNew: true }), undefined)).toEqual({ state: 'in', isNew: true });
    expect(wayOf(read({ unreadable: 'gps' }), undefined)).toEqual({ state: 'in', unreadable: 'gps' });
    expect(wayOf(drive({ refused: true }), undefined)).toEqual({ state: 'failed' });
  });

  it('is why it wasn’t sent, where its recording couldn’t be opened, until its row is tapped (B48)', () => {
    expect(wayOf(drive({ unopened: true }), { state: 'waiting' })).toEqual({ state: 'open' });
    expect(isOver({ state: 'open' })).toBe(true);
  });

  it('with a result from before the ones this app draws, it goes again', () => {
    expect(wayOf(read({ shape: OLDEST_DRAWN - 1 }), undefined)).toEqual({ state: 'waiting' });
    expect(wayOf(read({ shape: undefined }), undefined)).toEqual({ state: 'waiting' });
  });

  it('is what the reader says while it is on its way, but never over why it wasn’t read', () => {
    expect(wayOf(drive({}), { state: 'sending', share: 0.5 })).toEqual({ state: 'sending', share: 0.5 });
    expect(wayOf(drive({ refused: true }), { state: 'waiting' })).toEqual({ state: 'failed' });
  });

  it('is over once there is something to open', () => {
    const over = (w: Way) => isOver(w);
    expect([over({ state: 'in' }), over({ state: 'in', unreadable: 'short' }), over({ state: 'failed' })]).toEqual([true, true, true]);
    expect([over({ state: 'still' }), over({ state: 'too-old' }), over({ state: 'waiting' }), isOver(undefined)]).toEqual([false, false, false, false]);
  });

  it('counts what has gone in whole percents, never past what has', () => {
    expect([0, 0.419, 0.42, 0.999, 1, 1.2, -1].map(percentSent)).toEqual([0, 41, 42, 99, 100, 100, 0]);
  });
});

describe('what its row says', () => {
  const said = (w: Way) => rowState(w)?.text ?? null;

  it('names every state, and nothing once its results have been opened', () => {
    expect(said({ state: 'sending', share: 0.42 })).toBe('Sending, 42%');
    expect(said({ state: 'reading' })).toBe('Being read');
    expect(said({ state: 'still' })).toBe('Reading is delayed');
    expect(said({ state: 'waiting' })).toBe('Waiting to send');
    expect(rowState({ state: 'too-old' })).toEqual({ text: 'Not read: update the app', tone: 'warn' });
    expect(rowState({ state: 'in', isNew: true })).toEqual({ text: 'Result ready', tone: 'new' });
    expect(said({ state: 'in' })).toBeNull();
    expect(rowState(undefined)).toBeNull();
  });

  it('goes on saying why a drive wasn’t read, opened or not', () => {
    for (const isNew of [true, false]) {
      expect(said({ state: 'in', unreadable: 'short', isNew })).toBe('Can’t be read: too short');
      expect(said({ state: 'in', unreadable: 'gps', isNew })).toBe('Can’t be read: no GPS speed');
      expect(said({ state: 'in', unreadable: 'vehicle', isNew })).toBe('Can’t be read: no vehicle details');
    }
    expect(said({ state: 'failed' })).toBe('Server error. Tap to resend.');
  });
});

describe('what its screen says', () => {
  it('has a heading, a line and what can be done meanwhile for every state on the way', () => {
    const states: Live['state'][] = ['waiting', 'sending', 'reading', 'still', 'too-old'];
    for (const s of states) for (const words of [driveHeading(s), driveLine(s), driveMeanwhile(s)]) expect(words).toMatch(/^[A-Z].+[^ ]$/);
    expect(driveMeanwhile('too-old')).not.toBe(driveMeanwhile('reading'));
  });

  it('has a sentence for each reason', () => {
    expect(unreadableTitle('ours')).toBe('This drive wasn’t read');
    expect(unreadableTitle('short')).toBe('This drive can’t be read');
    expect(new Set((['gps', 'short', 'vehicle', 'ours'] as const).map(unreadableText)).size).toBe(4);
    expect(unreadableText('ours')).toContain('Tap it in Drives');
  });
});
