/**
 * Where a drive has got to after Stop, and what the screens say of it, as design round v5 draws it (design blocker
 * B40): on its way, its result in, or why it wasn't read. The phone's own memory of the drive (drives.ts) says most
 * of it; what only the running app knows, such as how far an upload has got, comes from the reader (reader.ts).
 */
import type { Results } from '@buttometer/format';

import type { Drive } from './drives.ts';
import { ERRORS } from './errors.ts';

/** Why a drive has no answers: the server's own reasons; `ours`, which is ours to look at; or `open`, its recording couldn't be opened to be sent (B48). */
export type Unreadable = 'gps' | 'short' | 'vehicle' | 'ours' | 'open';

/** What only the running app knows of a drive on its way. */
export type Live =
  /** Not sent yet: no signal, or with `busy` the server isn't taking drives now. */
  | { state: 'waiting'; busy?: boolean }
  /** `share`, 0 to 1, is how much of it has gone. */
  | { state: 'sending'; share: number }
  | { state: 'reading' }
  /** Still being read after the tries, which is not a failure. */
  | { state: 'still' }
  /** The server no longer speaks to an app this old. */
  | { state: 'too-old' };

export type Way =
  | Live
  /** Not read, and ours to look at: sent again only when its row is tapped. */
  | { state: 'failed' }
  /** Its recording couldn't be opened to be sent: tried again only when its row is tapped. */
  | { state: 'open' }
  /** Its answer is in, `isNew` until its results have been opened. */
  | { state: 'in'; unreadable?: Exclude<Unreadable, 'ours' | 'open'>; isNew?: boolean };

/** A drive's state, from what is kept of it and, while it is on its way, from the reader. */
export function wayOf(drive: Drive, kept: Results | null, live: Live | undefined): Way {
  if (drive.refused) return { state: 'failed' };
  if (drive.unopened) return { state: 'open' };
  if (live) return live;
  if (drive.state === 'in' && kept) return { state: 'in', ...('unreadable' in kept ? { unreadable: kept.unreadable } : {}), ...(drive.isNew ? { isNew: true } : {}) };
  return { state: drive.state === 'sent' ? 'reading' : 'waiting' };
}

/** Whether the results' screen has something to show: the answers, or why there are none. */
export function isOver(way: Way | undefined): boolean {
  return way?.state === 'in' || way?.state === 'failed' || way?.state === 'open';
}

export function percentSent(share: number): number {
  return Math.min(100, Math.max(0, Math.floor(100 * share + 1e-9)));
}

type OnItsWay = Live['state'];

export function driveHeading(state: OnItsWay): string {
  return { sending: 'Sending the drive', reading: 'Reading the drive', still: 'Still being read', waiting: 'Waiting to send', 'too-old': 'The app needs updating' }[state];
}

/** `busy`: what a drive waits for is the server, not a signal; only the line says so. */
export function driveLine(state: OnItsWay, busy?: boolean): string {
  if (state === 'waiting' && busy) return ERRORS.busy.text;
  return {
    sending: 'On a weak signal this can take minutes. Then the drive is read.',
    reading: 'This takes up to about a minute. Then its result opens.',
    still: 'There’s nothing for you to do. Its row in Recordings says when the result is in.',
    waiting: 'The drive goes by itself when there’s a signal. One that was cut off starts over.',
    'too-old': 'This version is too old for drives to be read. They stay on this device and are read after the update.',
  }[state];
}

/** What the owner can do meanwhile. */
export function driveMeanwhile(state: OnItsWay): string {
  return state === 'too-old'
    ? 'You can still record drives and open older results.'
    : 'Meanwhile you can start another recording or open an older result. If you close the app, the drive carries on the next time you open it.';
}

const UNREADABLE_SHORT = { short: 'too short', gps: 'no GPS speed', vehicle: 'no vehicle answers' } as const;

/**
 * A recording's state on its row: its words and their tone. None once its result has been opened; one that can't be
 * read or wasn't goes on saying so, after the app has been closed too, until it is read or deleted.
 */
export function rowState(way: Way | undefined): { text: string; tone: 'quiet' | 'new' | 'warn' } | null {
  if (!way) return null;
  switch (way.state) {
    case 'sending':
      return { text: `Sending, ${percentSent(way.share)}%`, tone: 'quiet' };
    case 'reading':
      return { text: 'Being read', tone: 'quiet' };
    case 'still':
      return { text: 'Still being read', tone: 'quiet' };
    case 'waiting':
      return { text: 'Waiting to send', tone: 'quiet' };
    case 'too-old':
      return { text: 'Not read: the app needs updating', tone: 'warn' };
    case 'failed':
      return { text: 'Not read: ours to look at. Tap to send it again.', tone: 'quiet' };
    case 'open':
      return { text: ERRORS.open.row, tone: 'quiet' };
    case 'in':
      if (way.unreadable) return { text: `Can’t be read: ${UNREADABLE_SHORT[way.unreadable]}`, tone: 'quiet' };
      return way.isNew ? { text: 'The result is in', tone: 'new' } : null;
  }
}

/** Why a drive can't be read, each in its own sentence. */
export function unreadableTitle(why: Unreadable): string {
  return why === 'open' ? 'This drive wasn’t sent' : why === 'ours' ? 'This drive wasn’t read' : 'This drive can’t be read';
}

export function unreadableText(why: Unreadable): string {
  return {
    open: ERRORS.open.text,
    gps: 'No GPS speed in this recording, and no steady stretch to read without it.',
    short: 'Too short to read: there isn’t enough driving in it.',
    vehicle: 'The recording holds no answers about its vehicle, so there’s nothing to read it against.',
    ours: 'Something went wrong on our side, and it’s ours to look at. The recording stays on this device. To send it again, tap its row in Recordings.',
  }[why];
}
