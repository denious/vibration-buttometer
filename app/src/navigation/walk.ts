/**
 * The walk through the app: the app itself, drawn on a page that isn't shown, on a device that isn't there
 * (phone.ts). It presses every control on the screen it stands on, and the device's Back, goes on from wherever each
 * one leads, and stops once nothing is left to press. What it finds is the map: every place the app can be, and
 * where each control leads from it.
 */
import { act } from 'react';

import type { View } from '../Phone.tsx';
import { loadGarage } from '../vehicles.ts';
import { type Circumstances, Device } from './phone.ts';

/** The device's Back, which every place has beside its own controls. */
export const PHONE_BACK = 'The phone’s Back';
/** The app left with the device's Home and come back to, which isn't a control and has no line on the map. */
export const AWAY = 'Away and back';
/** Where Reload leads, and where a walk ends. */
export const AGAIN = 'The app, opened again';

export interface Exit {
  /** The control, by what it says on screen. */
  control: string;
  /** What kind of control it is: the same one on each of many rows is one kind. */
  kind: string;
  /** The place it leads to. */
  to: Place;
  /** What it asked of the device, such as a page to open in the browser. */
  asked: string[];
  /** Whether anything at all came of it. */
  did: boolean;
}

export interface Place {
  /** Its name on the map; the same place with other words on it has the same name. */
  name: string;
  /** Its name with all that its controls or their ways can hang on. */
  key: string;
  view: View | null;
  /** What it says: its headings, its alerts and the states on its rows. */
  heading: string;
  said: string[];
  exits: Exit[];
  /** The controls seen here held back, such as a Start with no place chosen. */
  waiting: Set<string>;
  /** The controls with no name a screen reader can read. */
  unnamed: Set<string>;
}

interface Known {
  place: Place;
  kinds: Set<string>;
  todo: { control: string; kind: string; path: string[] }[];
}

interface Control {
  name: string;
  kind: string;
  el: HTMLElement | null;
  /** A choice already made, or the page already open: nothing to press. */
  set: boolean;
  /** Held back for now. */
  waits: boolean;
}

/** The app on a device: how the walk opens it, and what it drew last. */
export interface Stage {
  open(device: Device): Promise<HTMLElement>;
  close(): Promise<void>;
  view(): View | null;
  /** How often the app has drawn itself. */
  draws(): number;
}

/** The presses after which a walk opens the app afresh, so that the presses to any place stay few enough to read. */
const FAR = 150;
/** What opening the app costs, in presses: a place further on foot than by its own presses from the start is gone to afresh. */
const OPENING_COSTS = 4;
/** The check screen's controls that lead to nothing a drive has to do with. */
const NOT_THE_DRIVES = ['Vehicles', 'Settings', 'Start', 'How to run the test', 'See an example result'];

/**
 * What earlier walks found of each control, by its place and kind: whether it has ever done more than change the page
 * it is on. One that hasn't, such as the tire size in the vehicle form, is pressed on one device and let be on the
 * next, where only what leads somewhere can lead elsewhere.
 */
export type Leads = Map<string, boolean>;

