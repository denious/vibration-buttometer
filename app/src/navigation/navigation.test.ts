// @vitest-environment happy-dom
/**
 * Every control in the app, pressed (walk.ts), on every kind of device and day that leads somewhere else (phone.ts):
 * nothing is dead, nothing is a dead end, the device's Back and the screen's own agree, nothing in the app is out of
 * reach, and the map (docs/navigation.md) says what the app does.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import page from '../../../docs/navigation.md?raw';
import { version } from '../../package.json';
import { ERRORS, reportLink, type Reported, startErrorText } from '../errors.ts';
import type { Failed, Form, Screen, Sheet } from '../flow.ts';
import { LOCATION_REFUSALS, UNDERSTAND_REFUSAL } from '../opening.ts';
import type { Tap, View } from '../Phone.tsx';
import { LIST_NOTES } from '../screen.ts';
import { STEPS_URL } from '../opening.ts';
import { PRIVACY_URL } from '../sending.ts';
import { rowState, unreadableTitle, type Way } from '../way.ts';
import { type Circumstances, Device, TODAY } from './phone.ts';
import { AGAIN, AWAY, type Exit, type Leads, PHONE_BACK, type Place, walk } from './walk.ts';

/** The device the app is on, what it drew last, how often, and every move its screens and its code have made. */
const now = vi.hoisted(() => ({ device: null as unknown as Device, view: null as View | null, draws: 0, moves: new Set<string>() }));

vi.mock('@buttometer/recorder', () => ({
  Recorder: new Proxy({}, { get: (_, call: keyof Device['recorder']) => now.device.recorder[call] }),
}));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (event: string, told: () => void) => now.device.listen(event, told),
    minimizeApp: async () => void now.device.did.push('leaves the app'),
  },
}));
vi.mock('../device.ts', () => ({ reader: () => now.device.reader }));
// Every library's row leads to the same page, so two of them stand for the list.
vi.mock('../licenses.ts', async (original) => {
  const real = await original<typeof import('../licenses.ts')>();
  return { ...real, NOTICES: { ...real.NOTICES, libraries: real.NOTICES.libraries.slice(0, 2) } };
});
vi.mock('../flow.ts', async (original) => {
  const real = await original<typeof import('../flow.ts')>();
  const step: typeof real.step = (state, action, env) => {
    now.moves.add(action.type);
    return real.step(state, action, env);
  };
  return { ...real, step };
});
vi.mock('../Phone.tsx', async (original) => {
  const real = await original<typeof import('../Phone.tsx')>();
  const Phone: typeof real.Phone = ({ view, act: told }) => {
    now.draws++;
    if (now.device.is.breaks) throw new Error('A screen that fails to draw');
    now.view = view;
    const seen = (t: Tap) => {
      now.moves.add(t.type);
      told(t);
    };
    return createElement(real.Phone, { view, act: seen });
  };
  return { ...real, Phone };
});

const { default: App } = await import('../App.tsx');
const { ErrorBoundary } = await import('../ErrorBoundary.tsx');

let root: Root | null = null;
const stage = {
  async open(device: Device) {
    now.device = device;
    now.view = null;
    vi.stubGlobal('localStorage', device.storage);
    const page = document.body.appendChild(document.createElement('div'));
    root = createRoot(page);
    await act(async () => root!.render(createElement(ErrorBoundary, null, createElement(App))));
    return page;
  },
  async close() {
    await act(async () => root?.unmount());
    root = null;
    document.body.replaceChildren();
  },
  view: () => now.view,
  draws: () => now.draws,
};

