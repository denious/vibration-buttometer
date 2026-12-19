import { describe, expect, it } from 'vitest';

import { type Action, backAction, type Failed, FIRST, OPENING, type State, step } from './flow.ts';
import { LOCATION_NOT_NOW } from './screen.ts';
import { chosenVehicle, vehicleFrom } from './vehicles.ts';

// The paths of design rounds v1 to v1.2, from the Prototype's opening:
// two vehicles, 2004 Chevy Silverado picked; as the round draws them, each with the spot of its last drive.
const SILVERADO = { ...vehicleFrom({ name: '2004 Chevy Silverado', layout: 'rear', tire: 'LT245/75R16', axle: '4.10', cylinders: '8', transmission: 'stepped' }, [], 'silverado'), lastSpot: 'rail' as const };
const ROGUE = { ...vehicleFrom({ name: '2016 Nissan Rogue', layout: 'awd', tire: '', axle: '', cylinders: '4', transmission: 'cvt' }, [], 'rogue'), lastSpot: 'floor' as const };
const OPENED: State = { flow: OPENING, garage: { vehicles: [SILVERADO, ROGUE], chosen: 'silverado' } };

function walk(from: State, ...taps: Action[]): State {
  let n = 0;
  return taps.reduce((st, a) => step(st, a, { newId: () => `new${++n}`, now: () => 1000 + n }), from);
}

const field = (f: 'name' | 'layout' | 'tire' | 'axle' | 'cylinders' | 'transmission', value: string): Action => ({ type: 'field', field: f, value });