export async function walk(is: Circumstances, stage: Stage, leads: Leads = new Map()): Promise<Place[]> {
  const known = new Map<string, Known>();
  const before = new Map(leads);
  let device!: Device;
  let page!: HTMLElement;
  let path: string[] = [];

  const open = async () => {
    await stage.close();
    device = new Device(is);
    page = await stage.open(device);
    await settled(device, stage);
    path = [];
  };

  const look = (): Known => {
    const seen = placeOf(stage.view(), page, device);
    let here = known.get(seen.key);
    if (!here) known.set(seen.key, (here = { place: seen, kinds: new Set(), todo: [] }));
    for (const said of seen.said) if (!here.place.said.includes(said)) here.place.said.push(said);
    if (here.place.name === AGAIN) return here;
    for (const t of here.todo) if (path.length < t.path.length && onward(t.control)) t.path = [...path];
    for (const c of controlsOf(page)) {
      if (c.waits) here.place.waiting.add(c.kind);
      if (c.el && !nameOf(c.el)) here.place.unnamed.add(c.name || c.el.outerHTML.slice(0, 80));
      if (is.drivesOnly && NOT_THE_DRIVES.includes(c.kind)) continue;
      if (c.set || c.waits || before.get(`${here.place.name} · ${c.kind}`) === false || here.kinds.has(c.kind + c.name) || (here.kinds.has(c.kind) && here.place !== seen)) continue;
      here.kinds.add(c.kind).add(c.kind + c.name);
      here.todo.push({ control: c.name, kind: c.kind, path: [...path] });
    }
    return here;
  };

  const onward = (control: string) => controlsOf(page).some((c) => c.name === control && !c.set && !c.waits);

  /** The first press of the shortest way from here, by what is known so far, to a place with something left to press, and how many it takes. */
  const toward = (from: Known): { first: string; far: number } | null => {
    const seen = new Set([from.place]);
    const queue = from.place.exits.filter((e) => onward(e.control)).map((e) => ({ first: e.control, at: e.to, far: 1 }));
    for (const { first, at, far } of queue) {
      if (seen.has(at)) continue;
      seen.add(at);
      if (known.get(at.key)?.todo.length) return { first, far };
      for (const e of at.exits) queue.push({ first, at: e.to, far: far + 1 });
    }
    return null;
  };

  await open();
  let here = look();
  // Presses in a row that found nothing new, on the way to somewhere.
  let idle = 0;
  for (;;) {
    let next = here.todo.find((t) => onward(t.control));
    const left = [...known.values()].flatMap((k) => k.todo.map((t) => ({ k, t }))).sort((a, b) => a.t.path.length - b.t.path.length)[0];
    if (!left) break;
    if (!next && idle < 25 && path.length < FAR) {
      const on = toward(here);
      if (on && on.far <= left.t.path.length + OPENING_COSTS) {
        await press(on.first, device, page, stage);
        path.push(on.first);
        here = look();
        idle++;
        continue;
      }
    }
    if (!next || path.length >= FAR) {
      await open();
      for (const control of left.t.path) await press(control, device, page, stage);
      path = [...left.t.path];
      here = look();
      if (here !== left.k) throw new Error(`On ${is.name}: the same presses (${path.join(', ')}) led to ${here.place.key} and not to ${left.k.place.key}`);
      next = left.t;
    }
    idle = 0;
    here.todo.splice(here.todo.indexOf(next), 1);
    const from = here;
    const { did, asked } = await press(next.control, device, page, stage);
    path.push(next.control);
    here = look();
    from.place.exits.push({ control: next.control, kind: next.kind, to: here.place, asked, did });
  }
  for (const { place } of known.values()) {
    for (const e of place.exits) {
      const on = `${place.name} · ${e.kind}`;
      leads.set(on, leads.get(on) || e.to !== place || !e.did || e.asked.length > 0);
    }
  }
  await stage.close();
  return [...known.values()].map((k) => k.place);
}

/** One press, as a finger does it: the control takes the cursor, and what comes of it is waited for. */
async function press(name: string, device: Device, page: HTMLElement, stage: Stage): Promise<{ did: boolean; asked: string[] }> {
  const c = controlsOf(page).find((x) => x.name === name);
  if (!c) throw new Error(`On ${device.is.name}: nothing here is called ${name}`);
  c.el?.focus();
  const before = shownOn(page);
  const asked = device.did.length;
  await act(async () => {
    if (name === PHONE_BACK) device.fire('backButton');
    else if (name === AWAY) device.fire('resume');
    else if (c.el instanceof HTMLInputElement && c.el.type === 'text') type(c.el, device);
    else if (c.el?.classList.contains('touchable')) touch(c.el, device);
    else c.el!.click();
  });
  await settled(device, stage);
  return { did: shownOn(page) !== before || device.did.length > asked, asked: device.did.slice(asked) };
}

