/**
 * How the screens move, as the design's Prototype plays them: which screen and popup are open, the first open, the
 * vehicle form, the pick and Get ready, the page before the device asks for location, a recording's results, the
 * example, and the garage they change. Pure, so each path can be walked in a test; the recorder's calls, the reading
 * and what is kept are the app's (App.tsx).
 */
import type { Layout, Power, SizeKind, Spot } from '@buttometer/format';

import type { StartRefusal } from './errors.ts';
import {
  type Answers,
  answersOf,
  blankAnswers,
  type Field,
  type PartKey,
  type Place,
  type Refusal,
  refusalHolds,
  type Sizes,
  toFix,
  vehicleFrom,
  vehicleLacks,
  withBox,
  withDrive,
  withPart,
  withPower,
  withTwoSizes,
} from './form.ts';
import { FIRST_SCREENS, type LocationRefusal } from './opening.ts';
import type { ChartView } from './results.ts';
import { type ListNote, offeredPick, pickLeadsTo, startingSpot } from './screen.ts';
import { type Garage, withoutVehicle, withRecordedOn, withVehicle } from './vehicles.ts';

/**
 * `first` is the six screens of the first open, `understand` the page after them (B49, B57); `reading` is a drive on
 * its way (B40); `licenses` is the list of the libraries in the app, and `license` one of them with its license (B73).
 */
export type Screen = 'first' | 'understand' | 'instructions' | 'location' | 'settings' | 'licenses' | 'license' | 'check' | 'vehicles' | 'form' | 'reading' | 'results' | 'answer';
export type Sheet = 'pick' | 'ready' | 'delete' | 'remove' | null;
/** What failed on the screen or popup that is open, said there (errors.ts), `browser` and `steps` under the link that didn't open; Start recording's is said as its refusals are. */
export type Failed = 'stop' | 'save' | 'remove' | 'browser' | 'steps';

export interface Form {
  mode: 'add' | 'edit';
  /** The vehicle being edited. */
  id?: string;
  /**
   * Where it was opened: the vehicles, the pick, the check screen with no vehicle saved, or an answer's note on the
   * axle ratio (B58). Save goes back to the vehicles or to the answer, or on to the pick; Cancel goes back where it
   * came from.
   */
  from: 'vehicles' | 'pick' | 'start' | 'answer';
  answers: Answers;
  /** What the last Save found missing, each marked until it is given (B53). */
  missing: Field[];
  /** The answer refused at the last Save, and why; it goes once its box is closed. */
  error: Refusal | null;
  /** Where the cursor is to go; a new one at each refused Save, so the form brings it into view again. */
  at: Place | null;
}

export interface Flow {
  screen: Screen;
  sheet: Sheet;
  /** Which of the six is showing, from 1. */
  page: number;
  /** B57: whether the box is ticked and whether Continue was refused; `alone`, with nothing to go back to. */
  understand: { ticked: boolean; refused: boolean; alone: boolean };
  form: Form | null;
  /** The vehicle chosen in the pick, and where its device goes; no spot until one is chosen (B32). */
  pickId: string | null;
  pickSpot: Spot | null;
  /** Not now was tapped on the page on location: the check screen says nothing was recorded (B49). */
  notNow: boolean;
  /** How the device's own prompt was answered, where that isn't enough to record by. */
  locationError: LocationRefusal | null;
  /** Why a recording couldn't start, above Start recording (B50). */
  startError: StartRefusal | null;
  failed: Failed | null;
  /** Why a delete didn't go through, at the top of the list. */
  listNote: ListNote | null;
  /** The library whose license is open, by its name (B73). */
  library: string | null;
  /** The drive waiting on its delete to be confirmed. */
  deleting: string | null;
  /** The vehicle waiting on its remove to be confirmed. */
  removingId: string | null;
  /** The recording being read, or whose results are open (B20). */
  results: string | null;
  /** The results open are the example's (B42), and the screen they were opened from. */
  example: Screen | null;
  /** The answer open from the results, by its own name (`answerId`), its chart's view, and the time touched on it, s (B34, B35). */
  answer: string | null;
  chartView: ChartView;
  touchAt: number | null;
}

