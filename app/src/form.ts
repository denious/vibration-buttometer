/**
 * The vehicle form's rules, ported from the design's `Phone.dc.html` (design blockers B52 and B53): which parts,
 * numbers and boxes are open, what is missing, what is refused and in what words, and what a change does to the
 * rest. The parts themselves come from the one table every side reads (`@buttometer/format`, parts.ts).
 */
import {
  AXLE_RANGE,
  driveParts,
  type HalfShafts,
  halfShaftsOf as shaftsOf,
  type Layout,
  LAYOUTS,
  partStarts,
  type PartState,
  type Power,
  profileOf,
  readSize,
  type SizeBoxes,
  sizeInches,
  type SizeKind,
  type Spot,
} from '@buttometer/format';

/** The drives as the shop says them (B6): the short form on the choice, the full name for a screen reader. */
export const DRIVES: readonly { key: Layout; short: string; full: string }[] = [
  { key: 'rear', short: 'RWD', full: 'Rear-wheel drive' },
  { key: 'front', short: 'FWD', full: 'Front-wheel drive' },
  { key: 'awd', short: 'AWD', full: 'All-wheel drive' },
  { key: '4wd', short: '4WD', full: 'Four-wheel drive' },
  { key: 'none', short: 'Motorcycle or scooter', full: 'Motorcycle or scooter' },
];
/** B53: a hybrid is the first. */
export const POWERS: readonly { key: Power; label: string }[] = [
  { key: 'gas', label: 'Gas or diesel' },
  { key: 'electric', label: 'Electric' },
];
export type PartKey = 'driveshaft' | 'halfFront' | 'halfRear';
/** B53: the parts the answers rest on, each a checkbox. */
export const PARTS: readonly { key: PartKey; label: string }[] = [
  { key: 'driveshaft', label: 'Driveshaft' },
  { key: 'halfFront', label: 'Front half shafts' },
  { key: 'halfRear', label: 'Rear half shafts' },
];

/** A vehicle as the app keeps it. */
export interface Vehicle {
  id: string;
  name: string;
  layout: Layout;
  /** Null on one saved before it was asked, where nothing says: picked for a drive, its form opens first. */
  power: Power | null;
  driveshaft: boolean;
  halfShafts: HalfShafts;
  /** As the sidewall prints it, the front's where the rear has its own; null on one saved before it was required. */
  tire: string | null;
  tireRear: string | null;
  /** The axle ratio, the rear one on all-wheel drive; null when the owner doesn't know, or with no driveshaft. */
  axle: number | null;
  /** Kept through later saves where it isn't asked (B56). */
  cylinders: number | null;
  /** Asked before, and shown nowhere now; kept as it was saved (B56). */
  transmission?: 'stepped' | 'cvt' | null;
  /** When it was last saved or recorded on, in milliseconds; the list goes by it (B9). */
  usedAt?: number;
  /** Where the device rode on its last drive (B32); none before its first. */
  lastSpot?: Spot | null;
}

/** Both ends' numbers in one kind of size. */
export interface Sizes {
  front: SizeBoxes;
  rear: SizeBoxes;
}

/** The form's tire answer: the kind picked, whether the rear has its own size, and each kind's numbers, kept apart so that a change of kind loses none. */
export interface TireAnswer {
  kind: SizeKind;
  two: boolean;
  mm: Sizes;
  in: Sizes;
}

/** The form's answers, as typed. */
export interface Answers {
  name: string;
  layout: Layout | '';
  power: Power | '';
  driveshaft: boolean;
  halfFront: boolean;
  halfRear: boolean;
  /** What a half shaft was before the driveshaft was taken off or put on, so that doing it back undoes it. */
  kept: Partial<Record<`${'halfFront' | 'halfRear'}${'With' | 'Without'}`, boolean>>;
  axle: string;
  cylinders: string;
  tire: TireAnswer;
}

export type Field = 'name' | 'layout' | 'power' | 'axle' | 'cylinders' | 'tire' | 'tireRear';
/** What Save refuses: the field, its box in a tire size, and the words. */
export interface Refusal {
  field: Field;
  box?: number;
  message: string;
}
/** Where the form is to put the cursor. */
export interface Place {
  field: Field;
  box: number | null;
}

