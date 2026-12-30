/**
 * Where a drive has got to after Stop, and what the screens say of it, as design round v5 draws it (design blocker
 * B40): on its way, its result in, or why it wasn't read. The phone's own memory of the drive (drives.ts) says most
 * of it; what only the running app knows, such as how far an upload has got, comes from the reader (reader.ts).
 */
import type { Drive } from './drives.ts';
import { ERRORS } from './errors.ts';
import { isDrawn } from './kept.ts';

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
export function wayOf(drive: Drive, live: Live | undefined): Way {
  if (drive.refused) return { state: 'failed' };
  if (drive.unopened) return { state: 'open' };
  if (live) return live;
  if (drive.state === 'in' && isDrawn(drive.shape)) return { state: 'in', ...(drive.unreadable ? { unreadable: drive.unreadable } : {}), ...(drive.isNew ? { isNew: true } : {}) };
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
  return { sending: 'Sending the drive', reading: 'Reading the drive', still: 'Reading is delayed', waiting: 'Waiting to send', 'too-old': 'Update the app' }[state];
}

/** `busy`: what a drive waits for is the server, not a signal; only the line says so. */
export function driveLine(state: OnItsWay, busy?: boolean): string {
  if (state === 'waiting' && busy) return ERRORS.busy.text;
  return {
    sending: 'Sending can take several minutes on a weak signal.',
    reading: 'Reading takes up to a minute. The result opens when it is ready.',
    still: 'The result will appear in Drives when it is ready.',
    waiting: 'The drive is sent automatically when there is a signal. An interrupted upload starts over.',
    'too-old': 'This version of the app is too old to read drives. They are saved on this device and read after the update.',
  }[state];
}

/** What holds while a drive is on its way. B72: it is sent and read with the app closed, and nothing announces its result, which is fetched when the app is opened. */
export function driveMeanwhile(state: OnItsWay): string {
  return state === 'too-old' ? 'You can record drives and open older results without updating.' : 'You can close the app. Open it later to see the result.';
}

const UNREADABLE_SHORT = { short: 'too short', gps: 'no GPS speed', vehicle: 'no vehicle details' } as const;

/**
 * A drive's state on its row: its words and their tone. None once its result has been opened; one that can't be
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
      return { text: 'Reading is delayed', tone: 'quiet' };
    case 'waiting':
      return { text: 'Waiting to send', tone: 'quiet' };
    case 'too-old':
      return { text: 'Not read: update the app', tone: 'warn' };
    case 'failed':
      return { text: 'Server error. Tap to resend.', tone: 'quiet' };
    case 'open':
      return { text: ERRORS.open.row, tone: 'quiet' };
    case 'in':
      if (way.unreadable) return { text: `Can’t be read: ${UNREADABLE_SHORT[way.unreadable]}`, tone: 'quiet' };
      return way.isNew ? { text: 'Result ready', tone: 'new' } : null;
  }
}

/** Why a drive can't be read, each in its own sentence. */
export function unreadableTitle(why: Unreadable): string {
  return why === 'open' ? 'This drive wasn’t sent' : why === 'ours' ? 'This drive wasn’t read' : 'This drive can’t be read';
}

export function unreadableText(why: Unreadable): string {
  return {
    open: ERRORS.open.text,
    gps: 'This drive has no GPS speed, and no steady stretch that can be read without it.',
    short: 'This drive has too little driving to read. Record a longer drive.',
    vehicle: 'This drive has no vehicle details, which are needed to read it.',
    ours: 'Server error. The drive is saved on this device. Tap it in Drives to resend.',
  }[why];
}
