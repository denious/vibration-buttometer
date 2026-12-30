import { describe, expect, it } from 'vitest';

import { type Action, backAction, type Failed, openingOn, type State, step } from './flow.ts';
import type { Vehicle } from './form.ts';
import { FIRST_SCREENS } from './opening.ts';
import { chosenVehicle } from './vehicles.ts';

// The paths of the design's rounds, from the Prototype's opening: two vehicles, each with the spot of its last drive.
const SILVERADO: Vehicle = {
  id: 'silverado', name: '2004 Chevy Silverado', layout: 'rear', power: 'gas', driveshaft: true, halfShafts: 'none', tire: '245/75R16', tireRear: null, axle: 4.1, cylinders: 8, transmission: null, usedAt: 2, lastSpot: 'rail',
};
const ROGUE: Vehicle = {
  id: 'rogue', name: '2016 Nissan Rogue', layout: 'awd', power: 'gas', driveshaft: true, halfShafts: 'both', tire: '225/65R17', tireRear: null, axle: null, cylinders: 4, transmission: null, usedAt: 1, lastSpot: 'floor',
};
const CLOSED = openingOn('check');
const OPENED: State = { flow: CLOSED, garage: { vehicles: [SILVERADO, ROGUE], chosen: 'silverado' }, getReady: true, allowed: true };
const NEW: State = { flow: openingOn('first'), garage: { vehicles: [], chosen: null }, getReady: true, allowed: false };

function walk(from: State, ...taps: Action[]): State {
  let n = 0;
  return taps.reduce((st, a) => step(st, a, { newId: () => `new${++n}`, now: () => 1000 + n }), from);
}
const at = (st: State) => [st.flow.screen, st.flow.sheet];
const text = (field: 'name' | 'axle' | 'cylinders', value: string): Action => ({ type: 'text', field, value });
const size = (...boxes: string[]): Action[] => boxes.map((value, box) => ({ type: 'tireBox', end: 'front', box, value }));
/** A whole new vehicle typed into the form. */
const CIVIC: Action[] = [text('name', '2019 Honda Civic'), { type: 'drive', layout: 'front' }, { type: 'power', power: 'gas' }, ...size('215', '55', '16')];

describe('the first open (B49, B57)', () => {
  it('six screens, back and forth, with nothing before the first', () => {
    const second = walk(NEW, { type: 'firstNext' });
    expect([second.flow.screen, second.flow.page]).toEqual(['first', 2]);
    expect(walk(second, { type: 'firstBack' }, { type: 'firstBack' }).flow.page).toBe(1);
    const sixth = walk(NEW, ...FIRST_SCREENS.slice(1).map((): Action => ({ type: 'firstNext' })));
    expect([sixth.flow.screen, sixth.flow.page]).toEqual(['first', 6]);
    expect(walk(sixth, { type: 'firstNext' }).flow.screen).toBe('understand');
  });

  it('nothing leads around the page to understand: Continue waits for the box, and Back goes to the screen it came from', () => {
    const page = walk(NEW, { type: 'firstNext' }, { type: 'firstNext' }, { type: 'firstSkip' });
    expect(page.flow.screen).toBe('understand');
    const refused = walk(page, { type: 'understandDone' });
    expect([refused.flow.screen, refused.flow.understand.refused]).toEqual(['understand', true]);
    expect(walk(refused, { type: 'understandTick' }).flow.understand).toMatchObject({ ticked: true, refused: false });
    expect(at(walk(refused, { type: 'understandTick' }, { type: 'understandDone' }))).toEqual(['check', null]);
    const back = walk(page, { type: 'understandBack' });
    expect([back.flow.screen, back.flow.page]).toEqual(['first', 3]);
  });

  it('opened on, it stands alone, with nothing to go back to', () => {
    const alone: State = { ...OPENED, flow: openingOn('understand') };
    expect(walk(alone, { type: 'understandBack' })).toBe(alone);
    expect(backAction(alone.flow)).toBeNull();
  });

  it('the example from the sixth, and back to it', () => {
    const sixth: State = { ...NEW, flow: { ...NEW.flow, page: 6 } };
    const back = walk(sixth, { type: 'openExample' }, { type: 'back' });
    expect([back.flow.screen, back.flow.page, back.flow.example]).toEqual(['first', 6, null]);
  });
});