describe('the vehicles', () => {
  it('in and out', () => {
    expect(walk(OPENED, { type: 'openVehicles' }).flow.screen).toBe('vehicles');
    expect(walk(OPENED, { type: 'openVehicles' }, { type: 'back' }).flow.screen).toBe('check');
  });

  it('adding, with each refusal beside its answer until the next Save', () => {
    let st = walk(OPENED, { type: 'openVehicles' }, { type: 'addVehicle' });
    expect(st.flow.form).toMatchObject({ mode: 'add', answers: { name: '', layout: 'rear', transmission: 'stepped' } });
    st = walk(st, { type: 'save' });
    expect(st.flow.form?.error).toEqual({ field: 'name', message: '' });
    st = walk(st, field('name', '2004 chevy silverado'));
    expect(st.flow.form?.error?.field).toBe('name'); // typing doesn't clear it
    st = walk(st, { type: 'save' });
    expect(st.flow.form?.error?.message).toBe('There is already a vehicle named 2004 chevy silverado.');
    st = walk(st, field('name', 'Shop truck'), field('tire', '245/75'), { type: 'save' });
    expect(st.flow.form?.error?.field).toBe('tire');
    st = walk(st, field('tire', 'LT265/70R17'), field('axle', '41'), { type: 'save' });
    expect(st.flow.form?.error?.field).toBe('axle');
    st = walk(st, field('axle', '3.73'), field('cylinders', '8.5'), { type: 'save' });
    expect(st.flow.form?.error?.field).toBe('cylinders');
    st = walk(st, field('cylinders', '8'), { type: 'save' });
    expect(st.flow.screen).toBe('vehicles');
    expect(st.flow.form).toBeNull();
    expect(st.garage.vehicles.map((v) => v.name)).toEqual(['2004 Chevy Silverado', '2016 Nissan Rogue', 'Shop truck']);
    expect(chosenVehicle(st.garage)?.name).toBe('Shop truck');
  });

  it('leaving the form changes nothing', () => {
    const st = walk(OPENED, { type: 'openVehicles' }, { type: 'addVehicle' }, field('name', 'X'), { type: 'cancelForm' });
    expect(st.flow.screen).toBe('vehicles');
    expect(st.garage).toBe(OPENED.garage);
  });

  it('editing changes the vehicle in place, and picks it', () => {
    const st = walk(OPENED, { type: 'openVehicles' }, { type: 'editVehicle', id: 'rogue' }, field('tire', '225/65R17'), { type: 'save' });
    expect(st.flow.screen).toBe('vehicles');
    expect(st.garage.vehicles[1]).toMatchObject({ id: 'rogue', tire: '225/65R17', usedAt: 1000 });
    expect(st.garage.chosen).toBe('rogue');
  });

  it('removing from the form asks first; Keep it goes back to the form, Remove it to the list without it', () => {
    const asked = walk(OPENED, { type: 'openVehicles' }, { type: 'editVehicle', id: 'silverado' }, { type: 'askRemove', id: 'silverado' });
    expect([asked.flow.sheet, asked.flow.removingId]).toEqual(['remove', 'silverado']);
    const kept = walk(asked, { type: 'cancelSheet' });
    expect([kept.flow.screen, kept.flow.sheet, kept.garage.vehicles.length]).toEqual(['form', null, 2]);
    const removed = walk(asked, { type: 'removeIt' });
    expect(removed.flow.screen).toBe('vehicles');
    expect(removed.garage).toEqual({ vehicles: [ROGUE], chosen: null });
  });

  it('removing from the list: the same confirm, back to the list either way', () => {
    const asked = walk(OPENED, { type: 'openVehicles' }, { type: 'askRemove', id: 'rogue' });
    expect([asked.flow.screen, asked.flow.sheet, asked.flow.removingId]).toEqual(['vehicles', 'remove', 'rogue']);
    const kept = walk(asked, { type: 'cancelSheet' });
    expect([kept.flow.screen, kept.flow.sheet, kept.flow.removingId, kept.garage]).toEqual(['vehicles', null, null, OPENED.garage]);
    const removed = walk(asked, { type: 'removeIt' });
    expect([removed.flow.screen, removed.garage]).toEqual(['vehicles', { vehicles: [SILVERADO], chosen: 'silverado' }]);
  });

  it('a vehicle not saved has no Remove', () => {
    const st = walk(OPENED, { type: 'openVehicles' }, { type: 'addVehicle' }, { type: 'askRemove', id: 'new' });
    expect(st.flow.sheet).toBeNull();
  });

  it('a drive with no axle ratio drops one typed in, and switching back shows it empty', () => {
    let st = walk(OPENED, { type: 'openVehicles' }, { type: 'addVehicle' }, field('axle', '3.73'), field('layout', 'front'));
    expect(st.flow.form?.answers).toMatchObject({ layout: 'front', axle: '' });
    st = walk(st, field('layout', 'none'), field('layout', '4wd'));
    expect(st.flow.form?.answers).toMatchObject({ layout: '4wd', axle: '' });
    st = walk(st, field('axle', '4.10'), field('layout', 'awd'));
    expect(st.flow.form?.answers.axle).toBe('4.10');
  });

  it('editing to FWD saves no axle ratio', () => {
    const st = walk(OPENED, { type: 'openVehicles' }, { type: 'editVehicle', id: 'silverado' }, field('layout', 'front'), { type: 'save' });
    expect(st.garage.vehicles[0]).toMatchObject({ id: 'silverado', layout: 'front', axle: null });
  });
});

