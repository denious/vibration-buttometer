import { describe as group, expect, it } from 'vitest';

import { profileFor, type Vehicle } from './form.ts';
import {
  byLastUse,
  chosenVehicle,
  GARAGE_KEY,
  keepNotesFor,
  type KeyStore,
  loadGarage,
  noteRecording,
  RECORDINGS_KEY,
  recordingNote,
  saveGarage,
  startOptions,
  vehicleOf,
  withoutVehicle,
  withRecordedOn,
  withVehicle,
} from './vehicles.ts';

const SILVERADO: Vehicle = { id: 's', name: '2004 Chevy Silverado', layout: 'rear', power: 'gas', driveshaft: true, halfShafts: 'none', tire: '245/75R16', tireRear: null, axle: 4.1, cylinders: 8 };
const ROGUE: Vehicle = { id: 'r', name: '2016 Nissan Rogue', layout: 'awd', power: 'gas', driveshaft: true, halfShafts: 'both', tire: '225/65R17', tireRear: null, axle: null, cylinders: 4 };

function memory(): KeyStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
}

group('the garage', () => {
  it('keeps the vehicles and the one picked across a restart', () => {
    const store = memory();
    expect(loadGarage(store)).toEqual({ vehicles: [], chosen: null });
    const g = withVehicle(withVehicle(loadGarage(store), SILVERADO, 1), ROGUE, 2);
    saveGarage(store, g);
    const again = loadGarage(store);
    expect(again.vehicles.map((v) => v.name)).toEqual(['2004 Chevy Silverado', '2016 Nissan Rogue']);
    expect(chosenVehicle(again)).toEqual({ ...ROGUE, usedAt: 2 });
  });

  it('brings forward the ones an earlier version saved', () => {
    const store = memory();
    store.map.set(GARAGE_KEY, '{"vehicles":[{"id":"a","name":"A","layout":"front","tire":null,"axle":null,"cylinders":4,"transmission":"stepped"}],"chosen":"a"}');
    expect(loadGarage(store)).toMatchObject({ vehicles: [{ id: 'a', power: 'gas', driveshaft: false, halfShafts: 'front', cylinders: 4 }], chosen: 'a' });
  });

  it('changes a vehicle in place, and picks it', () => {
    const g = withVehicle({ vehicles: [SILVERADO, ROGUE], chosen: 'r' }, { ...SILVERADO, axle: 3.73 }, 5);
    expect(g.vehicles.map((v) => [v.name, v.axle])).toEqual([
      ['2004 Chevy Silverado', 3.73],
      ['2016 Nissan Rogue', null],
    ]);
    expect(g.chosen).toBe('s');
  });

  it('drops a vehicle, and the pick with it', () => {
    const g = { vehicles: [SILVERADO, ROGUE], chosen: 'r' };
    expect(withoutVehicle(g, 'r')).toEqual({ vehicles: [SILVERADO], chosen: null });
    expect(withoutVehicle(g, 's').chosen).toBe('r');
  });

  it('starts empty when what is saved does not read', () => {
    for (const saved of ['not json', '{"vehicles":"x"}', '{"vehicles":[{"id":"a","name":"A","layout":"sideways"}, null],"chosen":"a"}']) {
      const store = memory();
      store.map.set(GARAGE_KEY, saved);
      expect(loadGarage(store)).toEqual({ vehicles: [], chosen: null });
    }
  });

  it('keeps which vehicle was recorded on, when, and where its device was', () => {
    const g = { vehicles: [SILVERADO, ROGUE], chosen: 'r' };
    const on = withRecordedOn(g, 's', 'rail', 9);
    expect(on).toEqual({ vehicles: [{ ...SILVERADO, usedAt: 9, lastSpot: 'rail' }, ROGUE], chosen: 's' });
    expect(withRecordedOn(g, 'gone', 'rail', 9)).toEqual({ vehicles: g.vehicles, chosen: null });
  });

  it('lists by last use, the last saved or recorded on first, never used ones last as added', () => {
    const c10 = { ...SILVERADO, id: 'c', name: 'C10' };
    expect(byLastUse([SILVERADO, ROGUE, c10]).map((v) => v.id)).toEqual(['s', 'r', 'c']);
    let g = withVehicle(withVehicle({ vehicles: [SILVERADO, ROGUE, c10], chosen: null }, SILVERADO, 1), ROGUE, 2);
    expect(byLastUse(g.vehicles).map((v) => v.id)).toEqual(['r', 's', 'c']);
    g = withRecordedOn(g, 'c', 'floor', 3);
    expect(byLastUse(g.vehicles).map((v) => v.id)).toEqual(['c', 'r', 's']);
  });
});

group('a recording’s start', () => {
  it("passes the picked vehicle's profile note, and none when no vehicle is picked", () => {
    const rogue = { ...ROGUE, lastSpot: 'floor' as const };
    expect(startOptions({ vehicles: [SILVERADO, rogue], chosen: 'r' })).toEqual({ profile: profileFor(rogue, 'floor') });
    expect(startOptions({ vehicles: [ROGUE], chosen: null })).toEqual({});
  });

  it('is noted on the phone with the vehicle and the time', () => {
    const store = memory();
    expect(recordingNote(store, 'a.csv')).toBeUndefined();
    noteRecording(store, 'a.csv', ROGUE, 1000);
    noteRecording(store, 'b.csv', SILVERADO, 2000);
    const b = { vehicle: '2004 Chevy Silverado', vehicleId: 's', startedAt: 2000 };
    expect([recordingNote(store, 'a.csv'), recordingNote(store, 'b.csv'), recordingNote(store, 'c.csv')]).toEqual([{ vehicle: '2016 Nissan Rogue', vehicleId: 'r', startedAt: 1000 }, b, undefined]);
    keepNotesFor(store, ['b.csv', 'c.csv']);
    expect([recordingNote(store, 'a.csv'), recordingNote(store, 'b.csv')]).toEqual([undefined, b]);
    for (const saved of ['not json', '[1]', '{"b.csv":{"vehicle":3,"startedAt":1}}']) {
      store.map.set(RECORDINGS_KEY, saved);
      expect(recordingNote(store, 'b.csv')).toBeUndefined();
    }
  });

  it('leads back to its vehicle under a new name, by the name on an older note, and nowhere once it is removed (B58)', () => {
    const renamed = { ...ROGUE, name: 'Family car' };
    expect(vehicleOf({ vehicle: ROGUE.name, vehicleId: 'r', startedAt: 1 }, [SILVERADO, renamed])).toBe(renamed);
    expect(vehicleOf({ vehicle: SILVERADO.name, startedAt: 1 }, [SILVERADO, renamed])).toBe(SILVERADO);
    expect(vehicleOf({ vehicle: ROGUE.name, vehicleId: 'r', startedAt: 1 }, [SILVERADO])).toBeNull();
    expect(vehicleOf(undefined, [SILVERADO])).toBeNull();
  });
});
