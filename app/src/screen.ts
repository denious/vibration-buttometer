/**
 * What decides what the screens show, ported from the design's `Phone.dc.html`: the screens only draw. A start time
 * is milliseconds here, shown in the device's time zone, where the round's sample data writes it as text.
 */
import type { RecorderStatus, RecordingEntry } from '@buttometer/recorder';

import { byLastUse, type Vehicle } from './vehicles.ts';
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
 * A row of the recordings list: the recorder's entry, with the vehicle and start time the app noted at its Start
 * (design blocker B12). Every recording the app lists has both.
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

/** A recording is its vehicle, when it started and how long it ran. */
export function recordingTitle(r: ListRow): string {
  return r.vehicle;
}

export function lengthText(r: ListRow): string | null {
  return r.recording || r.seconds == null ? null : clock(r.seconds);
}

/** What a Delete button calls a recording: "2004 Chevy Silverado, 2026-12-04 10:30:13". */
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
  if (r.stopped === 'ended') return { early: true, text: 'Stopped early by device.' };
  if (r.stopped === 'error') return { early: true, text: r.failure === 'space' ? 'Stopped early: the device ran out of space.' : 'Stopped early by an error.' };
  if (r.stopped === 'limit') return { early: false, text: `Stopped at the ${clock(Math.round((r.seconds ?? 0) / 60) * 60)} limit.` };
  return null;
}

/** The check card: ready, or the recording under way. After Stop the drive is sent and read, then its results open. */
export function checkHeading(s: RecorderStatus | null): string {
  return s?.recording ? 'Recording' : 'Ready to record';
}

export function checkLead(s: RecorderStatus | null): string {
  return s?.recording ? 'Drive the road test. Stop once you’re parked.' : 'Start while parked. The screen can go off while you drive.';
}

export function timeLine(s: RecorderStatus): string {
  return `${clock(s.seconds)} of ${clock(s.limitSeconds)}`;
}

export function timeShare(s: RecorderStatus): string {
  return `${Math.min(100, (100 * s.seconds) / s.limitSeconds).toFixed(1)}%`;
}

/** GPS while recording, as a mechanic reads it. */
export function gpsNow(s: RecorderStatus): string {
  return s.gpsFresh ? mph(s.speed) : s.gpsFixes ? 'Lost for now' : 'Waiting for a fix';
}

/** The only warning while recording. */
export function liveWarnings(s: RecorderStatus): string[] {
  return s.locationOn ? [] : ['Location is off. Turn it on; the speed comes from GPS.'];
}

/** Delete is offered on a finished recording only, never the one in progress. */
export function canDelete(r: Pick<ListRow, 'recording'>): boolean {
  return !r.recording;
}

/** B44: the page that says why comes before every time the device asks for location. Location switched off on the device is another matter, with no page. */
export function locationAsked(permission: string): boolean {
  return permission !== 'granted';
}

export const LOCATION_WORDS: readonly string[] = [
  'Vibration Buttometer collects location data, your road speed from GPS, to compare the vibration with your speed. It does this from the moment you tap Start until you tap Stop, even when the screen is off or the app is not in use.',
  'Your speed is sent with each drive so the drive can be read, and kept to improve how drives are read unless you turn that off.',
  'Your position is never saved or sent.',
];

/** B44: what the check screen says after "Not now" at Start. A refusal in the device's own prompt says its own, from the recorder. */
export const LOCATION_NOT_NOW =
  'Nothing was recorded: location isn’t allowed. Your speed comes from it, and every result is read against it. To record, tap Start, then Agree.';

/** B42: the example drive, opened from the check screen. It has no date, and no row. */
export const EXAMPLE = { title: '2004 Chevy Silverado', note: 'This is an example, not your vehicle.' } as const;

/** Start's pick selects the first by last use, the vehicle used or saved last (B14); null with none saved. */
export function offeredPick(vehicles: readonly Vehicle[]): string | null {
  return byLastUse(vehicles)[0]?.id ?? null;
}

/** B20: a finished recording's row opens its results; the one under way has none, so it can't be opened. */
export function opensResults(r: Pick<ListRow, 'recording'>): boolean {
  return !r.recording;
}

/** B15: where a refused Save scrolls the form: the field's label 16 px under the top of what shows, or as far as the form goes. */
export function refusalScroll(fieldTop: number, contentHeight: number, visibleHeight: number): number {
  return Math.max(0, Math.min(fieldTop - 16, contentHeight - visibleHeight));
}

/** A refusal says a sentence of its own, unless it has none: an empty name marks its box and keeps its line (B13). */
export function refusalShows(error: { message: string } | null): boolean {
  return !!error?.message;
}