describe("Start's pick", () => {
  it('offers the last picked, and keeps what is picked for the next Start', () => {
    let st = walk(OPENED, { type: 'start' });
    expect([st.flow.sheet, st.flow.pickId]).toEqual(['pick', 'silverado']);
    st = walk(st, { type: 'pick', id: 'rogue' }, { type: 'startRecording' });
    expect([st.flow.sheet, st.garage.chosen]).toEqual([null, 'rogue']);
    expect(walk(st, { type: 'start' }).flow.pickId).toBe('rogue');
  });

  it('always on a vehicle: the one last used is offered when the picked one is gone', () => {
    const removed = walk(OPENED, { type: 'openVehicles' }, { type: 'askRemove', id: 'silverado' }, { type: 'removeIt' }, { type: 'back' });
    expect(walk(removed, { type: 'start' }).flow.pickId).toBe('rogue');
  });

  it('with no vehicle saved, Start adds one first, then goes on to the pick; ✕ goes back to the check screen', () => {
    const none: State = { flow: OPENING, garage: { vehicles: [], chosen: null } };
    const form = walk(none, { type: 'start' });
    expect([form.flow.screen, form.flow.sheet, form.flow.form?.from]).toEqual(['form', null, 'start']);
    expect(walk(none, { type: 'startRecording' })).toBe(none);
    const canceled = walk(form, { type: 'cancelForm' });
    expect([canceled.flow.screen, canceled.flow.sheet, canceled.flow.form]).toEqual(['check', null, null]);
    const saved = walk(form, field('name', 'Shop truck'), { type: 'save' });
    expect([saved.flow.screen, saved.flow.sheet, saved.flow.pickId]).toEqual(['check', 'pick', 'new1']);
    // its first drive: no spot yet, so Start waits for one (B32)
    expect(saved.flow.pickSpot).toBeNull();
    expect(walk(saved, { type: 'startRecording' })).toBe(saved);
    expect(walk(saved, { type: 'pickSpot', spot: 'rail' }, { type: 'startRecording' }).garage.chosen).toBe('new1');
  });

  it('the spot starts on the picked vehicle’s last, moves with the pick, and is kept for its next Start (B32)', () => {
    const opened = walk(OPENED, { type: 'start' });
    expect(opened.flow.pickSpot).toBe('rail');
    const rogue = walk(opened, { type: 'pick', id: 'rogue' });
    expect(rogue.flow.pickSpot).toBe('floor');
    const started = walk(rogue, { type: 'pickSpot', spot: 'rail' }, { type: 'startRecording' });
    expect(started.garage.vehicles.find((v) => v.id === 'rogue')!.lastSpot).toBe('rail');
    expect(walk(started, { type: 'start' }).flow.pickSpot).toBe('rail');
  });

  it('Cancel leaves the pick as it was', () => {
    const st = walk(OPENED, { type: 'start' }, { type: 'pick', id: 'rogue' }, { type: 'cancelSheet' });
    expect([st.flow.sheet, st.garage.chosen]).toEqual([null, 'silverado']);
  });

  it('adding from the pick: the form, then back to the pick with the new one chosen; ✕ back unchanged', () => {
    const form = walk(OPENED, { type: 'start' }, { type: 'addFromPick' });
    expect([form.flow.screen, form.flow.sheet, form.flow.form?.from]).toEqual(['form', null, 'pick']);
    const canceled = walk(form, { type: 'cancelForm' });
    expect([canceled.flow.screen, canceled.flow.sheet, canceled.flow.pickId]).toEqual(['check', 'pick', 'silverado']);
    const saved = walk(form, field('name', 'Shop truck'), { type: 'save' });
    expect([saved.flow.screen, saved.flow.sheet, saved.flow.pickId]).toEqual(['check', 'pick', 'new1']);
  });

  it('a refusal sits under Start, the pick kept, and goes at the next Start', () => {
    const st = walk(OPENED, { type: 'start' }, { type: 'pick', id: 'rogue' }, { type: 'startRecording' }, { type: 'startRefused', message: 'Location is turned off on this phone.' });
    expect([st.flow.startError, st.garage.chosen]).toEqual(['Location is turned off on this phone.', 'rogue']);
    expect(walk(st, { type: 'start' }).flow.startError).toBeNull();
  });
});

describe('deleting a recording', () => {
  it('asks first, naming the file; Keep it changes nothing', () => {
    const asked = walk(OPENED, { type: 'askDelete', file: '637b9ae9.csv' });
    expect([asked.flow.sheet, asked.flow.deleting]).toEqual(['delete', '637b9ae9.csv']);
    expect(walk(asked, { type: 'cancelSheet' }).flow).toEqual(OPENING);
  });

  it('a refusal at the top of the list, gone at the next Delete', () => {
    const refused = walk(OPENED, { type: 'askDelete', file: 'a' }, { type: 'deleteRefused', message: "Couldn't delete the recording." });
    expect([refused.flow.sheet, refused.flow.listNote]).toEqual([null, "Couldn't delete the recording."]);
    expect(walk(refused, { type: 'askDelete', file: 'a' }).flow.listNote).toBeNull();
    expect(walk(OPENED, { type: 'askDelete', file: 'a' }, { type: 'deleted' }).flow).toEqual(OPENING);
  });
});

