/**
 * What the phone remembers of each drive on its way to being read: to send, sent, or its answer in. "Being read"
 * is the server's to know, so the app asks. Kept beside the results in the web view's storage, which lives through
 * a full close. A last change lost when the app is killed costs nothing: a drive sent twice counts once, and an
 * answer can be asked for again.
 */
import { DRIVE_ID } from '@buttometer/format';

import type { KeyStore } from './vehicles.ts';

export const DRIVES_KEY = 'buttometer.drives';

export interface Drive {
  /** The drive's ID on the server: the recording's own random name. It belongs to this drive alone. */
  id: string;
  state: 'to-send' | 'sent' | 'in';
  /** Whether it may be kept, as the switch stood when it was sent. */
  keep: boolean;
  /** The phone has what it came for, and the server hasn't been told yet. */
  forget?: boolean;
  /** The server won't take it, or couldn't read it: not sent again by itself, only when its row is tapped. */
  refused?: boolean;
  /** Its recording couldn't be opened to be sent (design blocker B48): tried again only when its row is tapped. */
  unopened?: boolean;
  /** Its answer came in and hasn't been opened yet, which its row says (design blocker B40). */
  isNew?: boolean;
}

function all(store: KeyStore): Record<string, Drive> {
  try {
    const v = JSON.parse(store.getItem(DRIVES_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Drive>) : {};
  } catch {
    return {};
  }
}

/** A new ID: 128 random bits. */
export function newId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * A recording's drive; one never seen is to be sent. Its ID is its file's name. A recording from before names were
 * that long gets an ID of its own, saved before anything is sent, so a send that is cut off goes again under it.
 */
export function driveOf(store: KeyStore, file: string): Drive {
  const known = all(store)[file];
  if (known && DRIVE_ID.test(known.id)) return known;
  const name = file.replace(/\.csv$/, '');
  return setDrive(store, file, { id: DRIVE_ID.test(name) ? name : newId(), state: 'to-send', keep: true });
}

export function setDrive(store: KeyStore, file: string, drive: Drive): Drive {
  store.setItem(DRIVES_KEY, JSON.stringify({ ...all(store), [file]: drive }));
  return drive;
}

/** Its results are on screen: the row has nothing more to say of them, unless they are why it can't be read. */
export function markOpened(store: KeyStore, file: string): void {
  const drive = driveOf(store, file);
  if (drive.isNew) setDrive(store, file, { ...drive, isNew: false });
}

/** Forgets the drives of recordings no longer on the device. */
export function keepDrivesFor(store: KeyStore, files: readonly string[]): void {
  const a = all(store);
  const kept = Object.fromEntries(Object.entries(a).filter(([f]) => files.includes(f)));
  if (Object.keys(kept).length !== Object.keys(a).length) store.setItem(DRIVES_KEY, JSON.stringify(kept));
}