describe('the vehicles', () => {
  const adding = walk(OPENED, { type: 'openVehicles' }, { type: 'addVehicle' });

  it('in and out', () => {
    expect(at(walk(OPENED, { type: 'openVehicles' }))).toEqual(['vehicles', null]);
    expect(at(walk(OPENED, { type: 'openVehicles' }, { type: 'back' }))).toEqual(['check', null]);
  });

  it('adding: Save marks what is missing and goes to the first of it, then to what is refused', () => {
    let st = walk(adding, { type: 'save' });
    expect(st.flow.form).toMatchObject({ missing: ['name', 'layout', 'power', 'tire'], error: null, at: { field: 'name' } });
    st = walk(st, ...CIVIC, ...size('2150'), { type: 'save' });
    expect(st.flow.form).toMatchObject({ missing: [], error: { field: 'tire', box: 0 }, at: { field: 'tire', box: 0 } });
    // typing doesn't clear a refusal; another kind of size does
    expect(walk(st, ...size('215')).flow.form?.error?.field).toBe('tire');
    expect(walk(st, { type: 'tireKind', kind: 'in' }).flow.form?.error).toBeNull();
    // the same fault again is brought into view again
    expect(walk(st, { type: 'save' }).flow.form?.at).not.toBe(st.flow.form?.at);
    st = walk(st, ...size('215'), { type: 'save' });
    expect([...at(st), st.flow.form]).toEqual(['vehicles', null, null]);
    expect(st.garage.vehicles.map((v) => v.name)).toEqual(['2004 Chevy Silverado', '2016 Nissan Rogue', '2019 Honda Civic']);
    expect(chosenVehicle(st.garage)?.name).toBe('2019 Honda Civic');
  });

  it('a drive or a power picked again leaves the parts as they were changed', () => {
    const st = walk(adding, { type: 'drive', layout: 'rear' }, { type: 'power', power: 'gas' }, { type: 'part', part: 'halfRear', on: true });
    for (const again of [{ type: 'drive', layout: 'rear' }, { type: 'power', power: 'gas' }] as Action[]) expect(walk(st, again)).toBe(st);
    expect(walk(st, { type: 'drive', layout: 'awd' }, { type: 'drive', layout: 'rear' }).flow.form?.answers.halfRear).toBe(false);
  });

  it('leaving the form changes nothing', () => {
    const st = walk(adding, text('name', 'X'), { type: 'cancelForm' });
    expect(at(st)).toEqual(['vehicles', null]);
    expect(st.garage).toBe(OPENED.garage);
  });

  it('editing changes the vehicle in place, and picks it', () => {
    const st = walk(OPENED, { type: 'openVehicles' }, { type: 'editVehicle', id: 'rogue' }, text('axle', '2.466'), { type: 'save' });
    expect(st.garage.vehicles[1]).toMatchObject({ id: 'rogue', axle: 2.466, usedAt: 1000, lastSpot: 'floor' });
    expect(st.garage.chosen).toBe('rogue');
  });

  it('removing asks first, from the form or the list; Keep it goes back where it was, Remove it to the list', () => {
    const form = walk(OPENED, { type: 'openVehicles' }, { type: 'editVehicle', id: 'silverado' }, { type: 'askRemove', id: 'silverado' });
    expect([form.flow.sheet, form.flow.removingId]).toEqual(['remove', 'silverado']);
    expect(at(walk(form, { type: 'cancelSheet' }))).toEqual(['form', null]);
    const list = walk(OPENED, { type: 'openVehicles' }, { type: 'askRemove', id: 'silverado' });
    expect(at(walk(list, { type: 'cancelSheet' }))).toEqual(['vehicles', null]);
    for (const asked of [form, list]) {
      const removed = walk(asked, { type: 'removeIt' });
      expect([...at(removed), removed.garage]).toEqual(['vehicles', null, { vehicles: [ROGUE], chosen: null }]);
    }
    expect(walk(adding, { type: 'askRemove', id: 'new' }).flow.sheet).toBeNull();
  });
});

