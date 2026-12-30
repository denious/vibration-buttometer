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

export interface RecorderPlugin {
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
  /** Deletes a finished recording from the phone for good. Refuses the recording in progress. */
  deleteRecording(options: { file: string }): Promise<void>;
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
