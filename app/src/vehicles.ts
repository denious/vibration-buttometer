/**
 * The vehicles saved on the phone, and the one picked for the next recording. The picked
 * one becomes the recording's `profile` note at Start, so a drive carries what it was recorded on. Kept in
 * the web view's storage. Drawn by Phone.tsx, as design round v1.1 draws them.
 */
import { AXLE_RANGE, hasDriveshaft, type Layout, LAYOUTS, profileOf, type Spot, tireDiameterInches } from '@buttometer/format';

export interface Vehicle {
  id: string;
  name: string;
  layout: Layout;
  /** As on the sidewall; null when not given. */
  tire: string | null;
  /** The axle ratio, the rear one on all-wheel drive; null when the owner doesn't know, or with no driveshaft. */
  axle: number | null;
  cylinders: number | null;
  transmission: 'stepped' | 'cvt';
  /** When it was last saved or picked at Start, in milliseconds; the list goes by it (design blocker B9). */
  usedAt?: number;
  /** Where the device rode on its last drive, which Start's pick starts on (B32); none before its first. */
  lastSpot?: Spot;
}

/** The form's answers as typed. */
export interface VehicleAnswers {
  name: string;
  layout: string;
  tire: string;
  axle: string;
  cylinders: string;
  transmission: string;
}

/** The drives as the shop says them (design blocker B6): the short form on screen, the full name for a screen reader. */
export const DRIVES: readonly { key: Layout; short: string; full: string }[] = [
  { key: 'rear', short: 'RWD', full: 'Rear-wheel drive' },
  { key: 'front', short: 'FWD', full: 'Front-wheel drive' },
  { key: 'awd', short: 'AWD', full: 'All-wheel drive' },
  { key: '4wd', short: '4WD', full: 'Four-wheel drive' },
  { key: 'none', short: 'Belt or chain drive', full: 'Belt or chain drive' },
];

export const TRANSMISSIONS: readonly { key: Vehicle['transmission']; label: string }[] = [
  { key: 'stepped', label: 'Automatic or manual' },
  { key: 'cvt', label: 'CVT' },
];

/** The axle ratio is asked only where a driveshaft turns at it (B10). */
export function asksAxle(layout: string): boolean {
  return LAYOUTS.includes(layout as Layout) && hasDriveshaft(layout as Layout);
}

/** The answers after a change of drive: a drive with no axle ratio drops one typed in, so switching back shows it empty. */
export function withDrive(a: VehicleAnswers, layout: string): VehicleAnswers {
  return { ...a, layout, ...(asksAxle(layout) ? {} : { axle: '' }) };
}

export const CYLINDERS: [number, number] = [1, 16];

export class AnswerError extends Error {
  readonly field: keyof VehicleAnswers;
  constructor(field: keyof VehicleAnswers, message: string) {
    super(message);
    this.field = field;
  }
}

/** A vehicle from the form's answers, or an AnswerError naming the first answer to fix and how. */
export function vehicleFrom(a: VehicleAnswers, others: readonly Vehicle[], id: string): Vehicle {
  const name = a.name.trim();
  // An empty name has no sentence of its own: its box is marked and the line under it stays (B13).
  if (!name) throw new AnswerError('name', '');
  if (others.some((v) => v.id !== id && v.name.toLowerCase() === name.toLowerCase())) {
    throw new AnswerError('name', `There is already a vehicle named ${name}.`);
  }
  if (!LAYOUTS.includes(a.layout as Layout)) throw new AnswerError('layout', 'Pick which wheels drive.');
  const tire = a.tire.trim() || null;
  if (tire && tireDiameterInches(tire) == null) {
    throw new AnswerError('tire', 'Copy the size from the tire’s sidewall, as 225/65R17 or 33x12.50R15.');
  }
  // Asked only where a driveshaft turns at it: a ratio typed in before switching to FWD or a belt is dropped.
  const axle = asksAxle(a.layout) && a.axle.trim() ? Number(a.axle) : null;
  if (axle !== null && !(axle >= AXLE_RANGE[0] && axle <= AXLE_RANGE[1])) {
    throw new AnswerError('axle', `An axle ratio is a number from ${AXLE_RANGE[0]} to ${AXLE_RANGE[1]}, such as 3.73; leave it empty if you don’t know it.`);
  }
  const cylinders = a.cylinders.trim() ? Number(a.cylinders) : null;
  if (cylinders !== null && !(Number.isInteger(cylinders) && cylinders >= CYLINDERS[0] && cylinders <= CYLINDERS[1])) {
    throw new AnswerError('cylinders', `The cylinder count is a whole number from ${CYLINDERS[0]} to ${CYLINDERS[1]}; leave it empty for an electric motor.`);
  }
  if (a.transmission !== 'stepped' && a.transmission !== 'cvt') throw new AnswerError('transmission', 'Pick the gearbox.');
  const v: Vehicle = { id, name, layout: a.layout as Layout, tire, axle, cylinders, transmission: a.transmission };
  profileOf(profileFor(v)); // read as the recording's note will be
  return v;
}