/** The parts by the drive, the power and the driveshaft; null until both the drive and the power are picked. */
function partsBy(layout: Layout | '', power: Power | '', shaft: boolean) {
  return layout && power ? driveParts(layout, power, shaft) : null;
}

/** The parts the drive and the power tick. */
function ticked(layout: Layout | '', power: Power | ''): Pick<Answers, PartKey | 'kept'> {
  const any = partsBy(layout, power, false);
  if (!any) return { driveshaft: false, halfFront: false, halfRear: false, kept: {} };
  const shaft = partStarts(any.driveshaft);
  const parts = partsBy(layout, power, shaft)!;
  return { driveshaft: shaft, halfFront: partStarts(parts.halfFront), halfRear: partStarts(parts.halfRear), kept: {} };
}

/** Each part as its checkbox stands: ticked or not, open or fixed. Until both the drive and the power are picked, all three are fixed and unticked. */
export function partsOf(a: Answers): Record<PartKey, { on: boolean; open: boolean }> {
  const parts = partsBy(a.layout, a.power, a.driveshaft);
  const part = (key: PartKey) => {
    const state = parts?.[key];
    if (!state) return { on: false, open: false };
    return typeof state === 'string' ? { on: state === 'always', open: false } : { on: a[key], open: true };
  };
  return { driveshaft: part('driveshaft'), halfFront: part('halfFront'), halfRear: part('halfRear') };
}

/** Answers after the driveshaft is taken off or put on: a half shaft that goes by it starts again as it does there, and what it was is kept, so that putting the driveshaft back undoes it. */
function withDriveshaft(a: Answers, on: boolean): Answers {
  const now = partsBy(a.layout, a.power, on)!;
  const before = partsBy(a.layout, a.power, !on)!;
  const same = (x: PartState, y: PartState) => JSON.stringify(x) === JSON.stringify(y);
  const next: Answers = { ...a, driveshaft: on, kept: { ...a.kept } };
  for (const part of ['halfFront', 'halfRear'] as const) {
    if (same(now[part], before[part])) continue;
    next.kept[`${part}${on ? 'Without' : 'With'}`] = a[part];
    next[part] = a.kept[`${part}${on ? 'With' : 'Without'}`] ?? partStarts(now[part]);
  }
  return next;
}

/** The axle ratio is open only with a driveshaft (B10), and the cylinders only with a driveshaft and gas or diesel. Neither goes: closed, each stands empty in its place. */
export function asksAxle(a: { layout: Layout | ''; power: Power | '' | null; driveshaft: boolean }): boolean {
  return !!a.layout && !!a.power && a.driveshaft;
}
export function asksCylinders(a: { layout: Layout | ''; power: Power | '' | null; driveshaft: boolean }): boolean {
  return asksAxle(a) && a.power === 'gas';
}
/** With AWD the ratio is the rear axle's: the number on most spec sheets is the front's. */
export function axleLabel(a: { layout: Layout | '' }): string {
  return a.layout === 'awd' ? 'Rear axle ratio' : 'Axle ratio';
}
/** What is no longer asked is dropped, once both the drive and the power are known. */
function askedOnly(a: Answers): Answers {
  if (!a.layout || !a.power) return a;
  return { ...a, axle: asksAxle(a) ? a.axle : '', cylinders: asksCylinders(a) ? a.cylinders : '' };
}

