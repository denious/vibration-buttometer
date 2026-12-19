/**
 * How the screens move, as the design's Prototype plays them: which screen and popup are open, the vehicle form,
 * Start's pick, the guide, the page before the device asks for location, a recording's results, the example, and
 * the garage they change. Pure, so each path can be
 * walked in a test; the recorder's calls, the reading and what is kept are the app's (App.tsx).
 */
import type { Spot } from '@buttometer/format';

import { AnswerError, BLANK, answersOf, type Garage, type VehicleAnswers, vehicleFrom, withChosen, withDrive, withoutVehicle, withSpot, withVehicle } from './vehicles.ts';
import { LOCATION_NOT_NOW, offeredPick } from './screen.ts';

/** `first` and `location` are one page, at the first launch and at Start (B44); `reading` is a drive on its way (B40). */
export type Screen = 'first' | 'location' | 'sending' | 'settings' | 'check' | 'vehicles' | 'form' | 'guide' | 'reading' | 'results' | 'answer' | 'how';
export type Sheet = 'pick' | 'delete' | 'remove' | null;
/** What failed on the screen or popup that is open, said there (errors.ts); Start's is said as its refusals are. */
export type Failed = 'stop' | 'save' | 'remove' | 'browser';

export interface Form {
  mode: 'add' | 'edit';
  /** The vehicle being edited. */
  id?: string;
  /**
   * Where it was opened: the vehicles, Start's pick, or Start itself with no vehicle saved. Save goes back to
   * the vehicles, or on to the pick; Cancel goes back where it came from.
   */
  from: 'vehicles' | 'pick' | 'start';
  answers: VehicleAnswers;
  /** The answer refused at the last Save, and why; it stays until the next Save. */
  error: { field: keyof VehicleAnswers; message: string } | null;
}

/**
 * The guide before recording (B18, B19): where the device goes, then the road test. Opened from Start, the first
 * time only, its last page ends in Start; from its link on the check screen, in Done.
 */
export interface Guide {
  page: 1 | 2;
  from: 'start' | 'link';
}

export interface Flow {
  screen: Screen;
  sheet: Sheet;
  form: Form | null;
  /** The vehicle chosen in Start's pick while it is open. */
  pickId: string | null;
  /** The recording waiting on its delete to be confirmed. */
  deleting: string | null;
  /** Start's refusal, or its failure, under Start. */
  startError: string | null;
  failed: Failed | null;
  /** A delete's refusal, at the top of the list. */
  listNote: string | null;
  /** The vehicle waiting on its remove to be confirmed. */
  removingId: string | null;
  guide: Guide | null;
  /** The recording being read, or whose results are open (B20). */
  results: string | null;
  /** The results open are the example's (B42). */
  example: boolean;
  /** Where the device is, as chosen in Start's pick; none until chosen (B32). */
  pickSpot: Spot | null;
  /** The answer open from the results, its chart's view, and the time touched on it, s (B34, B35). */
  answer: string | null;
  chartView: 'time' | 'speed';
  touchAt: number | null;
}

export const OPENING: Flow = {
  screen: 'check', sheet: null, form: null, pickId: null, deleting: null, startError: null, failed: null, listNote: null, removingId: null,
  guide: null, results: null, example: false, pickSpot: null, answer: null, chartView: 'time', touchAt: null,
};

/** The app's very first open: the first launch's screen, before anything else (B17). */
export const FIRST: Flow = { ...OPENING, screen: 'first' };

export interface State {
  flow: Flow;
  garage: Garage;
}

export type Action =
  | { type: 'openVehicles' }
  | { type: 'back' }
  | { type: 'addVehicle' }
  | { type: 'editVehicle'; id: string }
  | { type: 'field'; field: keyof VehicleAnswers; value: string }
  | { type: 'save' }
  | { type: 'cancelForm' }
  | { type: 'askRemove'; id: string }
  | { type: 'removeIt' }
  | { type: 'cancelSheet' }
  | { type: 'start' }
  | { type: 'pick'; id: string }
  | { type: 'pickSpot'; spot: Spot }
  | { type: 'addFromPick' }
  /** Start in the pick; `guide` when the guide is still to open on its own, the first time on this device. */
  | { type: 'startRecording'; guide?: boolean }
  /** The device will ask for location: the page that says why comes first (B44). */
  | { type: 'locationFirst' }
  | { type: 'locationNotNow' }
  /** The recording is under way. */
  | { type: 'started' }
  | { type: 'startRefused'; message: string }
  /** What a tap asked for failed; null once it has worked. */
  | { type: 'failed'; what: Failed | null }
  | { type: 'firstDone' }
  | { type: 'sendingDone' }
  | { type: 'openSettings' }
  | { type: 'openAnswer'; key: string }
  | { type: 'chartView'; view: 'time' | 'speed' }
  | { type: 'touch'; at: number | null }
  | { type: 'openGuide' }
  | { type: 'guideNext' }
  | { type: 'guidePage'; page: 1 | 2 }
  | { type: 'closeGuide' }
  | { type: 'guideStart' }
  | { type: 'reading'; file: string }
  | { type: 'read'; file: string }
  | { type: 'readFailed'; file: string; message: string }
  | { type: 'openResults'; file: string }
  | { type: 'openExample' }
  | { type: 'openHow' }
  | { type: 'askDelete'; file: string }
  | { type: 'deleted' }
  | { type: 'deleteRefused'; message: string };