const CLOSED: Flow = {
  screen: 'check', sheet: null, page: 1, understand: { ticked: false, refused: false, alone: true }, form: null, pickId: null, pickSpot: null, notNow: false,
  locationError: null, startError: null, failed: null, listNote: null, library: null, deleting: null, removingId: null, results: null, example: null, answer: null, chartView: 'time', touchAt: null,
};

/** The app as it opens (kept.ts says on what). The page to understand stands alone when the app opens on it. */
export function openingOn(screen: 'first' | 'understand' | 'check'): Flow {
  return { ...CLOSED, screen };
}

export interface State {
  flow: Flow;
  garage: Garage;
  /** Get ready comes before each recording (B50). */
  getReady: boolean;
  /** Precise location is allowed, as last seen: with it and no Get ready, the pick itself ends on Start recording. */
  allowed: boolean;
}

export type Action =
  | { type: 'firstNext' }
  | { type: 'firstBack' }
  | { type: 'firstSkip' }
  | { type: 'understandTick' }
  | { type: 'understandDone' }
  | { type: 'understandBack' }
  | { type: 'openInstructions' }
  | { type: 'openSettings' }
  | { type: 'openLicenses' }
  | { type: 'openLicense'; library: string }
  | { type: 'openVehicles' }
  | { type: 'back' }
  /** The switch in Settings, and "Don't show again" on Get ready: one setting. */
  | { type: 'toggleGetReady' }
  | { type: 'addVehicle' }
  | { type: 'editVehicle'; id: string }
  | { type: 'text'; field: 'name' | 'axle' | 'cylinders'; value: string }
  | { type: 'drive'; layout: Layout }
  | { type: 'power'; power: Power }
  | { type: 'part'; part: PartKey; on: boolean }
  | { type: 'tireBox'; end: keyof Sizes; box: number; value: string }
  | { type: 'tireKind'; kind: SizeKind }
  | { type: 'twoSizes'; on: boolean }
  | { type: 'save' }
  | { type: 'cancelForm' }
  | { type: 'askRemove'; id: string }
  | { type: 'removeIt' }
  | { type: 'cancelSheet' }
  | { type: 'start' }
  | { type: 'pick'; id: string }
  | { type: 'pickSpot'; spot: Spot }
  | { type: 'addFromPick' }
  | { type: 'pickNext' }
  | { type: 'readyBack' }
  /** Whether precise location is allowed, as the device says now. */
  | { type: 'allowed'; allowed: boolean }
  /** The device's own prompt, answered. */
  | { type: 'locationAnswered'; location: 'granted' | LocationRefusal }
  | { type: 'locationNotNow' }
  /** Start recording was tapped, and the recorder is being asked: the drive is on the vehicle picked. */
  | { type: 'startRecording' }
  | { type: 'started' }
  | { type: 'startRefused'; why: StartRefusal }
  /** What a tap asked for failed; null once it has worked. */
  | { type: 'failed'; what: Failed | null }
  | { type: 'reading'; file: string }
  | { type: 'read'; file: string }
  | { type: 'readFailed'; file: string; note: ListNote }
  | { type: 'openResults'; file: string }
  | { type: 'openExample' }
  | { type: 'openAnswer'; id: string }
  | { type: 'chartView'; view: ChartView }
  | { type: 'touch'; at: number | null }
  /** From an answer's note on the axle ratio to the vehicle's form, at the ratio (B58). */
  | { type: 'openRatio'; id: string }
  | { type: 'askDelete'; file: string }
  | { type: 'deleted' }
  | { type: 'deleteRefused'; note: ListNote };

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

/** What a screen says of the last tap, gone once another screen is opened from it. */
const SAID = { notNow: false, listNote: null, startError: null } as const;

