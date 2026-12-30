/**
 * What the app says before a drive, ported from the design's `Phone.dc.html`: the six screens of the first open
 * (design blocker B49), the page to understand after them (B57), the page on location (B44) and the steps, on Get
 * ready and on Instructions (B50). The website's page of the steps says the same.
 */
import type { Spot } from '@buttometer/format';

/** Where to put the device, in one sentence, wherever it is said. */
const WHERE_IDEA = 'Fix the device to a solid surface near the vehicle’s frame, with nothing soft in between, so that it can’t move.';
/** Wherever the results' limits are said. */
export const A_GUIDE = 'The results are a guide, not a certified measurement.';

export interface FirstScreen {
  title: string;
  /** Said large. */
  words?: readonly string[];
  /** Said large, in a softer color. */
  quiet?: readonly string[];
  itemsLead?: string;
  items?: readonly { text: string; note?: string }[];
  /** The example's worst answers stand on it. */
  rows?: boolean;
}

/** B49: the six, in order. The Instructions page holds the same, with the steps where the fourth and the fifth stand. */
export const FIRST_SCREENS: readonly FirstScreen[] = [
  { title: 'Vibration Buttometer', words: ['Records your vehicle’s vibration during a drive and identifies which part is causing it.'], quiet: [A_GUIDE] },
  {
    title: 'What it checks',
    items: [{ text: 'Wheel and tire balance' }, { text: 'Tire out of round' }, { text: 'Brakes' }, { text: 'Driveshaft balance' }, { text: 'U-joints' }, { text: 'Axle joints' }],
  },
  {
    title: 'Have these vehicle details ready',
    items: [
      { text: 'Which wheels drive' },
      { text: 'Gas, diesel or electric' },
      { text: 'Tire size', note: 'It’s on the tire’s sidewall, such as 265/50R20.' },
      { text: 'With a driveshaft', note: 'Cylinder count. Axle ratio (optional).' },
    ],
  },
  {
    title: 'Where the device goes',
    words: [WHERE_IDEA],
    itemsLead: 'For example:',
    items: [{ text: 'Tied to a seat rail' }, { text: 'On the floor, with a weight on it' }, { text: 'Strapped to a motorcycle’s frame' }],
  },
  { title: 'Hands off', words: ['Tap Start recording, secure the device, then drive.', 'Don’t touch the device until you’re parked.'] },
  { title: 'What the results look like', words: ['Each part is rated from one to five stars, with the worst listed first.'], rows: true },
];
/** The first of them on Instructions, where the app's name heads the page already. */
export const WHAT_IT_DOES = 'What it does';
/** How many of the example's answers stand under the last. */
export const EXAMPLE_ROWS = 4;

/** B57: the page after the six, its lines on Instructions too. */
export const UNDERSTAND_TITLE = 'Your responsibility';
export const UNDERSTAND_LINES: readonly string[] = [
  'You alone decide where the device goes, how it is secured, and how and where you drive.',
  'We aren’t responsible for injury, damage or loss from using or misusing the app. This includes any caused by where the device is placed in or on the vehicle.',
  A_GUIDE,
];
export const UNDERSTAND_REFUSAL = 'Tick “I understand” to continue.';

/** B44, B49: right before the device asks for location. */
export const LOCATION_WORDS: readonly string[] = [
  'Vibration Buttometer collects location data to measure your road speed and compare it with the vibration. It collects from Start recording to Stop, including when the app is not in use or the screen is off.',
  'Your speed is sent with the drive, and kept unless you turn off Keep each drive in Settings.',
  'Your position is never saved or sent.',
];
export const LOCATION_TIP = 'When the device asks, select Precise and allow location access.';
/** B49, B50: where location isn't allowed. Refused in the device's prompt or left approximate, the page on location says so, where the last tap was; after Not now, the check screen does. */
export type LocationRefusal = 'denied' | 'approximate';
export const LOCATION_REFUSALS: Record<LocationRefusal | 'notNow', string> = {
  notNow: 'Not recorded. Location access is required to measure speed. Tap Record a drive, then Agree.',
  denied: 'Precise location is required to measure speed. Tap Agree and allow it, or allow it in the app’s settings under Permissions, Location.',
  approximate: 'Approximate location can’t measure speed. Tap Agree and select Precise, or turn on Use precise location in the app’s settings under Permissions, Location.',
};

// B50: the steps, in three parts.
const CUTTERS = 'Snips or scissors to cut the ties, never a knife or a box cutter';
/** The tools, for the spot picked on Get ready, and for all three on Instructions. */
export const NEEDS: Record<Spot | 'all', readonly string[]> = {
  rail: ['Two zip ties, or a magnet', CUTTERS],
  floor: ['A weight, such as a bag of rice'],
  frame: ['Straps, or zip ties', CUTTERS],
  all: ['Seat rail: two zip ties, or a magnet', 'Floor: a weight, such as a bag of rice', 'Frame: straps, or zip ties', CUTTERS],
};
export const WHERE = `${WHERE_IDEA} Keep it clear of the pedals and of anything that turns.`;
/** Said on Instructions alone; on Get ready the line over Start recording says it. */
export const HANDS_OFF = 'While parked, tap Start recording, then secure the device. Don’t touch it again until you’re parked.';
export const DRIVE_LEAD = 'Drive normally. Include:';
export const DRIVE_FOR: readonly string[] = ['A few steady speeds, up to 60 mph or more where legal', 'Moderate acceleration from a stop, twice or more', 'Moderate braking, three times or more'];
export const NEVER_TOUCH = 'Never touch the device while moving.';
/** The same for ties, straps, a weight and a magnet. */
export const PARKED = 'Release the device, then tap Stop.';
/** The address follows on the screen, broken only where it may be. */
export const STEPS_ELSEWHERE = 'To print these steps or open them on another device, go to';
export const STEPS_ADDRESS: readonly string[] = ['buttometer.', 'ouspenski.com/', 'steps'];
/** B50: right over every Start recording. */
export const LAST_TAP = 'Have your tools ready. After you tap Start recording, secure the device and don’t touch it until you’re parked.';
