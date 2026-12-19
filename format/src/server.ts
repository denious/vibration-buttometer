/**
 * What the app and the server say to each other (docs/server-calls.md). The app and the server are each tested
 * against the same example answers, `fixtures/answers/`.
 *
 *   PUT    /v1/drives/{id}?keep=yes|no   a compressed recording
 *   GET    /v1/drives/{id}               its answer, the request held until there is one; ?hold=no answers as things stand
 *   DELETE /v1/drives/{id}               the phone has what it came for: the drive goes, or, kept, this ID stops leading to it
 */
import type { Results } from './results.ts';

/** Where the drives are, under the server's address. A change an old app couldn't read gets a new version beside this one. */
export const DRIVES_PATH = '/v1/drives/';

/** A drive's ID: 128 random bits, new for every drive, as hex. Knowing it is what lets a phone ask for the answer. */
export const DRIVE_ID = /^[0-9a-f]{32}$/;

/** The largest compressed recording taken; an hour's drive is about a quarter of it. */
export const MAX_DRIVE_BYTES = 95_000_000;

/** How long the server holds a request for an answer, s. */
export const HELD_S = 25;

/** What GET answers. */
export type DriveAnswer =
  /** Taken, and still being read: ask again. 202; the others 200. */
  | { state: 'reading' }
  /** Read. `shape` is the server's RESULTS_VERSION; `readBy` names what read it, for the diagnostics only. */
  | { state: 'read'; shape: number; readBy: string; results: Results }
  /** Tried, and not read: ours to look at, with nothing for the owner to do. */
  | { state: 'failed' };

/** What any refusal holds, under the status that goes with it. */
export interface Refusal {
  error:
    /** 400: the ID isn't one, or the body isn't a compressed recording. */
    | 'not-a-recording'
    /** 404: no such drive here, so send it. */
    | 'not-here'
    /** 405 */
    | 'no-such-call'
    /** 410: this version of the address is no longer served: the app has to be updated. */
    | 'app-too-old'
    /** 411: the body came without its length. */
    | 'no-length'
    /** 413 */
    | 'too-large'
    /** 429: the day's ceiling, or too many at once; Retry-After says when to try again, s. */
    | 'later'
    /** 500 */
    | 'ours';
}