describe('why the app asks for location (B44)', () => {
  it('at the first launch, Not now goes on to what is sent, as Agree does', () => {
    const first: State = { ...OPENED, flow: FIRST };
    expect(walk(first, { type: 'locationNotNow' }).flow.screen).toBe('sending');
    expect(walk(first, { type: 'locationNotNow' }).flow.startError).toBeNull();
  });

  it('at Start it comes after the pick and the guide; Not now goes back with nothing recorded, and says so', () => {
    const picked = walk(OPENED, { type: 'start' }, { type: 'startRecording', guide: true }, { type: 'guideNext' }, { type: 'guideStart' });
    const asked = walk(picked, { type: 'locationFirst' });
    expect([asked.flow.screen, asked.flow.sheet, asked.flow.guide]).toEqual(['location', null, null]);
    expect(backAction(asked.flow)).toEqual({ type: 'locationNotNow' });
    const left = walk(asked, { type: 'locationNotNow' });
    expect([left.flow.screen, left.flow.startError]).toEqual(['check', LOCATION_NOT_NOW]);
    expect(walk(left, { type: 'start' }).flow.startError).toBeNull();
  });

  it('after Agree: the check screen, recording, or with what the device’s prompt left to say', () => {
    const asked = walk(OPENED, { type: 'start' }, { type: 'startRecording' }, { type: 'locationFirst' });
    expect(walk(asked, { type: 'started' }).flow).toMatchObject({ screen: 'check', startError: null });
    expect(walk(asked, { type: 'startRefused', message: 'denied' }).flow).toMatchObject({ screen: 'check', startError: 'denied' });
  });
});

describe('what failed (B48)', () => {
  const failed = (st: State, what: Failed) => walk(st, { type: 'failed', what });

  it('a Save the device couldn’t keep is said on the form, with what was typed, until it works or is canceled', () => {
    const form = walk(OPENED, { type: 'openVehicles' }, { type: 'editVehicle', id: OPENED.garage.vehicles[0].id }, { type: 'field', field: 'name', value: 'Shop truck' });
    const st = failed(form, 'save');
    expect([st.flow.screen, st.flow.failed, st.flow.form?.answers.name]).toEqual(['form', 'save', 'Shop truck']);
    expect(walk(st, { type: 'field', field: 'cylinders', value: '8' }).flow.failed).toBe('save');
    expect(walk(st, { type: 'save' }).flow).toMatchObject({ screen: 'vehicles', failed: null });
    expect(walk(st, { type: 'cancelForm' }).flow).toMatchObject({ screen: 'vehicles', failed: null });
    // An answer refused at the next Save is said in its place.
    const refused = walk(st, { type: 'field', field: 'name', value: '' }, { type: 'save' });
    expect([refused.flow.form?.error?.field, refused.flow.failed]).toEqual(['name', null]);
    expect(failed(refused, 'save').flow.form?.error).toBeNull();
  });

  it('a Remove it that failed is said on its popup, which stays', () => {
    const st = failed(walk(OPENED, { type: 'openVehicles' }, { type: 'askRemove', id: OPENED.garage.vehicles[0].id }), 'remove');
    expect([st.flow.sheet, st.flow.failed, st.garage.vehicles.length]).toEqual(['remove', 'remove', OPENED.garage.vehicles.length]);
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
    expect(walk(failed(walk({ ...OPENED, flow: FIRST }, { type: 'firstDone' }), 'browser'), { type: 'sendingDone' }).flow).toEqual(OPENING);
  });
});