/** Answers after a change of drive or of power: the parts are ticked afresh. B52: Motorcycle or scooter ticks the different size at the rear, and leaving it unticks one that is no different. */
export function withDrive(a: Answers, layout: Layout): Answers {
  const on = layout === 'none';
  const was = a.layout === 'none';
  const tire = on === was || (was && rearDiffers(a.tire)) ? a.tire : withTwoSizes(a.tire, on);
  return askedOnly({ ...a, layout, tire, ...ticked(layout, a.power) });
}
export function withPower(a: Answers, power: Power): Answers {
  return askedOnly({ ...a, power, ...ticked(a.layout, power) });
}
/** Answers after the owner ticks or unticks one part that is open. */
export function withPart(a: Answers, part: PartKey, on: boolean): Answers {
  if (!partsOf(a)[part].open) return a;
  return askedOnly(part === 'driveshaft' ? withDriveshaft(a, on) : { ...a, [part]: on });
}
/** The half shafts as the vehicle keeps them: front, rear, both or none. */
export function halfShaftsOf(a: Answers): HalfShafts {
  const p = partsOf(a);
  return shaftsOf(p.halfFront.on, p.halfRear.on);
}

// B52: the tire size in three number boxes, in the sidewall's order.
export const SIZE_KINDS: readonly { key: SizeKind; label: string; full: string }[] = [
  { key: 'mm', label: 'mm', full: 'Millimeters, such as 265/50R20' },
  { key: 'in', label: 'in', full: 'Inches, such as 33x12.50R15' },
];
interface SizeBox {
  /** What the box holds. */
  label: string;
  /** What is printed after it. */
  after: string | null;
  max: number;
  /** The words that refuse it, and the words where it is the one left empty. */
  refused: string;
  left: string;
}
export const SIZE_BOXES: Record<SizeKind, readonly SizeBox[]> = {
  mm: [
    { label: 'Width, in millimeters', after: '/', max: 1000, refused: 'Enter the width in millimeters, from 1 to 1000, such as 265.', left: 'Enter the width. A tire size needs all three numbers.' },
    {
      label: 'Sidewall height, as a percent of the width',
      after: 'R',
      max: 100,
      refused: 'Enter the sidewall height as a percent of the width, from 1 to 100, such as 50.',
      left: 'Enter the sidewall height. A tire size needs all three numbers.',
    },
    { label: 'Wheel diameter, in inches', after: null, max: 100, refused: 'Enter the wheel diameter in inches, from 1 to 100, such as 20.', left: 'Enter the wheel diameter. A tire size needs all three numbers.' },
  ],
  in: [
    { label: 'Tire height, in inches', after: 'x', max: 1000, refused: 'Enter the tire height in inches, from 1 to 1000, such as 33.', left: 'Enter the tire height. Measure it if it isn’t on the sidewall.' },
    { label: 'Width, in inches', after: 'R', max: 100, refused: 'Enter the width in inches, from 1 to 100, such as 12.50.', left: 'Enter the width. A tire size needs all three numbers.' },
    { label: 'Wheel diameter, in inches', after: null, max: 100, refused: 'Enter the wheel diameter in inches, from 1 to 100, such as 15.', left: 'Enter the wheel diameter. A tire size needs all three numbers.' },
  ],
};

export const CYLINDERS: [number, number] = [1, 16];