/** Waits until the device has answered all it will and the screen has stopped changing. */
async function settled(device: Device, stage: Stage): Promise<void> {
  let quiet = 0;
  const since = performance.now();
  while (quiet < (device.held ? 6 : 2)) {
    if (performance.now() - since > 10_000) throw new Error(`On ${device.is.name}: the app never comes to rest, ${device.pending} calls unanswered after ${device.did.slice(-4).join(', ')}`);
    const before = stage.draws();
    await act(async () => void (await new Promise((done) => setImmediate(done))));
    quiet = stage.draws() === before && (device.held || !device.pending) ? quiet + 1 : 0;
  }
}

/** Everything a press can change: what is drawn, what is chosen or typed, and where the cursor is. */
function shownOn(page: HTMLElement): string {
  const inputs = [...page.querySelectorAll('input')].map((i) => `${i.value} ${i.checked}`);
  return [page.innerHTML, ...inputs, controlsOf(page).findIndex((c) => c.el === document.activeElement)].join('\n');
}

/** An answer typed in an empty box; a full one is emptied. Each name is another vehicle's. */
function type(input: HTMLInputElement, device: Device): void {
  const typed: Record<string, string> = { 'Tire size': 'LT265/70R17', 'Axle ratio': '3.42', Cylinders: '6' };
  const value = input.value ? '' : (typed[saidBy(input)] ?? `Test car ${++device.touches}`);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** A touch on a chart, each somewhere else along it. A page that isn't shown gives it no size, so it gets one. */
function touch(el: HTMLElement, device: Device): void {
  el.getBoundingClientRect = () => ({ left: 0, width: 300 }) as DOMRect;
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: (++device.touches * 37) % 300 }));
}

/** The name Android's accessibility tree is sure to get: an input's own, since a label alone left a switch with none. A chart to touch is a picture, named as one. */
function nameOf(el: HTMLElement): string {
  if (el.classList.contains('touchable')) return el.closest('[role="img"]')?.getAttribute('aria-label') ?? '';
  return el.getAttribute('aria-label') ?? (el instanceof HTMLInputElement ? '' : (el.textContent ?? '').trim());
}

