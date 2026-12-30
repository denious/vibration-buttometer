/**
 * The vehicles saved on the phone, and the one the next recording is on. That one becomes the recording's `profile`
 * note, so a drive carries what it was recorded on. Kept in the web view's storage. What a vehicle is, and how the
 * form asks for one, is form.ts's.
 */
import type { Spot } from '@buttometer/format';

import { broughtForward, isVehicle, profileFor, type Vehicle } from './form.ts';

export interface Garage {
  vehicles: Vehicle[];
  /** The vehicle picked for the next recording; null for none. */
  chosen: string | null;
}

export const GARAGE_KEY = 'buttometer.vehicles';

/** What `localStorage` gives; a map stands in for it in the tests. */
export interface KeyStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The saved vehicles, ones from an earlier version brought forward; none when nothing is saved or what's saved doesn't read. */
export function loadGarage(store: KeyStore): Garage {
  try {
    const g = JSON.parse(store.getItem(GARAGE_KEY) ?? 'null') as { vehicles?: unknown; chosen?: string | null } | null;
    const vehicles = Array.isArray(g?.vehicles) ? g.vehicles.filter(isVehicle).map(broughtForward) : [];
    const chosen = vehicles.some((v) => v.id === g?.chosen) ? (g?.chosen ?? null) : null;
    return { vehicles, chosen };
  } catch {
    return { vehicles: [], chosen: null };
  }
}

export function saveGarage(store: KeyStore, g: Garage): void {
  store.setItem(GARAGE_KEY, JSON.stringify(g));
}

/** The garage with a vehicle added or changed in place, and picked; saving it is a use. */
export function withVehicle(g: Garage, v: Vehicle, now: number): Garage {
  const used = { ...v, usedAt: now };
  const at = g.vehicles.findIndex((x) => x.id === v.id);
  const vehicles = at < 0 ? [...g.vehicles, used] : g.vehicles.map((x, i) => (i === at ? used : x));
  return { vehicles, chosen: v.id };
}

/** The vehicles in order of last use, the last saved or recorded on first; never used ones last, as added (B9). */
export function byLastUse(vehicles: readonly Vehicle[]): Vehicle[] {
  return [...vehicles].sort((a, b) => (b.usedAt ?? 0) - (a.usedAt ?? 0));
}

/** The garage without a vehicle; nothing is picked if it was. */
export function withoutVehicle(g: Garage, id: string): Garage {
  return { vehicles: g.vehicles.filter((v) => v.id !== id), chosen: g.chosen === id ? null : g.chosen };
}

export function chosenVehicle(g: Garage): Vehicle | null {
  return g.vehicles.find((v) => v.id === g.chosen) ?? null;
}

/** The garage with a vehicle recorded on: picked, used now, and its spot kept as its last, which its next pick starts on (B32). An id not in the garage picks none. */
export function withRecordedOn(g: Garage, id: string | null, spot: Spot, now: number): Garage {
  const found = g.vehicles.some((v) => v.id === id);
  return { vehicles: g.vehicles.map((v) => (v.id === id ? { ...v, usedAt: now, lastSpot: spot } : v)), chosen: found ? id : null };
}

/** The saved vehicle a drive was on: by its ID, or by its name on a drive from before the ID was kept; null once it is removed. */
export function vehicleOf(drive: { vehicle: string; vehicleId?: string } | undefined, vehicles: readonly Vehicle[]): Vehicle | null {
  if (!drive) return null;
  return vehicles.find((v) => (drive.vehicleId ? v.id === drive.vehicleId : v.name === drive.vehicle)) ?? null;
}

/** What the recorder is started with: the picked vehicle's profile note, or nothing when none is picked. */
export function startOptions(g: Garage): { profile?: Record<string, string | number | boolean | null> } {
  const v = chosenVehicle(g);
  return v ? { profile: profileFor(v) } : {};
}