export function sizeEmpty(boxes: SizeBoxes): boolean {
  return boxes.every((b) => !b.trim());
}
/** A number as the keyboard types one: 265, 12.50. Not 2e2, which a script would take. */
const NUMBER = /^\d+(\.\d+)?$/;
/** The first box to fix and how, or null where the size is right or has nothing in it, which is missing (B53) rather than refused. */
export function sizeProblem(kind: SizeKind, boxes: SizeBoxes): { box: number; message: string } | null {
  if (sizeEmpty(boxes)) return null;
  for (const [i, b] of SIZE_BOXES[kind].entries()) {
    const x = boxes[i].trim();
    if (!x) return { box: i, message: b.left };
    if (!(NUMBER.test(x) && Number(x) >= 1 && Number(x) <= b.max)) return { box: i, message: b.refused };
  }
  return null;
}
/** The tire's height, once all three numbers are in and right. */
export function heightText(kind: SizeKind, boxes: SizeBoxes): string {
  if (sizeEmpty(boxes) || sizeProblem(kind, boxes)) return '';
  const h = sizeInches({ kind, boxes });
  return h == null ? '' : `${h.toFixed(1)} in tall`;
}
/** What stands before the wheel: a motorcycle's or a scooter's sidewall has a dash, any other an R. It makes no difference to the size. */
export function beforeWheel(layout: Layout | ''): string {
  return layout === 'none' ? '-' : 'R';
}
/** A size as the sidewall prints it; null with nothing in it. */
export function sizeText(kind: SizeKind, boxes: SizeBoxes, layout: Layout | ''): string | null {
  return sizeEmpty(boxes) ? null : boxes[0].trim() + (kind === 'in' ? 'x' : '/') + boxes[1].trim() + beforeWheel(layout) + boxes[2].trim();
}
const NO_SIZE: SizeBoxes = ['', '', ''];
/** A motorcycle or scooter with no size saved opens with the different size ticked; one saved with a single size keeps it. An old size of two numbers goes in as inches, its height left for the owner to measure. */
export function tireAnswer(front: string | null, rear: string | null, layout: Layout | ''): TireAnswer {
  const f = readSize(front);
  const r = readSize(rear);
  const blank: Sizes = { front: NO_SIZE, rear: NO_SIZE };
  const kind = (f ?? r)?.kind ?? 'mm';
  return { kind, two: !!rear || (layout === 'none' && !f), mm: blank, in: blank, [kind]: { front: f?.boxes ?? NO_SIZE, rear: r?.boxes ?? NO_SIZE } };
}
/** A number typed into a box. */
export function withBox(tire: TireAnswer, end: keyof Sizes, box: number, value: string): TireAnswer {
  const sizes = tire[tire.kind];
  return { ...tire, [tire.kind]: { ...sizes, [end]: sizes[end].map((x, i) => (i === box ? value : x)) } };
}
/** The checkbox for a different size at the rear. Ticked, the rear's boxes open holding the front's numbers; unticked, they follow the front's again. */
export function withTwoSizes(tire: TireAnswer, on: boolean): TireAnswer {
  const rear = (s: Sizes): Sizes => ({ front: s.front, rear: on ? s.front : NO_SIZE });
  return { ...tire, two: on, mm: rear(tire.mm), in: rear(tire.in) };
}
/** The rear's boxes as they show: its own numbers, or the front's as they are typed. */
export function rearBoxes(tire: TireAnswer): SizeBoxes {
  return tire.two ? tire[tire.kind].rear : tire[tire.kind].front;
}
/** Whether the rear really has another size: ticked, with numbers other than the front's. Only then is it saved apart. */
export function rearDiffers(tire: TireAnswer): boolean {
  const s = tire[tire.kind];
  return tire.two && !sizeEmpty(s.rear) && s.rear.some((x, i) => x.trim() !== s.front[i].trim());
}
/** What Save refuses in the tire size. One with nothing in it is missing, not refused. */
export function tireRefusal(tire: TireAnswer): Refusal | null {
  const sizes = tire[tire.kind];
  const front = sizeProblem(tire.kind, sizes.front);
  if (front) return { field: 'tire', ...front };
  const rear = tire.two ? sizeProblem(tire.kind, sizes.rear) : null;
  return rear ? { field: 'tireRear', ...rear } : null;
}

/** B13, B53: what is missing is marked with this word by its label and no line of its own; a line under a field only refuses what was typed. */
export const MISSING_MARK = 'Required';
/** B53: the gray text in an empty box: what a name is, and the one answer that may be left out. */
export const NAME_EXAMPLE = 'Year, make and model';
export const AXLE_OPTIONAL = 'Optional';

