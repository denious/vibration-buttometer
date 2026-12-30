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

export const RECORDINGS_KEY = 'buttometer.recordings';

/** What the app notes on the phone beside a recording at its start: never written into the recording itself. */
export interface RecordingNote {
  /** The vehicle's name then; null for none. */
  vehicle: string | null;
  /** When it started, in milliseconds. */
  startedAt: number;
  /** The vehicle's own ID, which its name can change under; none on a note from before 0.11.1. */
  vehicleId?: string;
}

function notes(store: KeyStore): Record<string, RecordingNote> {
  try {
    const n = JSON.parse(store.getItem(RECORDINGS_KEY) ?? '{}') as unknown;
    return n && typeof n === 'object' && !Array.isArray(n) ? (n as Record<string, RecordingNote>) : {};
  } catch {
    return {};
  }
}

/** Notes which vehicle a recording was started on, and when (design blocker B7). */
export function noteRecording(store: KeyStore, file: string, vehicle: Pick<Vehicle, 'id' | 'name'>, startedAt: number): void {
  const note: RecordingNote = { vehicle: vehicle.name, startedAt, vehicleId: vehicle.id };
  store.setItem(RECORDINGS_KEY, JSON.stringify({ ...notes(store), [file]: note }));
}

/** What was noted at a recording's start; undefined for one the app didn't note, such as one made before it did. */
export function recordingNote(store: KeyStore, file: string): RecordingNote | undefined {
  const n = notes(store)[file];
  return n && typeof n.startedAt === 'number' && (typeof n.vehicle === 'string' || n.vehicle === null) ? n : undefined;
}

/** The saved vehicle a recording was made on: by its ID, or by its name on a note from before the ID was kept; null once it is removed. */
export function vehicleOf(note: RecordingNote | undefined, vehicles: readonly Vehicle[]): Vehicle | null {
  if (!note) return null;
  return vehicles.find((v) => (note.vehicleId ? v.id === note.vehicleId : v.name === note.vehicle)) ?? null;
}

/** Drops the notes of recordings no longer on the phone, deleted ones among them. */
export function keepNotesFor(store: KeyStore, files: readonly string[]): void {
  const all = notes(store);
  const kept = Object.fromEntries(Object.entries(all).filter(([f]) => files.includes(f)));
  if (Object.keys(kept).length !== Object.keys(all).length) store.setItem(RECORDINGS_KEY, JSON.stringify(kept));
}

/** What the recorder is started with: the picked vehicle's profile note, or nothing when none is picked. */
export function startOptions(g: Garage): { profile?: Record<string, string | number | boolean | null> } {
  const v = chosenVehicle(g);
  return v ? { profile: profileFor(v) } : {};
}