describe('the example result (B42)', () => {
  it('opens from the check screen, its answers and How it was read as a drive’s, and back the way it came', () => {
    const open = walk(OPENED, { type: 'openExample' });
    expect([open.flow.screen, open.flow.example, open.flow.results]).toEqual(['results', true, null]);
    const answer = walk(open, { type: 'openAnswer', key: 'shaft-balance' }, { type: 'chartView', view: 'speed' });
    expect([answer.flow.screen, answer.flow.example]).toEqual(['answer', true]);
    const how = walk(answer, { type: 'back' }, { type: 'openHow' });
    expect([how.flow.screen, how.flow.example]).toEqual(['how', true]);
    expect(walk(how, { type: 'back' }, { type: 'back' }).flow).toMatchObject({ screen: 'check', example: false, answer: null });
  });

  it('a recording’s own results are never marked as the example', () => {
    expect(walk(OPENED, { type: 'openExample' }, { type: 'openResults', file: 'a.csv' }).flow.example).toBe(false);
    expect(walk(OPENED, { type: 'openExample' }, { type: 'reading', file: 'a.csv' }).flow.example).toBe(false);
  });
});

describe('the first launch (design blockers B17, B36)', () => {
  it('opens before anything else, then says what is sent, whatever the answer, then the check screen', () => {
    const first: State = { ...OPENED, flow: FIRST };
    expect(first.flow.screen).toBe('first');
    const sending = walk(first, { type: 'firstDone' });
    expect(sending.flow.screen).toBe('sending');
    expect(walk(sending, { type: 'sendingDone' }).flow).toEqual(OPENING);
  });

  it('Settings from the check screen, and back', () => {
    const settings = walk(OPENED, { type: 'openSettings' });
    expect(settings.flow.screen).toBe('settings');
    expect(backAction(settings.flow)).toEqual({ type: 'back' });
    expect(walk(settings, { type: 'back' }).flow).toEqual(OPENING);
  });
});

describe('an answer and its chart (B34, B35)', () => {
  it('opens from the results on the time view; Speed, a touch, and back to the results', () => {
    const results = walk(OPENED, { type: 'openResults', file: 'a.csv' });
    const answer = walk(results, { type: 'openAnswer', key: 'wheel-balance' });
    expect([answer.flow.screen, answer.flow.answer, answer.flow.chartView, answer.flow.touchAt]).toEqual(['answer', 'wheel-balance', 'time', null]);
    const touched = walk(answer, { type: 'touch', at: 125 });
    expect(touched.flow.touchAt).toBe(125);
    expect(walk(touched, { type: 'chartView', view: 'speed' }).flow).toMatchObject({ chartView: 'speed', touchAt: null });
    const back = walk(touched, { type: 'back' });
    expect([back.flow.screen, back.flow.answer, back.flow.results]).toEqual(['results', null, 'a.csv']);
    expect(backAction(answer.flow)).toEqual({ type: 'back' });
  });
});

describe('the guide (B18, B19)', () => {
  it('opens on its own at the first Start, after the pick, the vehicle picked kept', () => {
    const st = walk(OPENED, { type: 'start' }, { type: 'pick', id: 'rogue' }, { type: 'startRecording', guide: true });
    expect([st.flow.screen, st.flow.sheet, st.flow.guide, st.garage.chosen]).toEqual(['guide', null, { page: 1, from: 'start' }, 'rogue']);
  });

  it('from Start: its pages in order, ending in Start, which goes back to the check screen to record', () => {
    const opened = walk(OPENED, { type: 'start' }, { type: 'startRecording', guide: true });
    const last = walk(opened, { type: 'guideNext' });
    expect(last.flow.guide).toEqual({ page: 2, from: 'start' });
    const started = walk(last, { type: 'guideStart' });
    expect([started.flow.screen, started.flow.guide]).toEqual(['check', null]);
  });

  it('the tabs switch pages; ✕ and Back go back to the pick from either page, its selection kept, nothing recorded', () => {
    const last = walk(OPENED, { type: 'start' }, { type: 'pick', id: 'rogue' }, { type: 'startRecording', guide: true }, { type: 'guideNext' });
    expect(walk(last, { type: 'guidePage', page: 1 }).flow.guide).toEqual({ page: 1, from: 'start' });
    const closed = walk(last, { type: 'closeGuide' });
    expect([closed.flow.screen, closed.flow.sheet, closed.flow.guide, closed.flow.pickId]).toEqual(['check', 'pick', null, 'rogue']);
    expect(walk(closed, { type: 'startRecording' }).flow.sheet).toBeNull();
  });

  it('from its link: the same pages, ending in Done, and never Start', () => {
    const opened = walk(OPENED, { type: 'openGuide' });
    expect([opened.flow.screen, opened.flow.guide]).toEqual(['guide', { page: 1, from: 'link' }]);
    const last = walk(opened, { type: 'guideNext' });
    expect(walk(last, { type: 'guideStart' })).toBe(last);
    expect(walk(last, { type: 'closeGuide' }).flow).toEqual(OPENING);
  });
});