/** The answers Save waits for that are still missing, from the top of the form down: all but the axle ratio. */
export function missingIn(a: Answers): Field[] {
  const sizes = a.tire[a.tire.kind];
  const out: Field[] = [];
  if (!a.name.trim()) out.push('name');
  if (!a.layout) out.push('layout');
  if (!a.power) out.push('power');
  if (asksCylinders(a) && !a.cylinders.trim()) out.push('cylinders');
  if (sizeEmpty(sizes.front)) out.push('tire');
  if (a.tire.two && sizeEmpty(sizes.rear)) out.push('tireRear');
  return out;
}
/** The first thing typed that can't be, and how to put it right, from the top of the form down. */
export function refusedIn(a: Answers, others: readonly Vehicle[], id: string): Refusal | null {
  const name = a.name.trim();
  if (name && others.some((v) => v.id !== id && v.name.toLowerCase() === name.toLowerCase())) return { field: 'name', message: `A vehicle named ${name} already exists. Enter a different name.` };
  const [least, most] = AXLE_RANGE;
  const axle = asksAxle(a) ? a.axle.trim() : '';
  if (axle && !(NUMBER.test(axle) && Number(axle) >= least && Number(axle) <= most)) return { field: 'axle', message: `Enter an axle ratio from ${least} to ${most}, such as 3.73.` };
  const cylinders = asksCylinders(a) ? a.cylinders.trim() : '';
  if (cylinders && !(/^\d+$/.test(cylinders) && Number(cylinders) >= CYLINDERS[0] && Number(cylinders) <= CYLINDERS[1])) {
    return { field: 'cylinders', message: `Enter a whole number of cylinders, from ${CYLINDERS[0]} to ${CYLINDERS[1]}.` };
  }
  return tireRefusal(a.tire);
}
const FORM_ORDER: readonly Field[] = ['name', 'layout', 'power', 'axle', 'cylinders', 'tire', 'tireRear'];
/** What Save marks: everything missing, the first thing refused, and the first of the two to bring into view (B15). Null where the form is whole. */
export function toFix(a: Answers, others: readonly Vehicle[], id: string): { missing: Field[]; error: Refusal | null; at: Place } | null {
  const missing = missingIn(a);
  const error = refusedIn(a, others, id);
  const all: Place[] = missing.map((f) => ({ field: f, box: f === 'tire' || f === 'tireRear' ? 0 : null }));
  if (error) all.push({ field: error.field, box: error.box ?? null });
  if (!all.length) return null;
  all.sort((x, y) => FORM_ORDER.indexOf(x.field) - FORM_ORDER.indexOf(y.field));
  return { missing, error, at: all[0] };
}
/** A refusal goes with its box: once the box is closed, its line goes too. */
export function refusalHolds(error: Refusal | null, a: Answers): boolean {
  if (!error) return false;
  if (error.field === 'axle') return asksAxle(a);
  if (error.field === 'cylinders') return asksCylinders(a);
  return error.field !== 'tireRear' || a.tire.two;
}

/** A new vehicle's form: nothing picked, nothing ticked. */
export function blankAnswers(): Answers {
  return { name: '', layout: '', power: '', ...ticked('', ''), axle: '', cylinders: '', tire: tireAnswer(null, null, '') };
}
/** A saved vehicle's answers, as the form opens on them. */
export function answersOf(v: Vehicle): Answers {
  return {
    name: v.name,
    layout: v.layout,
    power: v.power ?? '',
    driveshaft: v.driveshaft,
    halfFront: v.halfShafts === 'front' || v.halfShafts === 'both',
    halfRear: v.halfShafts === 'rear' || v.halfShafts === 'both',
    kept: {},
    axle: v.axle == null ? '' : String(v.axle),
    cylinders: v.cylinders == null || !asksCylinders(v) ? '' : String(v.cylinders),
    tire: tireAnswer(v.tire, v.tireRear, v.layout),
  };
}
/** Whether a saved vehicle lacks something the form requires; picked for a drive, its form opens first, with what is missing marked. */
export function vehicleLacks(v: Vehicle): boolean {
  const a = answersOf(v);
  return missingIn(a).length > 0 || !!tireRefusal(a.tire);
}

