/**
 * What decides what the screens show, ported from the design's `Phone.dc.html`: the screens only draw. A start time
 * is milliseconds here, shown in the device's time zone, where the round's sample data writes it as text.
 */
import type { Spot } from '@buttometer/format';
import type { RecorderStatus, RecordingEntry } from '@buttometer/recorder';

import type { Vehicle } from './form.ts';
import { byLastUse } from './vehicles.ts';
import type { Way } from './way.ts';

const MPH_PER_MS = 2.236936;

export function clock(seconds: number): string {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function mph(ms: number | null | undefined): string {
  return ms == null ? '–' : `${(ms * MPH_PER_MS).toFixed(1)} mph`;
}

/**
 * A row of the list of drives: what the recorder said of its recording, with the vehicle and start time the app noted
 * at its start (design blocker B12). Every drive the app lists has both, with its recording or without (B71).
 */
export type ListRow = Pick<RecordingEntry, 'file' | 'recording' | 'cutOff' | 'seconds' | 'stopped' | 'failure'> & {
  vehicle: string;
  startedAt: number;
  /** Where its drive has got to (B40); none while it is recorded. */
  way?: Way;
};

const two = (n: number) => String(n).padStart(2, '0');

/** A start time as the device's clock shows it, `2026-12-04 10:30:13`. */
export function startedText(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}

/** A drive in the list is its vehicle, when it started and how long it ran. */
export function recordingTitle(r: ListRow): string {
  return r.vehicle;
}

export function lengthText(r: ListRow): string | null {
  return r.recording || r.seconds == null ? null : clock(r.seconds);
}

/** What a Delete button calls a drive: "2004 Chevy Silverado, 2026-12-04 10:30:13". */
export function recordingLabel(r: ListRow): string {
  return `${recordingTitle(r)}, ${startedText(r.startedAt)}`;
}

/**
 * How a recording ended, said only when it ended early, all in one pattern; the limit's stop as a plain line (B13).
 * The limit named is the one the recording ran under: its own length to the minute, since every limit is whole
 * minutes and the end note doesn't hold it. A recording made before the limit changed keeps its own.
 */
export function endLine(r: ListRow): { early: boolean; text: string } | null {
  if (r.recording) return null;
  if (r.cutOff) return { early: true, text: 'Stopped early: the app closed or the device shut off.' };
  if (r.stopped === 'ended') return { early: true, text: 'Stopped early by the device.' };
  if (r.stopped === 'error') return { early: true, text: r.failure === 'space' ? 'Stopped early: the device ran out of space.' : 'Stopped early by an error.' };
  if (r.stopped === 'limit') return { early: false, text: `Stopped at the ${clock(Math.round((r.seconds ?? 0) / 60) * 60)} limit.` };
  return null;
}

/** The check card: a drive to set up, or the recording under way. After Stop the drive is sent and read, then its results open. */
export function checkHeading(s: RecorderStatus | null): string {
  return s?.recording ? 'Recording' : 'Find what shakes your vehicle';
}

/** B50, B67: once it records, what is left to do before moving off; before that, nothing. */
export function checkLead(s: RecorderStatus | null): string | null {
  return s?.recording ? 'Secure the device before driving. Park, then tap Stop.' : null;
}
/** B50: nothing starts here, so it doesn't say Start: that is only on the tap that starts a recording. */
export const CHECK_BUTTON = 'Record a drive';

export function timeLine(s: RecorderStatus): string {
  return `${clock(s.seconds)} of ${clock(s.limitSeconds)}`;
}

export function timeShare(s: RecorderStatus): string {
  return `${Math.min(100, (100 * s.seconds) / s.limitSeconds).toFixed(1)}%`;
}

/** GPS while recording, as a mechanic reads it. */
export function gpsNow(s: RecorderStatus): string {
  return s.gpsFresh ? mph(s.speed) : s.gpsFixes ? 'Signal lost' : 'Waiting for a signal';
}

/** The only warning while recording. */
export function liveWarnings(s: RecorderStatus): string[] {
  return s.locationOn ? [] : ['Location is turned off. Turn it on to record your speed.'];
}

/** Delete is offered on a finished recording only, never the one in progress. */
export function canDelete(r: Pick<ListRow, 'recording'>): boolean {
  return !r.recording;
}

/** B3, B71: why a Delete didn't go through, at the top of the list. What is deleted is the drive: its result, and its recording where the device still has it. */
export type ListNote = 'fails' | 'gone';
export const LIST_NOTES: Record<ListNote, string> = {
  fails: 'The drive couldn’t be deleted. Tap Delete to try again.',
  gone: 'That drive was already deleted from this device.',
};

/**
 * B75: what stands under "Drives": `failed`, that the list couldn't be loaded; `rows`; `none`, that there are no
 * drives, said only once that is `known`; until then `unknown`, one empty line in the place of those words.
 */
export function listShows(list: readonly ListRow[], known: boolean, failed: boolean): 'failed' | 'rows' | 'none' | 'unknown' {
  return failed ? 'failed' : list.length ? 'rows' : known ? 'none' : 'unknown';
}

/** B42: the example drive, opened from the check screen, the sixth of the first screens and Instructions. It has no date, and no row. */
export const EXAMPLE = { title: '2004 Chevy Silverado', note: 'This is an example, not your vehicle.' } as const;

/** The pick selects the first by last use, the vehicle recorded on or saved last (B14); null with none saved. */
export function offeredPick(vehicles: readonly Vehicle[]): string | null {
  return byLastUse(vehicles)[0]?.id ?? null;
}

/** B32, B50: the three spots, as the pick asks. */
export const SPOTS: readonly { key: Spot; label: string }[] = [
  { key: 'rail', label: 'Seat rail' },
  { key: 'floor', label: 'Floor' },
  { key: 'frame', label: 'Frame' },
];
/** B50: a motorcycle or scooter starts on Frame; any other vehicle on the spot its last drive used, and on its first drive on none. */
export function startingSpot(vehicle: Vehicle | undefined): Spot | null {
  return !vehicle ? null : vehicle.layout === 'none' ? 'frame' : (vehicle.lastSpot ?? null);
}
/** B68: at large text, with Start recording and its line at the pick's foot, the vehicles and the spots scroll as one; otherwise the vehicles scroll by themselves, and the spots stay in view. */
export function pickScrollsAsOne(recordsHere: boolean, textScale: number): boolean {
  return recordsHere && textScale > 1.4;
}
/** B77: at the largest text, why a recording can't start ends what scrolls, right over the foot, which keeps its line and its button. With the reason there too, the foot was taller than the popup. */
export function refusalScrolls(textScale: number): boolean {
  return textScale > 1.6;
}
/** B32, B74: what each spot is, under the three. It stands whichever is chosen, and with none, so that nothing on the pick moves. */
export const SPOT_ASKED = 'Tie it to a seat rail, set it on the floor with a weight on it, or strap it to the frame.';

/**
 * B50: after the pick, the page on location where it is still to be allowed; then Get ready, before every recording;
 * with that turned off, the pick itself ends on Start recording. B53: a vehicle that `lacks` something required has
 * its form first.
 */
export function pickLeadsTo(allowed: boolean, getReady: boolean, lacks: boolean): 'form' | 'location' | 'ready' | 'record' {
  return lacks ? 'form' : !allowed ? 'location' : getReady ? 'ready' : 'record';
}

/**
 * B74: whether the pick's foot has the room of Start recording and the line over it. It goes by what doesn't change
 * while the pick is open, never by the vehicle picked, so that picking one moves nothing: one that lacks something
 * required has Next in Start recording's place, and the line's room stands empty.
 */
export function pickFootRecords(allowed: boolean, getReady: boolean): boolean {
  return pickLeadsTo(allowed, getReady, false) === 'record';
}

/** B20, B71: a finished drive's row opens its results, for good; the recording under way has none, so it can't be opened. */
export function opensResults(r: Pick<ListRow, 'recording'>): boolean {
  return !r.recording;
}

/** B15: where a refused Save scrolls the form: the field's label 16 px under the top of what shows, or as far as the form goes. */
export function refusalScroll(fieldTop: number, contentHeight: number, visibleHeight: number): number {
  return Math.max(0, Math.min(fieldTop - 16, contentHeight - visibleHeight));
}