describe('from Record a drive to a recording (B50)', () => {
  const pick = walk(OPENED, { type: 'start' });

  it('the pick offers the vehicle last used, on the spot of its last drive; Next goes to Get ready, and Back to the pick', () => {
    expect([...at(pick), pick.flow.pickId, pick.flow.pickSpot]).toEqual(['check', 'pick', 'silverado', 'rail']);
    const ready = walk(pick, { type: 'pick', id: 'rogue' }, { type: 'pickNext' });
    expect([...at(ready), ready.flow.pickId, ready.flow.pickSpot]).toEqual(['check', 'ready', 'rogue', 'floor']);
    const back = walk(ready, { type: 'readyBack' });
    expect([...at(back), back.flow.pickId]).toEqual(['check', 'pick', 'rogue']);
    expect(at(walk(back, { type: 'cancelSheet' }))).toEqual(['check', null]);
    expect(back.garage).toBe(OPENED.garage);
  });

  it('Start recording is on the vehicle and the spot picked, which are kept for the next one, refused or not', () => {
    const st = walk(pick, { type: 'pick', id: 'rogue' }, { type: 'pickSpot', spot: 'rail' }, { type: 'pickNext' }, { type: 'startRecording' });
    expect(st.garage).toMatchObject({ chosen: 'rogue', vehicles: [{ id: 'silverado', usedAt: 2 }, { id: 'rogue', usedAt: 1000, lastSpot: 'rail' }] });
    expect(st.flow.sheet).toBe('ready');
    const refused = walk(st, { type: 'startRefused', why: 'off' });
    expect([refused.flow.sheet, refused.flow.startError]).toEqual(['ready', 'off']);
    expect(walk(refused, { type: 'startRecording' }).flow.startError).toBeNull();
    expect(walk(refused, { type: 'readyBack' }).flow.startError).toBeNull();
    expect(walk(st, { type: 'started' }).flow).toMatchObject({ screen: 'check', sheet: null, startError: null });
    expect(walk(st, { type: 'started' }, { type: 'start' }).flow).toMatchObject({ pickId: 'rogue', pickSpot: 'rail' });
  });

  it('a first drive has no spot, and nothing goes on without one; a motorcycle or scooter is always offered the frame', () => {
    const fresh: State = { ...OPENED, garage: { vehicles: [{ ...ROGUE, lastSpot: null }, { ...SILVERADO, id: 'bike', usedAt: 0, layout: 'none', driveshaft: false, axle: null, lastSpot: 'floor' }], chosen: null } };
    const st = walk(fresh, { type: 'start' });
    expect(st.flow.pickSpot).toBeNull();
    for (const a of ['pickNext', 'startRecording'] as const) expect(walk(st, { type: a })).toBe(st);
    expect(walk(st, { type: 'pick', id: 'bike' }).flow.pickSpot).toBe('frame');
  });

  it('with Get ready turned off, on it or in Settings, the pick is the last thing before the recording', () => {
    const off = walk(pick, { type: 'pickNext' }, { type: 'toggleGetReady' });
    expect([off.getReady, off.flow.sheet]).toEqual([false, 'ready']);
    const again = walk(off, { type: 'started' }, { type: 'start' }, { type: 'startRecording' });
    expect([again.flow.sheet, again.garage.chosen]).toEqual(['pick', 'silverado']);
    expect(walk(OPENED, { type: 'openSettings' }, { type: 'toggleGetReady' }, { type: 'toggleGetReady' }).getReady).toBe(true);
  });

  it('with no vehicle saved one is added first, and Save goes on to the pick with it', () => {
    const none: State = { ...OPENED, garage: { vehicles: [], chosen: null } };
    const form = walk(none, { type: 'start' });
    expect([...at(form), form.flow.form?.from]).toEqual(['form', null, 'start']);
    expect(at(walk(form, { type: 'cancelForm' }))).toEqual(['check', null]);
    const saved = walk(form, ...CIVIC, { type: 'save' });
    expect([...at(saved), saved.flow.pickId, saved.flow.pickSpot]).toEqual(['check', 'pick', 'new1', null]);
  });

  it('adding from the pick: the form, then back to it with the new one chosen; ✕ back unchanged', () => {
    const form = walk(pick, { type: 'addFromPick' });
    expect([...at(form), form.flow.form?.from]).toEqual(['form', null, 'pick']);
    const canceled = walk(form, { type: 'cancelForm' });
    expect([...at(canceled), canceled.flow.pickId]).toEqual(['check', 'pick', 'silverado']);
    expect(walk(form, ...CIVIC, { type: 'save' }).flow).toMatchObject({ sheet: 'pick', pickId: 'new1' });
  });

  it('a vehicle that lacks something has its form first, with that marked, and then the pick as it was (B53)', () => {
    const lacking: State = { ...OPENED, garage: { vehicles: [{ ...ROGUE, tire: null, lastSpot: null }], chosen: null } };
    const form = walk(lacking, { type: 'start' }, { type: 'pickSpot', spot: 'rail' }, { type: 'pickNext' });
    expect(at(form)).toEqual(['form', null]);
    expect(form.flow.form).toMatchObject({ mode: 'edit', id: 'rogue', from: 'pick', missing: ['tire'], at: { field: 'tire', box: 0 } });
    const saved = walk(form, ...size('225', '65', '17'), { type: 'save' });
    expect([...at(saved), saved.flow.pickId, saved.flow.pickSpot]).toEqual(['check', 'pick', 'rogue', 'rail']);
    // nor does a recording start on it with nothing else in between
    expect(at(walk({ ...lacking, getReady: false }, { type: 'start' }, { type: 'pickSpot', spot: 'rail' }, { type: 'startRecording' }))).toEqual(['form', null]);
  });
});

