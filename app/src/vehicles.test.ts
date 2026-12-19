import { profileOf } from '@buttometer/format';
import { describe as group, expect, it } from 'vitest';

import {
  AnswerError,
  answersOf,
  BLANK,
  chosenVehicle,
  describe,
  GARAGE_KEY,
  type KeyStore,
  loadGarage,
  byLastUse,
  keepNotesFor,
  noteRecording,
  profileFor,
  RECORDINGS_KEY,
  recordingNote,
  saveGarage,
  startOptions,
  type VehicleAnswers,
  vehicleFrom,
  withChosen,
  withoutVehicle,
  withVehicle,
} from './vehicles.ts';

const ROGUE: VehicleAnswers = { name: '2016 Nissan Rogue', layout: 'awd', tire: '225/65R17', axle: '2.466', cylinders: '4', transmission: 'cvt' };
const PICKUP: VehicleAnswers = { name: '2004 Chevy Silverado', layout: 'rear', tire: 'LT245/75R16', axle: '4.10', cylinders: '8', transmission: 'stepped' };

function memory(): KeyStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
}

function refusal(a: Partial<VehicleAnswers>, others = [] as ReturnType<typeof vehicleFrom>[]): AnswerError {
  try {
    vehicleFrom({ ...PICKUP, ...a }, others, 'new');
  } catch (e) {
    if (e instanceof AnswerError) return e;
    throw e;
  }
  throw new Error('accepted');
}

group('a vehicle from the answers', () => {
  it('takes them as typed, trimmed and as numbers', () => {
    expect(vehicleFrom({ ...ROGUE, name: '  2016 Nissan Rogue ' }, [], 'r')).toEqual({
      id: 'r',
      name: '2016 Nissan Rogue',
      layout: 'awd',
      tire: '225/65R17',
      axle: 2.466,
      cylinders: 4,
      transmission: 'cvt',
    });
  });

  it('keeps no axle ratio where no driveshaft turns at it', () => {
    expect(vehicleFrom({ ...ROGUE, layout: 'front', axle: '3.73' }, [], 'f').axle).toBeNull();
    expect(vehicleFrom({ ...ROGUE, layout: 'none', axle: '41' }, [], 'n').axle).toBeNull();
    expect(vehicleFrom({ ...ROGUE, layout: '4wd', axle: '3.73' }, [], 'w').axle).toBe(3.73);
  });

  it('leaves the tire, the axle and the cylinders empty when not known', () => {
    const v = vehicleFrom({ ...ROGUE, tire: ' ', axle: '', cylinders: '' }, [], 'r');
    expect([v.tire, v.axle, v.cylinders]).toEqual([null, null, null]);
  });

  it('names the answer to fix, and how', () => {
    expect(refusal({ name: ' ' }).field).toBe('name');
    expect(refusal({ layout: 'sideways' }).field).toBe('layout');
    expect(refusal({ tire: 'big ones' }).message).toContain('sidewall');
    expect(refusal({ axle: '41' }).field).toBe('axle');
    expect(refusal({ axle: 'x' }).field).toBe('axle');
    expect(refusal({ cylinders: '4.5' }).field).toBe('cylinders');
    expect(refusal({ cylinders: '0' }).field).toBe('cylinders');
    expect(refusal({ transmission: 'manual' }).field).toBe('transmission');
  });

  it('refuses a second vehicle of the same name, but not the same one saved again', () => {
    const silverado = vehicleFrom(PICKUP, [], 's');
    expect(refusal({ name: '2004 chevy silverado' }, [silverado]).message).toBe('There is already a vehicle named 2004 chevy silverado.');
    expect(vehicleFrom({ ...PICKUP, tire: 'LT265/70R16' }, [silverado], 's').tire).toBe('LT265/70R16');
  });

  it('gives back the answers it was made from, to edit', () => {
    expect(answersOf(vehicleFrom(ROGUE, [], 'r'))).toEqual({ ...ROGUE, axle: '2.466' });
    expect(answersOf(vehicleFrom({ ...BLANK, name: 'Scooter', layout: 'none', cylinders: '1' }, [], 'x'))).toEqual({ ...BLANK, name: 'Scooter', layout: 'none', cylinders: '1' });
  });
});

group("the recording's profile note", () => {
  it('reads as the answers given, and never names the vehicle', () => {
    const v = { ...vehicleFrom(ROGUE, [], 'r'), lastSpot: 'rail' as const };
    const note = profileFor(v);
    expect(Object.keys(note).sort()).toEqual(['axle', 'cylinders', 'layout', 'spot', 'tire', 'transmission']);
    expect(JSON.stringify(note)).not.toContain('2016 Nissan Rogue');
    expect(profileOf(JSON.parse(JSON.stringify(note)))).toEqual({
      layout: 'awd',
      tire: '225/65R17',
      tireTurnsPerMph: null,
      axle: 2.466,
      cylinders: 4,
      transmission: 'cvt',
      felt: null,
      spot: 'rail',
    });
  });

  it('says what each vehicle is in one line', () => {
    expect(describe(vehicleFrom(ROGUE, [], 'r'))).toBe('AWD, 225/65R17, axle 2.466, 4 cylinders, CVT');
    expect(describe(vehicleFrom({ ...PICKUP, axle: '' }, [], 's'))).toBe('RWD, LT245/75R16, axle unknown, 8 cylinders');
    expect(describe(vehicleFrom({ ...ROGUE, layout: 'front' }, [], 'r'))).toBe('FWD, 225/65R17, 4 cylinders, CVT');
    expect(describe(vehicleFrom({ ...PICKUP, layout: 'none', cylinders: '' }, [], 's'))).toBe('Belt or chain drive, LT245/75R16');
  });
});

