import type { PluginListenerHandle } from '@capacitor/core';

/** What the phone's accelerometer delivered while it was read at its fastest. */
export interface RateReading {
  /** The sensor's name and maker, as the phone reports them; empty where there is none. */
  sensor: string;
  vendor: string;
  /** The shortest gap between samples the sensor claims, in microseconds; 0 where unknown. */
  minDelayUs: number;
  /** Samples received, and the span from the first to the last, in seconds. */
  samples: number;
  seconds: number;
  /** Samples per second, from the samples' own timestamps; 0 when fewer than two arrived. */
  rateHz: number;
}

/** The answers to the questions (S1), written into the recording's `profile` note. */
export type Profile = Record<string, string | number | boolean | null>;

/** What the check screen shows while recording, as of the last second. */
export interface RecorderStatus {
  recording: boolean;
  /** The recording's file name, 128 random bits as hex, which is the drive's ID on the server too; empty before the first. */
  file: string;
  seconds: number;
  samples: number;
  /** The rate over the last few hundred samples. */
  rateHz: number;
  gaps: number;
  gapSeconds: number;
  gpsFixes: number;
  /** A GPS fix in the last 3 seconds. */
  gpsFresh: boolean;
  /** The last GPS speed and its accuracy, in m/s; null before the first fix. */
  speed: number | null;
  speedAcc: number | null;
  /**
   * What stopped the recording, when a failure did, as a sentence the screen shows as it is; a full
   * phone is named plainly. The file holds an `error` note. Null otherwise.
   */
  error: string | null;
  /** How the last recording ended, as its `end` note says: `stop`, `limit`, `error` or `ended`. Null while recording. */
  stopped: string | null;
  /** Whether the phone's location is switched on. */
  locationOn: boolean;
  /** Where a recording stops itself, in seconds. */
  limitSeconds: number;
}

/**
 * One recording on the phone, with what its `end` note says. One cut off before its `end` is marked
 * `cutOff`, with the counts of its last `progress` note, or none if it never reached one.
 */
export interface RecordingEntry {
  file: string;
  bytes: number;
  recording: boolean;
  cutOff?: boolean;
  samples?: number;
  gps?: number;
  seconds?: number;
  rateHz?: number;
  gaps?: number;
  gapSeconds?: number;
  stopped?: string;
  /** What stopped it, where the recorder can name it from its `error` note: `space`, a full device. */
  failure?: 'space';
}

/**
 * Where a finished recording has got to on its way to the server. The native side sends it, with the app open or
 * closed and the device locked, and writes down each step before it takes it, so a stop at any moment loses nothing.
 */
export interface DriveSending {
  file: string;
  /**
   * `waiting`: not gone yet, and it goes by itself. `sending`: on its way now. `sent`: the server has it.
   * `refused`: the server won't take it. `unopened`: its recording couldn't be opened. The last two go again only by `send`.
   */
  state: 'waiting' | 'sending' | 'sent' | 'refused' | 'unopened';
  /** With `waiting`: no signal, a server that isn't taking drives now, or one that no longer speaks to an app this old. */
  why?: 'signal' | 'busy' | 'too-old';
  /** With `sending`: how much of it has gone, 0 to 1. */
  share?: number;
}

export interface RecorderPlugin {
  /**
   * What sending goes by, kept on the native side so that it holds with the app closed: the server's address, null for
   * a build that has none, and whether drives may be kept. Said at every open and at each change of the switch. A
   * drive goes under the switch as it stands when its upload begins.
   */
  setSending(options: { address: string | null; keep: boolean }): Promise<void>;
  /**
   * Sends a finished recording, or sends it again. One that has just ended goes without being asked for. `id` is the
   * drive's ID on the server, for a recording whose name isn't one. Resolves once it is written down as to be sent.
   * Rejects with `NO_RECORDING`, with `RECORDING` for the one in progress, with `NO_ID` where neither the name nor `id`
   * is one, and with `WRITE_FAILED`.
   */
  send(options: { file: string; id?: string }): Promise<void>;
  /** Every drive the native side has sent or is to send, until its result is kept or it is deleted. */
  sendings(): Promise<{ drives: DriveSending[] }>;
  /** Says `sendings` again at every change while the app is open; a share changes by whole percents. */
  addListener(event: 'sendings', listener: (now: { drives: DriveSending[] }) => void): Promise<PluginListenerHandle>;
  /**
   * Keeps a drive's result, `text`, in the app's own files, and reads it back. Only then is the recording deleted,
   * in a store build; a development build keeps every one. Rejects with `WRITE_FAILED`, the recording untouched.
   */
  keepResult(options: { file: string; text: string }): Promise<{ recording: 'deleted' | 'kept' }>;
  /** A kept result as it was given, or null where there is none. */
  result(options: { file: string }): Promise<{ text: string | null }>;
  /**
   * Deletes all the device holds of a drive for good: its recording, its result and what is known of its sending, which
   * stops if it is under way. Refuses the recording in progress, and rejects with `NO_RECORDING` where there is nothing.
   */
  deleteDrive(options: { file: string }): Promise<void>;
  /**
   * Starts recording, asking for location first. Rejects if one is already running, without precise
   * location, with location switched off, or with less free space than a recording at its limit needs.
   * `limitSeconds` shortens the limit and `spaceNeededBytes` raises the free space asked for, for
   * checking each; neither goes the other way.
   */
  start(options?: { profile?: Profile; limitSeconds?: number; spaceNeededBytes?: number }): Promise<{ file: string }>;
  /** Stops recording and closes the file; resolves with the last status. */
  stop(): Promise<RecorderStatus>;
  status(): Promise<RecorderStatus>;
  /** The recordings on the phone, newest first, and the folder they're in. */
  list(): Promise<{ recordings: RecordingEntry[]; folder: string }>;
  /**
   * Adds a note at the end of a finished recording: `key` a lower-case
   * name, `value` one line of JSON. Refuses the recording in progress.
   */
  addNote(options: { file: string; key: string; value: string }): Promise<void>;
  /** Whether precise location is allowed, without asking for it; anything but `granted` means Start asks. */
  checkPermissions(): Promise<{ location: string }>;
  /**
   * Asks for precise location without starting, from the app's page that explains it. Resolves whatever
   * the answer: `approximate` where precise was refused but approximate allowed.
   */
  askLocation(): Promise<{ location: 'granted' | 'approximate' | 'denied' }>;
  /**
   * Opens an address outside the app: a web page in the device's browser, a `mailto:` in its mail app. `opened` is
   * false where nothing on the device opens it.
   */
  openOutside(options: { url: string }): Promise<{ opened: boolean }>;
  /** Reads the accelerometer at its fastest for the given seconds and reports the rate it got. */
  measureRate(options: { seconds: number }): Promise<RateReading>;
}