describe("a recording's results (B20)", () => {
  it('after Stop: reading, then the results, then How it was read, and back the way it came', () => {
    const reading = walk(OPENED, { type: 'reading', file: 'a.csv' });
    expect([reading.flow.screen, reading.flow.results]).toEqual(['reading', 'a.csv']);
    const shown = walk(reading, { type: 'read', file: 'a.csv' });
    expect(shown.flow.screen).toBe('results');
    const how = walk(shown, { type: 'openHow' });
    expect(how.flow.screen).toBe('how');
    expect(walk(how, { type: 'back' }).flow.screen).toBe('results');
    expect(walk(how, { type: 'back' }, { type: 'back' }).flow).toEqual(OPENING);
  });

  it('left while reading, the results don’t pop up afterwards', () => {
    const left = walk(OPENED, { type: 'reading', file: 'a.csv' }, { type: 'back' });
    expect(walk(left, { type: 'read', file: 'a.csv' })).toBe(left);
    expect(walk(left, { type: 'readFailed', file: 'a.csv', message: 'x' })).toBe(left);
  });

  it('a recording that couldn’t be opened says why at the top of the list', () => {
    const st = walk(OPENED, { type: 'reading', file: 'a.csv' }, { type: 'readFailed', file: 'a.csv', message: 'That recording is already gone from this device.' });
    expect([st.flow.screen, st.flow.results, st.flow.listNote]).toEqual(['check', null, 'That recording is already gone from this device.']);
  });

  it('a row opens its results, and back', () => {
    const st = walk(OPENED, { type: 'openResults', file: 'b.csv' });
    expect([st.flow.screen, st.flow.results]).toEqual(['results', 'b.csv']);
    expect(walk(st, { type: 'back' }).flow).toEqual(OPENING);
  });
});

describe("Android's Back button", () => {
  it("takes each screen's own way back, and leaves from the check screen", () => {
    const back = (st: State) => backAction(st.flow);
    expect(back(OPENED)).toBeNull();
    expect(back(walk(OPENED, { type: 'openVehicles' }))).toEqual({ type: 'back' });
    expect(back(walk(OPENED, { type: 'openVehicles' }, { type: 'addVehicle' }))).toEqual({ type: 'cancelForm' });
    expect(back(walk(OPENED, { type: 'openVehicles' }, { type: 'askRemove', id: 'rogue' }))).toEqual({ type: 'cancelSheet' });
    expect(back(walk(OPENED, { type: 'start' }))).toEqual({ type: 'cancelSheet' });
    expect(back(walk(OPENED, { type: 'askDelete', file: 'a' }))).toEqual({ type: 'cancelSheet' });
    expect(back({ ...OPENED, flow: FIRST })).toBeNull();
    expect(back(walk(OPENED, { type: 'openGuide' }))).toEqual({ type: 'closeGuide' });
    expect(back(walk(OPENED, { type: 'reading', file: 'a' }))).toEqual({ type: 'back' });
    expect(back(walk(OPENED, { type: 'openResults', file: 'a' }))).toEqual({ type: 'back' });
    expect(back(walk(OPENED, { type: 'openResults', file: 'a' }, { type: 'openHow' }))).toEqual({ type: 'back' });
  });
});
