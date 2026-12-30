/** The reader on this device: the phone's recordings and storage, and the server at the address the app was built with. */
import { Recorder } from '@buttometer/recorder';
import type { DriveAnswer } from '@buttometer/format';
import { Capacitor } from '@capacitor/core';

import { Reader } from './reader.ts';
import { ANSWER_KEYS } from './results.ts';
import { NO_SERVER, type Server, serverAt, standIn } from './server.ts';
import { loadGarage, recordingNote, vehicleOf } from './vehicles.ts';

/** A refusal in the recorder's own words and code, which the screen shows as it is (faults.ts). */
function gone(): Error {
  return Object.assign(new Error('That recording is already gone from this device.'), { code: 'NO_RECORDING' });
}

/** A recording's text, fetched through the web view's own file server, so the bytes never cross the plugin's bridge. */
async function textOf(file: string): Promise<string> {
  // The browser's stand-in recorder keeps no files.
  if (!Capacitor.isNativePlatform()) return '# vibration-buttometer recording\n# format=1\nt,ax,ay,az,speed,speed_acc\n';
  const { recordings, folder } = await Recorder.list();
  if (!recordings.some((r) => r.file === file)) throw gone();
  let response: Response;
  try {
    response = await fetch(Capacitor.convertFileSrc(`${folder}/${file}`));
  } catch (cause) {
    // Not the network's failure, which would read as no signal.
    throw new Error(`Couldn't open ${file}`, { cause });
  }
  if (!response.ok) throw new Error(`Couldn't open ${file}: ${response.status}`);
  return response.text();
}

async function server(): Promise<Server> {
  const address = import.meta.env.VITE_SERVER as string | undefined;
  if (address) return serverAt(address, ANSWER_KEYS);
  if (import.meta.env.DEV && !Capacitor.isNativePlatform()) {
    const answers = await Promise.all([import('../../fixtures/answers/pickup.json'), import('../../fixtures/answers/two-sizes.json'), import('../../fixtures/answers/no-ratio.json')]);
    const [pickup, twoSizes, noRatio] = answers.map((a) => a.default as unknown as Extract<DriveAnswer, { state: 'read' }>);
    // The example nearest the vehicle the drive was on, so that each kind of answer can be seen.
    return standIn((id) => {
      const on = vehicleOf(recordingNote(localStorage, `${id}.csv`), loadGarage(localStorage).vehicles);
      return on?.driveshaft && on.axle == null ? noRatio : on?.tireRear ? twoSizes : pickup;
    });
  }
  return NO_SERVER;
}

let one: Promise<Reader> | null = null;

export function reader(): Promise<Reader> {
  one ??= server().then((s) => new Reader({ store: localStorage, server: s, text: textOf }));
  return one;
}