group('the garage', () => {
  it('keeps the vehicles and the one picked across a restart', () => {
    const store = memory();
    let g = loadGarage(store);
    expect(g).toEqual({ vehicles: [], chosen: null });
    const silverado = vehicleFrom(PICKUP, g.vehicles, 's');
    g = withVehicle(g, silverado, 1);
    const rogue = vehicleFrom(ROGUE, g.vehicles, 'r');
    g = withVehicle(g, rogue, 2);
    saveGarage(store, g);
    const again = loadGarage(store);
    expect(again.vehicles.map((v) => v.name)).toEqual(['2004 Chevy Silverado', '2016 Nissan Rogue']);
    expect(chosenVehicle(again)).toEqual({ ...rogue, usedAt: 2 });
  });

  it('changes a vehicle in place, and picks it', () => {
    const silverado = vehicleFrom(PICKUP, [], 's');
    const rogue = vehicleFrom(ROGUE, [], 'r');
    const g = withVehicle({ vehicles: [silverado, rogue], chosen: 'r' }, { ...silverado, axle: 3.73 }, 5);
    expect(g.vehicles.map((v) => [v.name, v.axle])).toEqual([
      ['2004 Chevy Silverado', 3.73],
      ['2016 Nissan Rogue', 2.466],
    ]);
    expect(g.chosen).toBe('s');
  });

  it('drops a vehicle, and the pick with it', () => {
    const g = { vehicles: [vehicleFrom(PICKUP, [], 's'), vehicleFrom(ROGUE, [], 'r')], chosen: 'r' };
    expect(withoutVehicle(g, 'r')).toEqual({ vehicles: [g.vehicles[0]], chosen: null });
    expect(withoutVehicle(g, 's').chosen).toBe('r');
  });

  it('starts empty when what is saved does not read', () => {
    for (const saved of ['not json', '{"vehicles":"x"}', '{"vehicles":[{"id":"a","name":"A","layout":"sideways"}],"chosen":"a"}']) {
      const store = memory();
      store.map.set(GARAGE_KEY, saved);
      expect(loadGarage(store)).toEqual({ vehicles: [], chosen: null });
    }
  });

  it('picks another vehicle, or none', () => {
    const g = { vehicles: [vehicleFrom(PICKUP, [], 's'), vehicleFrom(ROGUE, [], 'r')], chosen: 'r' };
    expect(withChosen(g, 's', 9).chosen).toBe('s');
    expect(withChosen(g, 's', 9).vehicles[0].usedAt).toBe(9);
    expect(withChosen(g, null, 9)).toEqual({ vehicles: g.vehicles, chosen: null });
    expect(withChosen(g, 'gone', 9).chosen).toBeNull();
  });

  it('lists by last use, the last saved or picked first, never used ones last as added', () => {
    const [s1, r1] = [vehicleFrom(PICKUP, [], 's'), vehicleFrom(ROGUE, [], 'r')];
    const c1 = vehicleFrom({ ...PICKUP, name: 'C10' }, [], 'c');
    expect(byLastUse([s1, r1, c1]).map((v) => v.id)).toEqual(['s', 'r', 'c']);
    let g = withVehicle(withVehicle({ vehicles: [s1, r1, c1], chosen: null }, s1, 1), r1, 2);
    expect(byLastUse(g.vehicles).map((v) => v.id)).toEqual(['r', 's', 'c']);
    g = withChosen(g, 'c', 3);
    expect(byLastUse(g.vehicles).map((v) => v.id)).toEqual(['c', 'r', 's']);
  });
});

group('Start', () => {
  it("passes the picked vehicle's profile note", () => {
    const rogue = vehicleFrom(ROGUE, [], 'r');
    expect(startOptions({ vehicles: [vehicleFrom(PICKUP, [], 's'), rogue], chosen: 'r' })).toEqual({ profile: profileFor(rogue) });
  });

  it('passes no profile when no vehicle is picked', () => {
    expect(startOptions({ vehicles: [vehicleFrom(ROGUE, [], 'r')], chosen: null })).toEqual({});
  });

  it('notes on the phone which vehicle each recording started on, and when', () => {
    const store = memory();
    expect(recordingNote(store, 'a.csv')).toBeUndefined();
    noteRecording(store, 'a.csv', '2016 Nissan Rogue', 1000);
    noteRecording(store, 'b.csv', null, 2000);
    expect([recordingNote(store, 'a.csv'), recordingNote(store, 'b.csv'), recordingNote(store, 'c.csv')]).toEqual([
      { vehicle: '2016 Nissan Rogue', startedAt: 1000 },
      { vehicle: null, startedAt: 2000 },
      undefined,
    ]);
    keepNotesFor(store, ['b.csv', 'c.csv']);
    expect([recordingNote(store, 'a.csv'), recordingNote(store, 'b.csv')]).toEqual([undefined, { vehicle: null, startedAt: 2000 }]);
    for (const saved of ['not json', '[1]', '{"b.csv":{"vehicle":3,"startedAt":1}}']) {
      store.map.set(RECORDINGS_KEY, saved);
      expect(recordingNote(store, 'b.csv')).toBeUndefined();
    }
  });
});
