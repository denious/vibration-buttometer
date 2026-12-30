/**
 * Each way the app can fail that has no words of its own elsewhere, by its name, and every sentence said about it
 * (design blocker B48). The design's list is the same one, and a test holds the two together (errors.test.ts). The
 * rest of the app's failures say theirs where they are decided: location's in opening.ts, a delete's and how a
 * recording ended early in screen.ts, the vehicle form's in form.ts, why a drive wasn't read in way.ts.
 */
export const ERRORS = {
  /** Above Start recording, on Get ready or on the pick. */
  start: { text: 'The recording couldn’t be started. Tap Start recording to try again.' },
  /** Under Stop; the recording goes on. */
  stop: { text: 'The recording couldn’t be stopped. Tap Stop to try again. Recording ends automatically after an hour.' },
  /** In the list's place. */
  list: { text: 'The recordings couldn’t be loaded. They are saved on this device.' },
  /** On the recording's row; `text`, on the drive's own screen. */
  open: { row: 'Not sent: the recording couldn’t be opened. Tap to try again.', text: 'The recording couldn’t be opened. Tap it in Recordings to try again.' },
  /** The line of a drive waiting to be sent (B40), where a signal isn't what it waits for. */
  busy: { text: 'The server is unavailable. The drive will be sent automatically later.' },
  /** Above Save; `remove`, on the remove sheet. */
  save: { text: 'The vehicle couldn’t be saved: the device is out of space. Free some space, then tap Save.', remove: 'The vehicle couldn’t be removed. Tap Remove it to try again.' },
  /** Under the privacy policy's link; `steps`, under the steps', which is their address (B69). */
  browser: { text: 'No browser could open the privacy policy. It is at buttometer.ouspenski.com/privacy.', steps: 'No browser could open the steps. Open the address on another device.' },
  /** A page of its own; `recording`, with one under way. */
  screen: { text: 'This screen couldn’t be shown. Tap Reload.', recording: 'The recording continues.' },
  /** A page of its own, before anything else: app/public/too-old.html, which a web view too old for the app can draw. */
  'too-old-device': { text: 'This device needs a newer version of Android System WebView. Update it in the store, then open the app again.' },
} as const;

/** B50: why a recording can't start, said where Start recording was tapped, above it; `start` is the failure above. */
export type StartRefusal = 'off' | 'space' | 'sensor' | 'start';
const START_REFUSALS: Record<Exclude<StartRefusal, 'start'>, string> = {
  off: 'Location is turned off on this device. Turn it on to measure speed, then tap Start recording.',
  // The recorder's own floor, RecordingSession.SPACE_NEEDED_BYTES.
  space: 'Recording needs 200 MB of free space on this device. Free some space, then tap Start recording.',
  sensor: 'This device has no accelerometer and can’t record vibration.',
};
export function startErrorText(why: StartRefusal): string {
  return why === 'start' ? ERRORS.start.text : START_REFUSALS[why];
}

/** The failures that offer Report it. */
export type Reported = 'start' | 'stop' | 'list' | 'open' | 'screen';

/** Where Report it writes to, and what stands in its place on a device with no mail app. */
export const SUPPORT_ADDRESS = 'apps@ouspenski.com';

/** Report it's message: the failure's name and the app's version, and nothing else. Its owner reads it, and sends it or doesn't. */
export function reportText(name: string, version: string): string {
  return `${name}\nVibration Buttometer ${version}`;
}

/** The message as an address for the device's mail app. */
export function reportLink(name: Reported, version: string): string {
  return `mailto:${SUPPORT_ADDRESS}?body=${encodeURIComponent(reportText(name, version).replace(/\n/g, '\r\n'))}`;
}
