/**
 * A tire size as the sidewall prints it, and its three numbers: `265/50R20` in millimeters, `33x12.50R15` in
 * inches, a motorcycle's with a dash before the wheel. The form, a recording's `profile` note and whatever reads
 * the note take a size apart here, so a size one of them takes is never one another can't read.
 */

export type SizeKind = 'mm' | 'in';

/** The three numbers as typed: width, sidewall percent and wheel in `mm`; height, width and wheel in `in`. */
export type SizeBoxes = [string, string, string];

export interface TireSize {
  kind: SizeKind;
  boxes: SizeBoxes;
}

const MM_PER_IN = 25.4;
const NUMBER = String.raw`(\d+(?:\.\d+)?)`;

/** Printed whole, by `sizeText` or on a sidewall with nothing around it: any numbers. */
const WHOLE_MM = new RegExp(`^${NUMBER}/${NUMBER}(?:R|-)${NUMBER}$`);
const WHOLE_IN = new RegExp(`^${NUMBER}X${NUMBER}(?:R|-)${NUMBER}$`);
/** With the letters and the load index a sidewall has around it, `LT245/75R16 120/116S`: the digits a road tire has. */
const MARKED_MM = /(\d{2,4})\/(\d{2,3})(?:Z?R|-|D|B)(\d{2}(?:\.\d)?)/;
const MARKED_IN = /^(\d{2}(?:\.\d+)?)X(\d{1,2}(?:\.\d+)?)(?:R|-)(\d{2}(?:\.\d)?)/;
/** An old size of two numbers, `3.25-19`: the width and the wheel, in inches, with no height on it. */
const OLD_IN = /^(\d(?:\.\d+)?)(?:R|-)(\d{2}(?:\.\d)?)/;

/** A size taken apart, or null where it is none this knows. An old size of two numbers has its height empty. */
export function readSize(text: string | null | undefined): TireSize | null {
  const s = (text ?? '').toUpperCase().replace(/\s+/g, '');
  const mm = WHOLE_MM.exec(s) ?? MARKED_MM.exec(s);
  if (mm) return { kind: 'mm', boxes: [mm[1], mm[2], mm[3]] };
  const inch = WHOLE_IN.exec(s) ?? MARKED_IN.exec(s);
  if (inch) return { kind: 'in', boxes: [inch[1], inch[2], inch[3]] };
  const old = OLD_IN.exec(s);
  return old ? { kind: 'in', boxes: ['', old[1], old[2]] } : null;
}

/** The outside diameter in inches, or null where one of the numbers it takes is missing. */
export function sizeInches({ kind, boxes }: TireSize): number | null {
  const [first, second, wheel] = boxes.map((b) => (b.trim() ? Number(b) : NaN));
  const across = kind === 'in' ? first : (2 * first * second) / 100 / MM_PER_IN + wheel;
  return Number.isFinite(across) && across > 0 ? across : null;
}

/** The tire's outside diameter in inches from its sidewall size, or null if the size isn't one this reads. */
export function tireDiameterInches(size: string): number | null {
  const read = readSize(size);
  return read ? sizeInches(read) : null;
}
