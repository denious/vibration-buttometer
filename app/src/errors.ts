/**
 * Each way the app can fail that has no words of its own elsewhere, by its name, and every sentence said about it
 * (design blocker B48). The design's list is the same one, and a test holds the two together (errors.test.ts). The
 * rest of the app's failures say theirs where they are decided: Start's refusals and a delete's in the recorder's own
 * words, the vehicle form's in vehicles.ts, how a recording ended early in screen.ts, why a drive wasn't read in way.ts.
 */
export const ERRORS = {
  /** Under Start. */
  start: { text: 'The recording couldn’t be started. Tap Start to try again.' },
  /** Under Stop; the recording goes on. */
  stop: { text: 'The recording couldn’t be stopped. Tap Stop to try again. It stops by itself at an hour.' },
  /** In the list's place. */
  list: { text: 'Your recordings couldn’t be shown. They’re still on this device.' },
  /** On the recording's row; `text`, on the drive's own screen. */
  open: { row: 'Not sent: the recording couldn’t be opened. Tap to try again.', text: 'The recording couldn’t be opened. To try again, tap its row in Recordings.' },
  /** The line of a drive waiting to be sent (B40), where a signal isn't what it waits for. */
  busy: { text: 'The server isn’t taking drives right now. The drive goes by itself later.' },
  /** Above Save; `remove`, on the remove sheet. */
  save: { text: 'The vehicle couldn’t be saved: the device is out of space. Free some space, then tap Save.', remove: 'The vehicle couldn’t be removed. Try again.' },
  /** Under the privacy policy's link. */
  browser: { text: 'No browser opened it. The policy is at buttometer.ouspenski.com/privacy.' },
  /** A page of its own; `recording`, with one under way. */
  screen: { text: 'Something went wrong.', recording: 'The recording goes on.' },
  /** A page of its own, before anything else: app/public/too-old.html, which a web view too old for the app can draw. */
  'too-old-device': { text: 'This device can’t show the app yet. Update Android System WebView in the store, then open the app again.' },
} as const;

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