const newForm = (from: Form['from']): Form => ({ mode: 'add', from, answers: blankAnswers(), missing: [], error: null, at: null });

function move(st: State, a: Action, env: Env): State {
  const { flow: f, garage: g } = st;
  const flow = (change: Partial<Flow>): State => ({ ...st, flow: { ...f, ...change } });
  const vehicle = (id: string | null | undefined) => g.vehicles.find((v) => v.id === id);
  const formOf = (id: string, from: Form['from']): Form => ({ ...newForm(from), mode: 'edit', id, answers: answersOf(vehicle(id)!) });
  /** The form after an answer changed: a refusal goes with its box, or with the answer it was of where `of` names it. */
  const answered = (answers: Answers, ...of: Field[]): State => {
    const form = f.form!;
    const holds = refusalHolds(form.error, answers) && !of.includes(form.error!.field);
    return flow({ form: { ...form, answers, error: holds ? form.error : null } });
  };
  const toUnderstand = () => flow({ screen: 'understand', understand: { ...f.understand, refused: false, alone: false } });

  switch (a.type) {
    // B49: the sixth's Next and every Skip go to the page to understand
    case 'firstNext':
      return f.page < FIRST_SCREENS.length ? flow({ page: f.page + 1 }) : toUnderstand();
    case 'firstBack':
      return flow({ page: Math.max(1, f.page - 1) });
    case 'firstSkip':
      return toUnderstand();
    // B57: ticked, it goes on for good; not ticked, it says what to do; Back, to the screen of the six it came from
    case 'understandTick':
      return flow({ understand: { ...f.understand, ticked: !f.understand.ticked, refused: false } });
    case 'understandDone':
      return f.understand.ticked ? flow({ screen: 'check' }) : flow({ understand: { ...f.understand, refused: true } });
    case 'understandBack':
      return f.understand.alone ? st : flow({ screen: 'first', understand: { ...f.understand, refused: false } });

    case 'openInstructions':
      return flow({ screen: 'instructions', ...SAID });
    case 'openSettings':
      return flow({ screen: 'settings', ...SAID });
    // B73: the libraries in the app, from Settings; one of them with its license; and back the way it came
    case 'openLicenses':
      return flow({ screen: 'licenses' });
    case 'openLicense':
      return f.screen === 'licenses' ? flow({ screen: 'license', library: a.library }) : st;
    case 'openVehicles':
      return flow({ screen: 'vehicles', ...SAID });
    case 'back':
      // A license goes back to the list of libraries, that to Settings, an answer to its results, the example's results
      // to where they were opened, the rest to the check screen.
      if (f.screen === 'license') return flow({ screen: 'licenses', library: null });
      if (f.screen === 'licenses') return flow({ screen: 'settings' });
      if (f.screen === 'answer') return flow({ screen: 'results', answer: null, touchAt: null });
      return flow({ screen: f.screen === 'results' && f.example ? f.example : 'check', results: null, example: null });
    case 'toggleGetReady':
      return { ...st, getReady: !st.getReady };

    case 'addVehicle':
      return flow({ screen: 'form', form: newForm('vehicles') });
    case 'editVehicle':
      return vehicle(a.id) ? flow({ screen: 'form', form: formOf(a.id, 'vehicles') }) : st;
    case 'text':
      return f.form ? answered({ ...f.form.answers, [a.field]: a.value }) : st;
    case 'drive':
      // B53: the drive and the power tick the parts afresh, so one picked again changes nothing.
      return !f.form || a.layout === f.form.answers.layout ? st : answered(withDrive(f.form.answers, a.layout), 'tireRear');
    case 'power':
      return !f.form || a.power === f.form.answers.power ? st : answered(withPower(f.form.answers, a.power));
    case 'part':
      return f.form ? answered(withPart(f.form.answers, a.part, a.on)) : st;
    case 'tireBox':
      return f.form ? answered({ ...f.form.answers, tire: withBox(f.form.answers.tire, a.end, a.box, a.value) }) : st;
    case 'tireKind':
      return f.form ? answered({ ...f.form.answers, tire: { ...f.form.answers.tire, kind: a.kind } }, 'tire', 'tireRear') : st;
    case 'twoSizes':
      return f.form ? answered({ ...f.form.answers, tire: withTwoSizes(f.form.answers.tire, a.on) }, 'tire', 'tireRear') : st;
    case 'save': {
      if (!f.form) return st;
      const { mode, answers, from } = f.form;
      const id = mode === 'edit' && f.form.id ? f.form.id : env.newId();
      const fix = toFix(answers, g.vehicles, id);
      if (fix) return flow({ form: { ...f.form, ...fix }, failed: null });
      const saved = vehicleFrom(answers, id, vehicle(id));
      const garage = withVehicle(g, saved, env.now());
      // B58: from an answer's note, back to that answer, which stays as it was read
      if (from === 'answer') return { ...st, garage, flow: { ...f, screen: 'answer', form: null } };
      // B11: with none saved, or from the pick, Save goes on to the pick with it selected; one that was picked already keeps its spot
      if (from !== 'vehicles') return { ...st, garage, flow: { ...f, screen: 'check', sheet: 'pick', pickId: id, pickSpot: mode === 'edit' ? f.pickSpot : startingSpot(saved), form: null } };
      return { ...st, garage, flow: { ...f, screen: 'vehicles', form: null } };
    }
    case 'cancelForm':
      if (f.form?.from === 'pick') return flow({ screen: 'check', sheet: 'pick', form: null });
      if (f.form?.from === 'start') return flow({ screen: 'check', form: null });
      if (f.form?.from === 'answer') return flow({ screen: 'answer', form: null });
      return flow({ screen: 'vehicles', form: null });
    case 'askRemove':
      // From the list, or the form of a saved vehicle.
      return vehicle(a.id) ? flow({ sheet: 'remove', removingId: a.id }) : st;
    case 'removeIt':
      if (!f.removingId) return st;
      return { ...st, garage: withoutVehicle(g, f.removingId), flow: { ...f, sheet: null, removingId: null, screen: f.form?.from === 'answer' ? 'answer' : 'vehicles', form: null } };
    case 'cancelSheet':
      return flow({ sheet: null, deleting: null, removingId: null, startError: null });

    case 'start': {
      // A recording is always on a vehicle: with none saved, one is added first (B11).
      if (g.vehicles.length === 0) return flow({ screen: 'form', form: newForm('start'), ...SAID });
      const first = offeredPick(g.vehicles);
      return flow({ sheet: 'pick', pickId: first, pickSpot: startingSpot(vehicle(first)), ...SAID });
    }
    case 'pick':
      // The spot moves to the one the picked vehicle starts on (B32).
      return flow({ pickId: a.id, pickSpot: startingSpot(vehicle(a.id)), startError: null });
    case 'pickSpot':
      return flow({ pickSpot: a.spot });
    case 'addFromPick':
      return flow({ sheet: null, screen: 'form', form: newForm('pick'), startError: null });
    case 'pickNext':
      return f.pickSpot ? afterPick(st) : st;
    case 'readyBack':
      return flow({ sheet: 'pick', startError: null });
    case 'allowed':
      return a.allowed === st.allowed ? st : { ...st, allowed: a.allowed };
    case 'locationAnswered': {
      if (a.location !== 'granted') return { ...flow({ screen: 'location', sheet: null, locationError: a.location }), allowed: false };
      const now: State = { ...st, allowed: true };
      if (f.screen !== 'location') return now;
      // B50: Get ready, or with that turned off the pick again, which now ends on Start recording
      return { ...now, flow: { ...f, screen: 'check', sheet: st.getReady ? 'ready' : 'pick', locationError: null, startError: null } };
    }
    case 'locationNotNow':
      return f.screen === 'location' ? flow({ screen: 'check', notNow: true, locationError: null }) : st;

    case 'startRecording': {
      const on = vehicle(f.pickId);
      if (!on || !f.pickSpot) return st;
      if (pickLeadsTo(st.allowed, st.getReady, vehicleLacks(on)) === 'form' || !st.allowed) return afterPick(st);
      // What was picked stays picked for the next one, refused or not.
      return { ...st, garage: withRecordedOn(g, on.id, f.pickSpot, env.now()), flow: { ...f, startError: null } };
    }
    case 'started':
      return flow({ screen: 'check', sheet: null, failed: null, ...SAID });
    case 'startRefused':
      return flow({ startError: a.why });
    case 'failed':
      // A Save that got as far as the device's storage has nothing left to mark.
      return flow({ failed: a.what, ...(a.what === 'save' && f.form ? { form: { ...f.form, missing: [], error: null } } : {}) });

    case 'reading':
      return flow({ screen: 'reading', results: a.file, example: null, answer: null, sheet: null, ...SAID });
    case 'read':
      // Read while its screen is up; left meanwhile, the results stay kept for the row.
      return f.screen === 'reading' && f.results === a.file ? flow({ screen: 'results' }) : st;
    case 'readFailed':
      return f.screen === 'reading' && f.results === a.file ? flow({ screen: 'check', results: null, listNote: a.note }) : st;
    case 'openResults':
      return flow({ screen: 'results', results: a.file, example: null, answer: null, sheet: null, ...SAID });
    case 'openExample':
      return flow({ screen: 'results', results: null, example: f.screen, answer: null, ...SAID });
    case 'openAnswer':
      return f.screen === 'results' ? flow({ screen: 'answer', answer: a.id, chartView: 'time', touchAt: null }) : st;
    case 'chartView':
      return f.screen === 'answer' ? flow({ chartView: a.view, touchAt: null }) : st;
    case 'touch':
      return f.screen === 'answer' ? flow({ touchAt: a.at }) : st;
    case 'openRatio':
      return f.screen === 'answer' && vehicle(a.id) ? flow({ screen: 'form', form: { ...formOf(a.id, 'answer'), at: { field: 'axle', box: null } } }) : st;
    case 'askDelete':
      return flow({ sheet: 'delete', deleting: a.file, listNote: null });
    case 'deleted':
      return flow({ sheet: null, deleting: null, listNote: null });
    case 'deleteRefused':
      return flow({ sheet: null, deleting: null, listNote: a.note });
  }

  /** B50, B53: after the pick: the form of a vehicle that lacks something, with that marked as Save marks it; the page on location while it isn't allowed; then Get ready. */
  function afterPick(s: State): State {
    const on = vehicle(f.pickId);
    if (!on) return s;
    const leads = pickLeadsTo(s.allowed, s.getReady, vehicleLacks(on));
    if (leads === 'form') {
      const form = formOf(on.id, 'pick');
      return flow({ screen: 'form', sheet: null, startError: null, form: { ...form, ...toFix(form.answers, g.vehicles, on.id) } });
    }
    if (leads === 'location') return flow({ screen: 'location', sheet: null, locationError: null, startError: null });
    return flow({ sheet: leads === 'ready' ? 'ready' : 'pick', startError: null });
  }
}

/**
 * What Android's Back button does: the screen's own way back, or nothing, where the app leaves as Android
 * leaves it (the check screen with no popup, and the first of what the app opens on).
 */
export function backAction(f: Flow): Action | null {
  if (f.sheet) return { type: f.sheet === 'ready' ? 'readyBack' : 'cancelSheet' };
  switch (f.screen) {
    case 'first':
      return f.page > 1 ? { type: 'firstBack' } : null;
    case 'understand':
      return f.understand.alone ? null : { type: 'understandBack' };
    case 'form':
      return { type: 'cancelForm' };
    case 'location':
      return { type: 'locationNotNow' };
    case 'check':
      return null;
    default:
      return { type: 'back' };
  }
}
