import { registerPlugin } from '@capacitor/core';

import type { RecorderPlugin } from './definitions';

const Recorder = registerPlugin<RecorderPlugin>('Recorder', {
  web: () => import('./web').then((m) => new m.RecorderWeb()),
});

export * from './definitions';
export { Recorder };