/** A vehicle from a whole form (`toFix` finds nothing), over what it was saved as before. */
export function vehicleFrom(a: Answers, id: string, was?: Vehicle): Vehicle {
  if (!a.layout || !a.power) throw new Error('A vehicle needs its drive and its power.');
  const sizes = a.tire[a.tire.kind];
  const v: Vehicle = {
    id,
    name: a.name.trim(),
    layout: a.layout,
    power: a.power,
    driveshaft: partsOf(a).driveshaft.on,
    halfShafts: halfShaftsOf(a),
    tire: sizeText(a.tire.kind, sizes.front, a.layout),
    tireRear: rearDiffers(a.tire) ? sizeText(a.tire.kind, sizes.rear, a.layout) : null,
    axle: asksAxle(a) && a.axle.trim() ? Number(a.axle) : null,
    // B56: the transmission, and a cylinder count that isn't asked, stay as they were saved
    cylinders: asksCylinders(a) ? Number(a.cylinders) : (was?.cylinders ?? null),
    transmission: was?.transmission ?? null,
    lastSpot: was?.lastSpot ?? null,
  };
  profileOf(profileFor(v)); // read as the recording's note will be
  return v;
}

/**
 * The recording's `profile` note for a vehicle: its answers only. Its name stays on the phone, since a recording
 * carries nothing that names the vehicle (docs/recording-format.md), and so does what the form no longer asks of it.
 */
export function profileFor(v: Vehicle, spot: Spot | null = v.lastSpot ?? null): Record<string, string | number | boolean | null> {
  return {
    layout: v.layout,
    power: v.power,
    driveshaft: v.driveshaft,
    halfShafts: v.halfShafts,
    tire: v.tire,
    tireRear: v.tireRear,
    axle: v.axle,
    cylinders: asksCylinders(v) ? v.cylinders : null,
    spot,
  };
}

/** One size, or both with their axles. */
export function tiresText(v: Pick<Vehicle, 'tire' | 'tireRear'>): string | null {
  return v.tireRear ? `${v.tire} front, ${v.tireRear} rear` : v.tire;
}
/** A vehicle's line in the list and the pick (B6: the shop's short forms). */
export function describe(v: Vehicle): string {
  return [
    DRIVES.find((d) => d.key === v.layout)?.short,
    v.power === 'electric' ? 'electric' : null,
    tiresText(v),
    !v.driveshaft ? null : v.axle == null ? 'axle unknown' : `axle ${v.axle}`,
    asksCylinders(v) && v.cylinders != null ? `${v.cylinders} cylinders` : null,
  ]
    .filter(Boolean)
    .join(', ');
}

/** A vehicle as an app before 0.11.1 kept it. */
interface Before {
  id: string;
  name: string;
  layout: Layout;
  tire?: string | null;
  axle?: number | null;
  cylinders?: number | null;
  transmission?: 'stepped' | 'cvt';
  usedAt?: number;
  lastSpot?: Spot;
}
/**
 * A vehicle saved before the power and the parts were asked: Belt or chain drive is Motorcycle or scooter, gas; any
 * other keeps its drive, with the parts it starts with. One saved with cylinders is gas or diesel; one without says
 * nothing of its power, which is then missing. Its tire size goes into the boxes.
 */
export function broughtForward(v: Vehicle | Before): Vehicle {
  if ('power' in v && v.power !== undefined) return v;
  const parts = ticked(v.layout, 'gas');
  const size = readSize(v.tire);
  return {
    id: v.id,
    name: v.name,
    layout: v.layout,
    power: v.layout === 'none' || v.cylinders != null ? 'gas' : null,
    driveshaft: parts.driveshaft,
    halfShafts: shaftsOf(parts.halfFront, parts.halfRear),
    tire: !size ? null : tireRefusal(tireAnswer(v.tire ?? null, null, v.layout)) ? v.tire! : sizeText(size.kind, size.boxes, v.layout),
    tireRear: null,
    axle: parts.driveshaft ? (v.axle ?? null) : null,
    cylinders: v.cylinders ?? null,
    transmission: v.transmission ?? null,
    usedAt: v.usedAt,
    lastSpot: v.lastSpot ?? null,
  };
}

/** Whether what is kept under a vehicle's name is one: an ID, a name and a drive this app knows. */
export function isVehicle(v: unknown): v is Vehicle | Before {
  const x = v as Partial<Vehicle> | null;
  return !!x && typeof x.id === 'string' && typeof x.name === 'string' && LAYOUTS.includes(x.layout as Layout);
}