const FAULT = { message: 'A fault' };
/** Every answer the device, the recorder and the server can give that leads somewhere else. */
const DAYS: readonly Circumstances[] = [
  { name: 'a new phone', opened: 'never', location: 'asked' },
  { name: 'a phone in use', vehicles: 2, rows: ['opened', 'new', 'gps', 'short', 'vehicle', 'two sizes', 'no ratio', 'no ratio, its vehicle removed'] },
  { name: 'an app just updated, its vehicle without a tire size', opened: 'before', vehicles: 1, lacks: true, noBrowser: true },
  { name: 'a phone with no Get ready that asks for location', vehicles: 1, noGetReady: true, location: 'asked' },
  { name: 'a phone that is refused location', vehicles: 1, location: 'refused' },
  { name: 'a phone that allows only an approximate location', vehicles: 1, location: 'approximate' },
  { name: 'a recording that can’t be started', vehicles: 1, fails: { start: FAULT } },
  { name: 'a recording that can’t be started, with no Get ready and no mail app', vehicles: 1, noGetReady: true, noMail: true, fails: { start: FAULT } },
  { name: 'location switched off', vehicles: 1, fails: { start: { code: 'LOCATION_OFF', message: 'Off' } } },
  { name: 'too little room to record', vehicles: 1, fails: { start: { code: 'NO_SPACE', message: 'Full' } } },
  { name: 'a phone with no accelerometer', vehicles: 1, fails: { start: { code: 'NO_SENSOR', message: 'None' } } },
  { name: 'a recording already running at the last tap', vehicles: 1, fails: { start: { code: 'ALREADY_RECORDING', message: 'A recording is already running.' } } },
  { name: 'a recording that can’t be stopped', vehicles: 1, recording: true, fails: { stop: FAULT }, drivesOnly: true },
  { name: 'a recording that can’t be stopped, with no mail app', vehicles: 1, recording: true, noMail: true, fails: { stop: FAULT }, drivesOnly: true },
  { name: 'a recording that ended by itself before Stop', vehicles: 1, recording: true, fails: { stop: { code: 'NOT_RECORDING', message: 'Nothing is recording.' } }, drivesOnly: true },
  { name: 'a full phone with no browser and no mail app', vehicles: 1, rows: ['opened'], full: true, noBrowser: true, noMail: true, fails: { start: FAULT, deleteDrive: { code: 'DELETE_FAILED', message: 'Couldn’t delete the recording.' } } },
  { name: 'an app just updated, whose recordings can’t be listed', vehicles: 1, rows: ['opened'], updated: true, fails: { list: FAULT } },
  { name: 'an app just updated, with drives read and one waiting', vehicles: 1, rows: ['new', 'not sent', 'gps'], updated: true, drivesOnly: true },
  { name: 'recordings that can’t be listed, on an app with its own list', vehicles: 1, rows: ['opened'], fails: { list: FAULT }, drivesOnly: true },
  { name: 'a result that can’t be read off the device', vehicles: 1, rows: ['opened'], fails: { result: FAULT }, drivesOnly: true },
  { name: 'a drive already there when a recording runs', vehicles: 1, rows: ['opened'], recording: true, drivesOnly: true },
  { name: 'no signal', vehicles: 1, rows: ['not sent'], recording: true, server: 'no signal', drivesOnly: true },
  { name: 'a busy server', vehicles: 1, recording: true, server: 'busy', drivesOnly: true },
  { name: 'an app too old for the server', vehicles: 1, recording: true, server: 'app too old', drivesOnly: true },
  { name: 'a drive long in the reading', vehicles: 1, recording: true, server: 'still reading', drivesOnly: true },
  { name: 'a drive being read', vehicles: 1, recording: true, server: 'reading', drivesOnly: true },
  { name: 'a drive being sent', vehicles: 1, recording: true, server: 'upload under way', drivesOnly: true },
  { name: 'a drive the server couldn’t read', vehicles: 1, rows: ['not read'], recording: true, server: 'fails', drivesOnly: true },
  { name: 'a recording that can’t be opened', vehicles: 1, rows: ['not opened'], recording: true, file: 'damaged', drivesOnly: true },
  { name: 'a recording that can’t be opened, with no mail app', vehicles: 1, recording: true, noMail: true, file: 'damaged', drivesOnly: true },
  { name: 'a recording gone before it was sent', vehicles: 1, rows: ['not read'], recording: true, file: 'gone', drivesOnly: true },
  { name: 'a screen that fails to draw', breaks: true },
  { name: 'a screen that fails to draw while recording, with no mail app', breaks: true, recording: true, noMail: true },
];

