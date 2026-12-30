/** What opens outside the app: the privacy policy and the steps in the device's browser, and Report it's message in its mail app. */
import { Recorder } from '@buttometer/recorder';

import { version } from '../package.json';
import { type Reported, reportLink } from './errors.ts';

/** Whether anything on the device opened it. */
export async function openOutside(url: string): Promise<boolean> {
  try {
    return (await Recorder.openOutside({ url })).opened;
  } catch (e) {
    console.error(e);
    return false;
  }
}

export function report(name: Reported): Promise<boolean> {
  return openOutside(reportLink(name, version));
}