/** What a control is called: its own name, else its label's words, else its own. */
function saidBy(el: HTMLElement): string {
  const label = el instanceof HTMLInputElement ? (el.labels?.[0] ?? el.closest('label')) : null;
  return (el.getAttribute('aria-label') ?? (label ?? el).textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** The controls a finger can reach: with a popup up, only its own. */
function controlsOf(page: HTMLElement): Control[] {
  const on = page.querySelector('[role="dialog"]') ?? page;
  const found = [...on.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [role="button"], [role="link"], .touchable')];
  const times = new Map<string, number>();
  const named = found.map((el): Control => {
    const said = saidBy(el) || (el.classList.contains('speed-area') ? 'The speed under the chart' : el.classList.contains('touchable') ? 'The chart' : '');
    const n = (times.get(said) ?? 0) + 1;
    times.set(said, n);
    const set = (el instanceof HTMLInputElement && el.type === 'radio' && el.checked) || el.getAttribute('aria-current') === 'step';
    return { name: n > 1 ? `${said} (${n})` : said, kind: kindOf(el, said), el, set, waits: el.matches(':disabled') };
  });
  return [...named, ...[PHONE_BACK, AWAY].map((name) => ({ name, kind: name, el: null, set: false, waits: false }))];
}

/** What the map calls a control: one name for the same control on each of many rows. */
function kindOf(el: HTMLElement, said: string): string {
  const is = (...names: string[]) => names.some((n) => el.classList.contains(n));
  if (is('rec-open')) return 'A recording’s row';
  if (is('row-delete')) return 'Delete, on a row';
  if (is('vehicle-edit')) return 'A vehicle’s row';
  if (is('vehicle-remove')) return 'Remove, on a row';
  if (is('answer-row')) return 'An answer’s row';
  if (is('guide-tab')) return said.replace(/^\d/, '');
  if (el instanceof HTMLInputElement && el.type === 'radio') {
    if (el.closest('.picks')) return 'A vehicle';
    const group = el.closest('fieldset, [role="radiogroup"]');
    return group?.querySelector('legend')?.textContent ?? 'Time or Speed';
  }
  return said;
}

/** Where the app is, from what it drew. `key` holds what the controls there, or where they lead, can hang on, and no more, or the walk would never end. */
function placeOf(view: View | null, page: HTMLElement, device: Device): Place {
  const texts = (selector: string) => [...page.querySelectorAll(selector)].map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim());
  const heading = texts('[role="dialog"] h2')[0] ?? texts('h1')[0] ?? '';
  const said = [...texts('h1, h2, [role="alert"], [role="status"], .alert, .row-state, .rec-plain, .lead, .readout')];
  const at = (name: string, ...more: unknown[]): Place => ({ name, key: [name, ...more.filter((m) => m !== null && m !== undefined && m !== false && m !== '')].join(' · '), view, heading, said, exits: [], waiting: new Set(), unnamed: new Set() });
  if (device.did.at(-1) === 'reloads') return at(AGAIN);
  if (!view) return at('Something went wrong', device.is.recording && 'while recording', texts('.address')[0]);
  const { flow: f, garage } = view;
  const saved = garage.vehicles.length ? 'with a vehicle' : 'no vehicle';
  const mail = view.noMail && page.querySelector('.address') ? 'no mail app' : null;
  const recording = !!view.status?.recording;
  const rows = view.list.some((r) => !r.recording) ? 'with recordings' : 'no recordings';
  const filled = f.form && (f.form.answers.name.trim() ? 'named' : 'no name');
  const opened = { vehicles: 'from Vehicles', pick: 'from the pick', start: 'from Start' };
  const storage = device.storage;
  // A vehicle the device couldn't keep is gone at the next open.
  const kept = loadGarage(storage).vehicles.length === garage.vehicles.length;
  const first = storage.getItem('buttometer.guide') ? null : 'the guide to come';
  const asks = !device.allowed && 'location to be asked for';
  switch (f.sheet) {
    case 'pick':
      return at('Which vehicle is this drive on?', f.pickSpot ? 'a place chosen' : 'no place yet', first, asks, view.busy && 'busy');
    case 'delete':
      return at('Delete this recording?', recording && 'while recording', view.busy && 'busy');
    case 'remove':
      return at(f.screen === 'form' ? 'Remove the vehicle?, from its form' : 'Remove the vehicle?, from Vehicles', f.failed);
  }
  const example = f.example && 'the example';
  switch (f.screen) {
    case 'first':
      return at('Why the app asks for location, at the first open');
    case 'location':
      return at('Why the app asks for location, at Start', view.busy && 'busy');
    case 'sending':
      return at('Each drive is sent, at the first open', view.keep ? 'kept' : 'not kept', f.failed);
    case 'settings':
      return at('Settings', view.keep ? 'kept' : 'not kept', f.failed);
    case 'check':
      return at(recording ? 'The check screen, recording' : 'The check screen', saved, rows, f.startError, f.listNote, f.failed, view.listFailed && 'no list', mail, !recording && first, !kept && 'not kept');
    case 'vehicles':
      return at('Vehicles', saved);
    case 'form':
      return at(f.form!.mode === 'edit' ? 'Edit the vehicle' : `Add a vehicle, ${opened[f.form!.from]}`, filled, f.failed);
    case 'guide':
      return at(`How to run the test, ${f.guide!.from === 'start' ? 'from Start' : 'from its link'}`, `page ${f.guide!.page}`, f.guide!.from === 'start' && asks, view.busy && 'busy');
    case 'reading':
      return at('A drive on its way', texts('[role="status"]')[0], texts('.lead')[0]);
    case 'results':
      return at('Results', example, view.results && 'unreadable' in view.results && view.results.unreadable, page.querySelector('.all-five') && 'all at five', mail);
    case 'answer':
      return at('An answer', example, page.querySelector('.plot') ? 'with a chart' : 'not checked', page.querySelectorAll('.chart input').length > 0 && `by ${f.chartView}`, f.touchAt !== null && 'touched');
    case 'how':
      return at('How it was read', example);
  }
}