/** What a tap needs from outside: a name for a vehicle being added, and the time, for its last use. */
export interface Env {
  newId(): string;
  now(): number;
}

/**
 * The state after one tap. A failure goes with the screen or popup it was said on; Stop's stays for as long as the
 * recording goes on, wherever the owner looks meanwhile.
 */
export function step(st: State, a: Action, env: Env): State {
  const next = move(st, a, env);
  const left = next.flow.screen !== st.flow.screen || next.flow.sheet !== st.flow.sheet;
  return left && a.type !== 'failed' && next.flow.failed && next.flow.failed !== 'stop' ? { ...next, flow: { ...next.flow, failed: null } } : next;
}

function move(st: State, a: Action, env: Env): State {
  const { flow: f, garage: g } = st;
  const flow = (change: Partial<Flow>): State => ({ garage: g, flow: { ...f, ...change } });
  switch (a.type) {
    case 'openVehicles':
      return flow({ screen: 'vehicles' });
    case 'back':
      // How it was read and an answer go back to their results; the rest to the check screen.
      if (f.screen === 'how' || f.screen === 'answer') return flow({ screen: 'results', answer: null, touchAt: null });
      return flow({ screen: 'check', results: null, example: false });
    case 'addVehicle':
      return flow({ screen: 'form', form: { mode: 'add', from: 'vehicles', answers: { ...BLANK }, error: null } });
    case 'editVehicle': {
      const v = g.vehicles.find((x) => x.id === a.id);
      if (!v) return st;
      return flow({ screen: 'form', form: { mode: 'edit', id: v.id, from: 'vehicles', answers: answersOf(v), error: null } });
    }
    case 'field':
      if (!f.form) return st;
      return flow({ form: { ...f.form, answers: a.field === 'layout' ? withDrive(f.form.answers, a.value) : { ...f.form.answers, [a.field]: a.value } } });
    case 'save': {
      if (!f.form) return st;
      const id = f.form.mode === 'edit' && f.form.id ? f.form.id : env.newId();
      let garage: Garage;
      try {
        garage = withVehicle(g, vehicleFrom(f.form.answers, g.vehicles, id), env.now());
      } catch (e) {
        if (!(e instanceof AnswerError)) throw e;
        return flow({ form: { ...f.form, error: { field: e.field, message: e.message } }, failed: null });
      }
      if (f.form.from !== 'vehicles') return { garage, flow: { ...f, screen: 'check', sheet: 'pick', pickId: id, pickSpot: spotOf(garage, id), form: null } };
      return { garage, flow: { ...f, screen: 'vehicles', form: null } };
    }
    case 'cancelForm':
      if (f.form?.from === 'pick') return flow({ screen: 'check', sheet: 'pick', form: null });
      if (f.form?.from === 'start') return flow({ screen: 'check', form: null });
      return flow({ screen: 'vehicles', form: null });
    case 'askRemove':
      // From the list, or the form of a saved vehicle.
      return g.vehicles.some((v) => v.id === a.id) ? flow({ sheet: 'remove', removingId: a.id }) : st;
    case 'removeIt':
      if (!f.removingId) return st;
      return { garage: withoutVehicle(g, f.removingId), flow: { ...f, sheet: null, removingId: null, screen: 'vehicles', form: null } };
    case 'cancelSheet':
      return flow({ sheet: null, deleting: null, removingId: null });
    case 'start':
      // A recording is always on a vehicle: with none saved, Start adds one first.
      if (g.vehicles.length === 0) {
        return flow({ screen: 'form', form: { mode: 'add', from: 'start', answers: { ...BLANK }, error: null }, startError: null, listNote: null });
      }
      return flow({ sheet: 'pick', pickId: offeredPick(g.vehicles), pickSpot: spotOf(g, offeredPick(g.vehicles)), startError: null, listNote: null });
    case 'pick':
      // The spot moves to the one the picked vehicle's last drive used, or none (B32).
      return flow({ pickId: a.id, pickSpot: spotOf(g, a.id) });
    case 'pickSpot':
      return flow({ pickSpot: a.spot });
    case 'addFromPick':
      return flow({ sheet: null, screen: 'form', form: { mode: 'add', from: 'pick', answers: { ...BLANK }, error: null } });
    case 'startRecording': {
      // A recording is on a vehicle, with its spot chosen (B32).
      if (!f.pickId || !g.vehicles.some((v) => v.id === f.pickId) || !f.pickSpot) return st;
      // What was picked stays picked for the next Start, refused or not, and through the guide, recorded or not.
      const garage = withSpot(withChosen(g, f.pickId, env.now()), f.pickId, f.pickSpot);
      if (a.guide) return { garage, flow: { ...f, sheet: null, startError: null, screen: 'guide', guide: { page: 1, from: 'start' } } };
      return { garage, flow: { ...f, sheet: null, startError: null } };
    }
    case 'locationFirst':
      return flow({ screen: 'location', sheet: null, guide: null, startError: null });
    case 'locationNotNow':
      // The first launch goes on to what is sent; at Start nothing is recorded, and the check screen says why (B44).
      if (f.screen === 'first') return flow({ screen: 'sending' });
      return f.screen === 'location' ? flow({ screen: 'check', startError: LOCATION_NOT_NOW }) : st;
    case 'started':
      return flow({ screen: 'check', startError: null, failed: null });
    case 'failed':
      // A Save that got as far as the device's storage has no refused answer left to say.
      return flow({ failed: a.what, ...(a.what === 'save' && f.form ? { form: { ...f.form, error: null } } : {}) });
    case 'startRefused':
      return flow({ screen: 'check', startError: a.message });
    case 'askDelete':
      return flow({ sheet: 'delete', deleting: a.file, listNote: null });
    case 'deleted':
      return flow({ sheet: null, deleting: null, listNote: null });
    case 'deleteRefused':
      return flow({ sheet: null, deleting: null, listNote: a.message });
    case 'firstDone':
      // After the device's prompt for location, what is sent (B36).
      return flow({ screen: 'sending' });
    case 'sendingDone':
      return flow({ screen: 'check' });
    case 'openSettings':
      return flow({ screen: 'settings', startError: null, listNote: null });
    case 'openAnswer':
      return f.screen === 'results' ? flow({ screen: 'answer', answer: a.key, chartView: 'time', touchAt: null }) : st;
    case 'chartView':
      return f.screen === 'answer' ? flow({ chartView: a.view, touchAt: null }) : st;
    case 'touch':
      return f.screen === 'answer' ? flow({ touchAt: a.at }) : st;
    case 'openGuide':
      return flow({ screen: 'guide', guide: { page: 1, from: 'link' }, startError: null, listNote: null });
    case 'guideNext':
      return f.guide ? flow({ guide: { ...f.guide, page: 2 } }) : st;
    case 'guidePage':
      return f.guide ? flow({ guide: { ...f.guide, page: a.page } }) : st;
    case 'closeGuide':
      // ✕ or Back on either page, or Done at the end of the guide from its link: back where it was opened, nothing
      // recorded; from Start, the pick with its selection.
      if (f.guide?.from === 'start') return flow({ screen: 'check', guide: null, sheet: 'pick' });
      return flow({ screen: 'check', guide: null });
    case 'guideStart':
      // The guide from Start ends in Start: recording begins on the vehicle picked.
      return f.guide?.from === 'start' ? flow({ screen: 'check', guide: null }) : st;
    case 'reading':
      return flow({ screen: 'reading', results: a.file, example: false, sheet: null, startError: null, listNote: null });
    case 'read':
      // Read while its screen is up; left meanwhile, the results stay kept for the row.
      return f.screen === 'reading' && f.results === a.file ? flow({ screen: 'results' }) : st;
    case 'readFailed':
      return f.screen === 'reading' && f.results === a.file ? flow({ screen: 'check', results: null, listNote: a.message }) : st;
    case 'openResults':
      return flow({ screen: 'results', results: a.file, example: false, sheet: null, startError: null, listNote: null });
    case 'openExample':
      return flow({ screen: 'results', results: null, example: true, startError: null, listNote: null });
    case 'openHow':
      return f.screen === 'results' ? flow({ screen: 'how' }) : st;
  }
}

/**
 * What Android's Back button does: the screen's own way back, or nothing, where the app leaves as Android
 * leaves it (the check screen with no popup).
 */
export function backAction(f: Flow): Action | null {
  if (f.sheet) return { type: 'cancelSheet' };
  if (f.screen === 'form') return { type: 'cancelForm' };
  if (f.screen === 'guide') return { type: 'closeGuide' };
  if (f.screen === 'location') return { type: 'locationNotNow' };
  if (f.screen === 'vehicles' || f.screen === 'settings' || f.screen === 'reading' || f.screen === 'results' || f.screen === 'answer' || f.screen === 'how') return { type: 'back' };
  return null;
}

/** The spot a vehicle's last drive used, which the pick starts on; none on its first drive (B32). */
function spotOf(g: Garage, id: string | null): Spot | null {
  return g.vehicles.find((v) => v.id === id)?.lastSpot ?? null;
}