const walks = new Map<string, Place[]>();
beforeAll(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // The clock stands still, so a walk can be done again press by press.
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'], now: TODAY });
  vi.spyOn(window.location, 'reload').mockImplementation(() => void now.device.did.push('reloads'));
  // The faults given are the ones asked for.
  for (const said of ['error', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
  const leads: Leads = new Map();
  for (const is of DAYS) walks.set(is.name, await walk(is, stage, leads));
}, 300_000);
afterAll(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Each place of each walk, for a fault to be named by. */
const everywhere = () => [...walks].flatMap(([day, places]) => places.filter((p) => p.name !== AGAIN).map((place) => ({ day, place })));
const presses = () => everywhere().flatMap(({ day, place }) => place.exits.map((exit) => ({ day, place, exit })));
const named = ({ day, place, exit }: { day: string; place: Place; exit?: Exit }) => `${day}: ${place.key}${exit ? `: ${exit.control}` : ''}`;

/** A place by its screen: the check screen is one, recording or not. */
const screenOf = (p: Place) => p.name.replace(', recording', '');
/** A place as the map has it: the first screens are one there. */
const onMap = (name: string) => name.replace(/, \d of \d$/, '');
/** The places the app can open on, or fall to: the device's Back leaves the app from them. */
const GROUND = ['The first screens, 1 of 6', 'Your responsibility, alone', 'The check screen', 'Something went wrong'];
const WAYS_BACK = ['Back', 'Cancel', 'Close', 'Keep it', 'Not now'];

describe('every control', () => {
  it('does something, wherever it is', () => {
    const dead = presses().filter(({ exit }) => !exit.did && exit.control !== AWAY);
    expect(dead.map(named)).toEqual([]);
  });

  it('has a name that a screen reader gets', () => {
    expect(everywhere().flatMap(({ place }) => [...place.unnamed].map((name) => `${place.name}: ${name}`))).toEqual([]);
  });

  it('that waits for something comes free', () => {
    const pressed = new Set(presses().map(({ place, exit }) => `${place.name}: ${exit.kind}`));
    const never = everywhere().flatMap(({ place }) => [...place.waiting].map((kind) => `${place.name}: ${kind}`)).filter((x) => !pressed.has(x));
    expect(never).toEqual([]);
  });

  it('that opens something outside the app opens the privacy policy, the steps, or a message of its own failure', () => {
    const opened = new Set(presses().flatMap(({ exit }) => exit.asked).flatMap((a) => /^(?:opens|has nothing to open) (.*)/.exec(a)?.[1] ?? []));
    const reported = Object.keys({ start: true, stop: true, list: true, open: true, screen: true } satisfies Record<Reported, true>) as Reported[];
    expect([...opened].sort()).toEqual([PRIVACY_URL, STEPS_URL, ...reported.map((name) => reportLink(name, version))].sort());
  });
});

describe('every screen and popup', () => {
  it('has a title', () => {
    expect(everywhere().filter(({ place }) => !place.heading).map(named)).toEqual([]);
  });

  it('leads to the check screen by its own controls, without the device’s Back', () => {
    const stuck = [...walks].flatMap(([day, places]) => {
      const out = new Set(places.filter((p) => screenOf(p) === 'The check screen' || p.name === AGAIN));
      for (let grew = true; grew; ) {
        grew = false;
        for (const p of places) {
          if (out.has(p) || !p.exits.some((e) => e.control !== PHONE_BACK && e.control !== AWAY && out.has(e.to))) continue;
          out.add(p);
          grew = true;
        }
      }
      return places.filter((p) => !out.has(p)).map((place) => named({ day, place }));
    });
    expect(stuck).toEqual([]);
  });

  it('is where it was after the app is left and come back to', () => {
    const moved = presses().filter(({ place, exit }) => exit.control === AWAY && exit.to !== place);
    expect(moved.map(named)).toEqual([]);
  });
});

describe('the device’s Back', () => {
  const back = (p: Place) => p.exits.find((e) => e.control === PHONE_BACK)!;

  it('leaves the app from the screens it opens on, as Android leaves one', () => {
    const wrong = everywhere().filter(({ place }) => GROUND.includes(screenOf(place)) && !back(place).asked.includes('leaves the app'));
    expect(wrong.map(named)).toEqual([]);
  });

  it('goes where the screen’s own way back goes, and every other screen has one', () => {
    const wrong = everywhere().filter(({ place }) => {
      if (GROUND.includes(screenOf(place))) return false;
      const own = place.exits.filter((e) => WAYS_BACK.includes(e.control));
      return own.length !== 1 || screenOf(own[0].to) !== screenOf(back(place).to) || screenOf(own[0].to) === screenOf(place);
    });
    expect(wrong.map(named)).toEqual([]);
  });

  it('goes back to where the screen was opened from', () => {
    const openers = new Map<string, Set<string>>();
    for (const { place, exit } of presses()) {
      if (exit.control === PHONE_BACK || WAYS_BACK.includes(exit.control)) continue;
      openers.set(screenOf(exit.to), (openers.get(screenOf(exit.to)) ?? new Set()).add(screenOf(place)));
    }
    const wrong = everywhere().filter(({ place }) => {
      // Without location there is nothing to pick again for: it goes to the check screen, which says why (B44).
      if (GROUND.includes(screenOf(place)) || place.name === 'Location access is required') return false;
      return !openers.get(screenOf(place))?.has(screenOf(back(place).to));
    });
    expect(wrong.map(named)).toEqual([]);
  });
});

describe('nothing is out of reach', () => {
  const seen = <K extends string>(all: Record<K, true>, of: (v: View) => K | null | undefined) => {
    const found = new Set(everywhere().flatMap(({ place }) => (place.view ? [of(place.view)] : [])));
    expect((Object.keys(all) as K[]).filter((k) => !found.has(k))).toEqual([]);
  };
  const said = () => new Set(everywhere().flatMap(({ place }) => place.said));

  it('every screen, popup and failure', () => {
    seen<Screen>({ first: true, understand: true, instructions: true, location: true, settings: true, licenses: true, license: true, check: true, vehicles: true, form: true, reading: true, results: true, answer: true }, (v) => v.flow.screen);
    seen<NonNullable<Sheet>>({ pick: true, ready: true, delete: true, remove: true }, (v) => v.flow.sheet);
    seen<Failed>({ stop: true, save: true, remove: true, browser: true, steps: true }, (v) => v.flow.failed);
    seen<Form['from']>({ vehicles: true, pick: true, start: true, answer: true }, (v) => v.flow.form?.from);
    seen<Form['mode']>({ add: true, edit: true }, (v) => v.flow.form?.mode);
  });

  it('every move the screens can make', () => {
    const moves: Record<Tap['type'], true> = {
      firstNext: true, firstBack: true, firstSkip: true, understandTick: true, understandDone: true, understandBack: true, openInstructions: true, openSettings: true, openLicenses: true, openLicense: true, openVehicles: true,
      back: true, toggleGetReady: true, addVehicle: true, editVehicle: true, text: true, drive: true, power: true, part: true, tireBox: true, tireKind: true, twoSizes: true, save: true,
      cancelForm: true, askRemove: true, removeIt: true, cancelSheet: true, start: true, pick: true, pickSpot: true, addFromPick: true, pickNext: true, readyBack: true, allowed: true,
      locationAnswered: true, locationNotNow: true, startRecording: true, started: true, startRefused: true, failed: true, reading: true, read: true, readFailed: true, openResults: true,
      openExample: true, openAnswer: true, chartView: true, touch: true, openRatio: true, askDelete: true, deleted: true, deleteRefused: true, stop: true, deleteIt: true,
      locationAgree: true, openRow: true, toggleKeep: true, openPrivacy: true, openSteps: true, listAgain: true, report: true,
    };
    expect(Object.keys(moves).filter((m) => !now.moves.has(m))).toEqual([]);
  });

  it('every sentence about a failure, but the one for a device too old to draw the app', () => {
    const { 'too-old-device': _, ...drawn } = ERRORS;
    const starts = (['off', 'space', 'sensor'] as const).map(startErrorText);
    const all = said();
    const every = [...Object.values(drawn).flatMap((e) => Object.values(e)), ...starts, ...Object.values(LOCATION_REFUSALS), ...Object.values(LIST_NOTES), UNDERSTAND_REFUSAL];
    expect(every.filter((text) => !all.has(text))).toEqual([]);
  });

  it('every state of a drive, on its row and on its own screen', () => {
    const ways: Way[] = [
      { state: 'sending', share: 0.4 }, { state: 'reading' }, { state: 'still' }, { state: 'waiting' }, { state: 'too-old' }, { state: 'failed' }, { state: 'open' },
      { state: 'in', isNew: true }, { state: 'in', unreadable: 'gps' }, { state: 'in', unreadable: 'short' }, { state: 'in', unreadable: 'vehicle' },
    ];
    const all = said();
    expect(ways.map((way) => rowState(way)!.text).filter((text) => !all.has(text))).toEqual([]);
    expect((['gps', 'ours', 'open'] as const).map(unreadableTitle).filter((text) => !all.has(text))).toEqual([]);
  });
});

describe('the map', () => {
  /** Where a press leads, as the map says it. */
  const leadsTo = (place: Place, { asked, to }: Exit): string => {
    if (asked.includes('leaves the app')) return 'leaves the app';
    if (asked.some((a) => a.startsWith('opens http'))) return 'the device’s browser';
    if (asked.some((a) => a.startsWith('opens mailto'))) return 'the device’s mail app';
    if (onMap(to.name) === onMap(place.name)) return 'stays';
    // A recording under way goes on under every other screen: the map names it where a press starts or ends one.
    return onMap(asked.some((a) => a.endsWith('s recording')) ? to.name : screenOf(to));
  };

  /** What is so and isn't written, and what is written and isn't so. */
  const compare = (walked: Set<string>, written: Set<string>) => {
    expect({ notOnTheMap: [...walked].filter((x) => !written.has(x)), notSo: [...written].filter((x) => !walked.has(x)) }).toEqual({ notOnTheMap: [], notSo: [] });
  };

  it('has a line for every control wherever it leads, and none that isn’t so', () => {
    const rows = page.split('\n').filter((line) => line.startsWith('| ') && line.split(' | ').length === 4 && !line.startsWith('| On |'));
    const written = new Set(
      rows.flatMap((line) => {
        const [on, press, to] = line.slice(2).split(' | ');
        return on.split(' / ').flatMap((o) => press.split(' / ').flatMap((p) => to.split(' / ').map((t) => `${o}: ${p} → ${t}`)));
      }),
    );
    const walked = presses().filter(({ exit }) => exit.control !== AWAY);
    compare(new Set(walked.map(({ place, exit }) => `${onMap(place.name)}: ${exit.kind} → ${leadsTo(place, exit)}`)), written);
  });

  it('draws every way on, and none that isn’t so', () => {
    const drawing = /```mermaid\n([\s\S]*?)```/.exec(page)![1];
    const names = new Map([...drawing.matchAll(/(\w+)\["([^"]+)"\]/g)].map(([, id, name]) => [id, name]));
    const drawn = new Set([...drawing.matchAll(/^ {2}(\w+)(?:\["[^"]+"\])? -->\|[^|]+\| (\w+)/gm)].map(([, from, to]) => `${names.get(from)} → ${names.get(to)}`));
    const on = presses().filter(({ place, exit }) => ![PHONE_BACK, AWAY, ...WAYS_BACK].includes(exit.control) && onMap(exit.to.name) !== onMap(place.name) && exit.to.name !== AGAIN);
    // Whatever ends on the check screen is a way back as well, such as a recording gone from the device; all but the first time there.
    const ways = on.filter(({ place, exit }) => leadsTo(place, exit) !== 'The check screen' || exit.control === 'Continue');
    compare(new Set(ways.map(({ place, exit }) => `${onMap(place.name)} → ${leadsTo(place, exit)}`)), drawn);
  });
});