describe('location (B44, B49)', () => {
  const asks: State = { ...OPENED, allowed: false };
  const page = walk(asks, { type: 'start' }, { type: 'pickNext' });

  it('its page comes after the pick; Not now goes back with nothing recorded, and says so', () => {
    expect(at(page)).toEqual(['location', null]);
    expect(backAction(page.flow)).toEqual({ type: 'locationNotNow' });
    const left = walk(page, { type: 'locationNotNow' });
    expect([...at(left), left.flow.notNow, left.garage]).toEqual(['check', null, true, OPENED.garage]);
    expect(walk(left, { type: 'start' }).flow.notNow).toBe(false);
  });

  it('allowed, on to Get ready, or with that off back to the pick, which ends on Start recording', () => {
    expect(walk(page, { type: 'locationAnswered', location: 'granted' })).toMatchObject({ allowed: true, flow: { screen: 'check', sheet: 'ready', pickId: 'silverado' } });
    expect(walk({ ...page, getReady: false }, { type: 'locationAnswered', location: 'granted' }).flow).toMatchObject({ screen: 'check', sheet: 'pick', pickId: 'silverado', pickSpot: 'rail' });
  });

  it('refused or only approximate, the page says so and stays', () => {
    for (const location of ['denied', 'approximate'] as const) {
      const refused = walk(page, { type: 'locationAnswered', location });
      expect([...at(refused), refused.flow.locationError]).toEqual(['location', null, location]);
      expect(walk(refused, { type: 'locationAnswered', location: 'granted' }).flow.locationError).toBeNull();
    }
  });

  it('taken back since the pick opened, its page comes before the device asks again', () => {
    const ready = walk(OPENED, { type: 'start' }, { type: 'pickNext' }, { type: 'allowed', allowed: false });
    const st = walk(ready, { type: 'startRecording' });
    expect([...at(st), st.garage]).toEqual(['location', null, OPENED.garage]);
  });
});

describe('deleting a recording', () => {
  it('asks first, naming the file; Keep it changes nothing', () => {
    const asked = walk(OPENED, { type: 'askDelete', file: '637b9ae9.csv' });
    expect([asked.flow.sheet, asked.flow.deleting]).toEqual(['delete', '637b9ae9.csv']);
    expect(walk(asked, { type: 'cancelSheet' }).flow).toEqual(CLOSED);
  });

  it('a refusal at the top of the list, gone at the next Delete', () => {
    const refused = walk(OPENED, { type: 'askDelete', file: 'a' }, { type: 'deleteRefused', note: 'fails' });
    expect([refused.flow.sheet, refused.flow.listNote]).toEqual([null, 'fails']);
    expect(walk(refused, { type: 'askDelete', file: 'a' }).flow.listNote).toBeNull();
    expect(walk(OPENED, { type: 'askDelete', file: 'a' }, { type: 'deleted' }).flow).toEqual(CLOSED);
  });
});

