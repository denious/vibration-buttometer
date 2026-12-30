/** B42: the example drive's answers, as the server gives them; the last of the first screens and Instructions show its worst. */
import type { DriveReading } from '@buttometer/format';

import example from '../../fixtures/answers/example.json';

export const EXAMPLE_RESULTS = example.results as unknown as DriveReading;
