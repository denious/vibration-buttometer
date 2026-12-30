/** The reader on this device: the phone's recorder and storage, and the server at the address the app was built with. */
import { Recorder } from '@buttometer/recorder';
import type { DriveAnswer } from '@buttometer/format';
import { Capacitor } from '@capacitor/core';

import { Drives } from './drives.ts';
import { Reader } from './reader.ts';
import { ANSWER_KEYS } from './results.ts';
import { NO_SERVER, type Server, serverAt, standIn } from './server.ts';
import { loadGarage, vehicleOf } from './vehicles.ts';

const ADDRESS = (import.meta.env.VITE_SERVER as string | undefined) || null;

/** The example nearest the vehicle the drive was on, so that each kind of answer can be seen in the browser. */
async function exampleFor(id: string): Promise<Extract<DriveAnswer, { state: 'read' }>> {
  const on = vehicleOf(reader().drives.get(`${id}.csv`), loadGarage(localStorage).vehicles);
  const answer = await (on?.driveshaft && on.axle == null ? import('../../fixtures/answers/no-ratio.json') : on?.tireRear ? import('../../fixtures/answers/two-sizes.json') : import('../../fixtures/answers/pickup.json'));
  return answer.default as unknown as Extract<DriveAnswer, { state: 'read' }>;
}

function server(): Server {
  if (ADDRESS) return serverAt(ADDRESS, ANSWER_KEYS);
  return import.meta.env.DEV && !Capacitor.isNativePlatform() ? standIn(exampleFor) : NO_SERVER;
}

let one: Reader | null = null;

export function reader(): Reader {
  return (one ??= new Reader({ drives: new Drives(localStorage), store: localStorage, recorder: Recorder, server: server(), address: ADDRESS }));
}