describe('what failed (B48)', () => {
  const failed = (st: State, what: Failed) => walk(st, { type: 'failed', what });

  it('a Save the device couldn’t keep is said on the form, with what was typed, until it works or is canceled', () => {
    const st = failed(walk(OPENED, { type: 'openVehicles' }, { type: 'editVehicle', id: 'silverado' }, text('name', 'Shop truck')), 'save');
    expect([st.flow.screen, st.flow.failed, st.flow.form?.answers.name]).toEqual(['form', 'save', 'Shop truck']);
    expect(walk(st, text('cylinders', '6')).flow.failed).toBe('save');
    expect(walk(st, { type: 'save' }).flow).toMatchObject({ screen: 'vehicles', failed: null });
    expect(walk(st, { type: 'cancelForm' }).flow).toMatchObject({ screen: 'vehicles', failed: null });
    // What the next Save finds missing is said in its place.
    const lacking = walk(st, text('name', ''), { type: 'save' });
    expect([lacking.flow.form?.missing, lacking.flow.failed]).toEqual([['name'], null]);
    expect(failed(lacking, 'save').flow.form?.missing).toEqual([]);
  });

  it('a Remove it that failed is said on its popup, which stays', () => {
    const st = failed(walk(OPENED, { type: 'openVehicles' }, { type: 'askRemove', id: 'silverado' }), 'remove');
    expect([st.flow.sheet, st.flow.failed, st.garage.vehicles.length]).toEqual(['remove', 'remove', 2]);
    expect(walk(st, { type: 'cancelSheet' }).flow.failed).toBeNull();
    expect(walk(st, { type: 'removeIt' }).flow).toMatchObject({ sheet: null, failed: null });
  });

  it('a Stop that failed is said for as long as the recording goes on, wherever the owner looks meanwhile', () => {
    const st = failed(OPENED, 'stop');
    expect(walk(st, { type: 'openVehicles' }, { type: 'back' }).flow.failed).toBe('stop');
    expect(walk(st, { type: 'started' }).flow.failed).toBeNull();
  });

  it('a link no browser opened is said under it, until it opens or the page is left', () => {
    const st = failed(walk(OPENED, { type: 'openSettings' }), 'browser');
    expect(walk(st, { type: 'back' }, { type: 'openSettings' }).flow.failed).toBeNull();
    expect(walk(st, { type: 'failed', what: null }).flow).toMatchObject({ screen: 'settings', failed: null });
  });
});

describe('the licenses (B73)', () => {
  const list = walk(OPENED, { type: 'openSettings' }, { type: 'openLicenses' });
  const one = walk(list, { type: 'openLicense', library: 'react' });

  it('open from Settings, then one library, and back the way they came', () => {
    expect([list.flow.screen, list.flow.library]).toEqual(['licenses', null]);
    expect([one.flow.screen, one.flow.library]).toEqual(['license', 'react']);
    expect([backAction(one.flow), backAction(list.flow)]).toEqual([{ type: 'back' }, { type: 'back' }]);
    expect(walk(one, { type: 'back' }).flow).toEqual(list.flow);
    expect(walk(one, { type: 'back' }, { type: 'back' }).flow.screen).toBe('settings');
    expect(walk(one, { type: 'back' }, { type: 'back' }, { type: 'back' }).flow).toEqual(CLOSED);
  });

  it('take back that no browser opened the policy, and a library opens from its list alone', () => {
    const refused = walk(OPENED, { type: 'openSettings' }, { type: 'failed', what: 'browser' });
    expect(refused.flow.failed).toBe('browser');
    expect(walk(refused, { type: 'openLicenses' }, { type: 'back' }).flow.failed).toBeNull();
    expect(walk(OPENED, { type: 'openLicense', library: 'react' })).toBe(OPENED);
  });
});

describe('the example result (B42)', () => {
  it('opens from the check screen or Instructions, its answers as a drive’s, and back the way it came', () => {
    for (const from of [OPENED, walk(OPENED, { type: 'openInstructions' })]) {
      const open = walk(from, { type: 'openExample' });
      expect([open.flow.screen, open.flow.example, open.flow.results]).toEqual(['results', from.flow.screen, null]);
      const answer = walk(open, { type: 'openAnswer', id: 'shaft-balance' }, { type: 'chartView', view: 'speed' });
      expect(answer.flow).toMatchObject({ screen: 'answer', example: from.flow.screen });
      expect(walk(answer, { type: 'back' }, { type: 'back' }).flow).toMatchObject({ screen: from.flow.screen, example: null, answer: null });
    }
  });

  it('a recording’s own results are never marked as the example', () => {
    expect(walk(OPENED, { type: 'openExample' }, { type: 'openResults', file: 'a.csv' }).flow.example).toBeNull();
    expect(walk(OPENED, { type: 'openExample' }, { type: 'reading', file: 'a.csv' }).flow.example).toBeNull();
  });
});