/** A saved vehicle's answers, to edit it. */
export function answersOf(v: Vehicle): VehicleAnswers {
  return {
    name: v.name,
    layout: v.layout,
    tire: v.tire ?? '',
    axle: v.axle == null ? '' : String(v.axle),
    cylinders: v.cylinders == null ? '' : String(v.cylinders),
    transmission: v.transmission,
  };
}

export const BLANK: VehicleAnswers = { name: '', layout: 'rear', tire: '', axle: '', cylinders: '', transmission: 'stepped' };

/**
 * The recording's `profile` note for a vehicle: its answers only. Its name stays on the phone, since a recording
 * carries nothing that names the vehicle (docs/recording-format.md).
 */
export function profileFor(v: Vehicle): Record<string, string | number | null> {
  return { layout: v.layout, tire: v.tire, axle: v.axle, cylinders: v.cylinders, transmission: v.transmission, spot: v.lastSpot ?? null };
}

/** A vehicle's line in the list and Start's pick, in the shop's short forms; no axle for a drive with none. */
export function describe(v: Vehicle): string {
  return [
    DRIVES.find((d) => d.key === v.layout)?.short,
    v.tire,
    !asksAxle(v.layout) ? null : v.axle == null ? 'axle unknown' : `axle ${v.axle}`,
    v.cylinders == null ? null : `${v.cylinders} cylinders`,
    v.transmission === 'cvt' ? 'CVT' : null,
  ]
    .filter(Boolean)
    .join(', ');
}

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

/** The saved vehicles; none when nothing is saved or what's saved doesn't read. */
export function loadGarage(store: KeyStore): Garage {
  try {
    const g = JSON.parse(store.getItem(GARAGE_KEY) ?? 'null') as Partial<Garage> | null;
    const vehicles = Array.isArray(g?.vehicles) ? g.vehicles.filter((v) => v && typeof v.id === 'string' && typeof v.name === 'string' && LAYOUTS.includes(v.layout)) : [];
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

/** The vehicles in order of last use, the last saved or picked at Start first; never used ones last, as added. */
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

/** The garage with a vehicle's spot kept as its last, which its next Start's pick starts on (B32). */
export function withSpot(g: Garage, id: string, spot: Spot): Garage {
  return { ...g, vehicles: g.vehicles.map((v) => (v.id === id ? { ...v, lastSpot: spot } : v)) };
}

/** The garage with another vehicle picked at Start, or none, which uses it; an id not in the garage picks none. */
export function withChosen(g: Garage, id: string | null, now: number): Garage {
  const found = g.vehicles.some((v) => v.id === id);
  return { vehicles: found ? g.vehicles.map((v) => (v.id === id ? { ...v, usedAt: now } : v)) : g.vehicles, chosen: found ? id : null };
}

export const RECORDINGS_KEY = 'buttometer.recordings';

/** What the app notes on the phone beside a recording at Start: never written into the recording itself. */
export interface RecordingNote {
  /** The vehicle's name at Start; null for none. */
  vehicle: string | null;
  /** When it started, in milliseconds. */
  startedAt: number;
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
export function noteRecording(store: KeyStore, file: string, vehicle: string | null, startedAt: number): void {
  store.setItem(RECORDINGS_KEY, JSON.stringify({ ...notes(store), [file]: { vehicle, startedAt } }));
}

/** What was noted at a recording's Start; undefined for one the app didn't note, such as one made before it did. */
export function recordingNote(store: KeyStore, file: string): RecordingNote | undefined {
  const n = notes(store)[file];
  return n && typeof n.startedAt === 'number' && (typeof n.vehicle === 'string' || n.vehicle === null) ? n : undefined;
}

/** Drops the notes of recordings no longer on the phone, deleted ones among them. */
export function keepNotesFor(store: KeyStore, files: readonly string[]): void {
  const all = notes(store);
  const kept = Object.fromEntries(Object.entries(all).filter(([f]) => files.includes(f)));
  if (Object.keys(kept).length !== Object.keys(all).length) store.setItem(RECORDINGS_KEY, JSON.stringify(kept));
}

/** What Start passes the recorder: the picked vehicle's profile note, or nothing when none is picked. */
export function startOptions(g: Garage): { profile?: Record<string, string | number | null> } {
  const v = chosenVehicle(g);
  return v ? { profile: profileFor(v) } : {};
}