describe('an answer and its chart (B34, B35, B58)', () => {
  const answer = walk(OPENED, { type: 'openResults', file: 'a.csv' }, { type: 'openAnswer', id: 'u-joints' });

  it('opens from the results on the time view; another view, a touch, and back to the results', () => {
    expect(answer.flow).toMatchObject({ screen: 'answer', answer: 'u-joints', chartView: 'time', touchAt: null });
    const touched = walk(answer, { type: 'touch', at: 125 });
    expect(touched.flow.touchAt).toBe(125);
    expect(walk(touched, { type: 'chartView', view: 'pulling' }).flow).toMatchObject({ chartView: 'pulling', touchAt: null });
    expect(walk(touched, { type: 'back' }).flow).toMatchObject({ screen: 'results', answer: null, results: 'a.csv' });
    expect(backAction(answer.flow)).toEqual({ type: 'back' });
  });

  it('leads to the vehicle’s form at the axle ratio, and Save, ✕ and Remove lead back to it', () => {
    const form = walk(answer, { type: 'openRatio', id: 'rogue' });
    expect(form.flow).toMatchObject({ screen: 'form', form: { mode: 'edit', id: 'rogue', from: 'answer', at: { field: 'axle', box: null } } });
    const same = { screen: 'answer', sheet: null, form: null, answer: 'u-joints', results: 'a.csv' };
    const saved = walk(form, text('axle', '2.466'), { type: 'save' });
    expect(saved.flow).toMatchObject(same);
    expect(saved.garage.vehicles[1].axle).toBe(2.466);
    expect(walk(form, { type: 'cancelForm' }).flow).toMatchObject(same);
    expect(walk(form, { type: 'askRemove', id: 'rogue' }, { type: 'removeIt' }).flow).toMatchObject(same);
    expect(walk(answer, { type: 'openRatio', id: 'gone' })).toBe(answer);
  });
});

describe("a recording's results (B20)", () => {
  it('after Stop: reading, then the results, then an answer, and back the way it came', () => {
    const reading = walk(OPENED, { type: 'reading', file: 'a.csv' });
    expect([reading.flow.screen, reading.flow.results]).toEqual(['reading', 'a.csv']);
    const answer = walk(reading, { type: 'read', file: 'a.csv' }, { type: 'openAnswer', id: 'brakes' });
    expect(answer.flow.screen).toBe('answer');
    expect(walk(answer, { type: 'back' }).flow.screen).toBe('results');
    expect(walk(answer, { type: 'back' }, { type: 'back' }).flow).toEqual(CLOSED);
  });

  it('left while reading, the results don’t pop up afterwards', () => {
    const left = walk(OPENED, { type: 'reading', file: 'a.csv' }, { type: 'back' });
    expect(walk(left, { type: 'read', file: 'a.csv' })).toBe(left);
    expect(walk(left, { type: 'readFailed', file: 'a.csv', note: 'gone' })).toBe(left);
  });

  it('a recording gone from the device is said at the top of the list', () => {
    const st = walk(OPENED, { type: 'reading', file: 'a.csv' }, { type: 'readFailed', file: 'a.csv', note: 'gone' });
    expect([st.flow.screen, st.flow.results, st.flow.listNote]).toEqual(['check', null, 'gone']);
  });
});

describe("Android's Back button", () => {
  it("takes each screen's own way back, and leaves from the check screen and the first of the six", () => {
    const back = (...taps: Action[]) => backAction(walk(OPENED, ...taps).flow);
    expect(back()).toBeNull();
    expect(backAction(NEW.flow)).toBeNull();
    expect(backAction(walk(NEW, { type: 'firstNext' }).flow)).toEqual({ type: 'firstBack' });
    expect(backAction(walk(NEW, { type: 'firstSkip' }).flow)).toEqual({ type: 'understandBack' });
    for (const a of ['openVehicles', 'openSettings', 'openInstructions', 'openExample'] as const) expect(back({ type: a })).toEqual({ type: 'back' });
    expect(back({ type: 'openVehicles' }, { type: 'addVehicle' })).toEqual({ type: 'cancelForm' });
    expect(back({ type: 'openVehicles' }, { type: 'askRemove', id: 'rogue' })).toEqual({ type: 'cancelSheet' });
    expect(back({ type: 'start' })).toEqual({ type: 'cancelSheet' });
    expect(back({ type: 'start' }, { type: 'pickNext' })).toEqual({ type: 'readyBack' });
    expect(back({ type: 'reading', file: 'a' })).toEqual({ type: 'back' });
    expect(back({ type: 'openResults', file: 'a' }, { type: 'openAnswer', id: 'brakes' })).toEqual({ type: 'back' });
  });
});
