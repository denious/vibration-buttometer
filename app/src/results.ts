/**
 * A drive's results as the design draws them (design blockers B34, B35, B54, B55 and B58): the round's named
 * functions that turn the server's answers into what the screens show: the stars, worst first, each answer's name
 * and causes, and its charts. Nothing here measures; it only names, words and lays out.
 */
import {
  type AnswerKey,
  type AnswerReading,
  type Chart,
  type DriveReading,
  type Effort,
  type HalfShafts,
  type Layout,
  type Line,
  type Spot,
  type Stages,
  type Stars,
  startingParts,
  type TireTurns,
  type Together,
} from '@buttometer/format';

import { axleLabel } from './form.ts';
import { A_GUIDE } from './opening.ts';
import { clock, SPOTS } from './screen.ts';
import type { Unreadable } from './way.ts';

/** What the results' screen draws: the server's answers, or why there are none (B40). */
export type Shown = DriveReading | { unreadable: Unreadable };

/** Feature flag (B56): the engine's answers, stages and lines. With it off no screen shows or asks anything of the engine. */
export const ENGINE_SHOWN = false;

/** The results' last line, in the shop's words. */
export const GUIDE_LINE = `${A_GUIDE} Check the part before replacing it.`;

/** The vehicle as the drive was recorded on it: what an answer's name and causes go by. */
export interface Car {
  layout: Layout;
  halfShafts: HalfShafts;
}
export function carOf(r: DriveReading): Car {
  return { layout: r.layout, halfShafts: r.halfShafts ?? startingParts(r.layout, 'gas').halfShafts };
}

// B34: the answers in the round's words.
const ANSWER_WORDS: Record<AnswerKey, { name: string; causes: string }> = {
  'wheel-balance': { name: 'Wheel and tire balance', causes: 'A low rating points to a tire or wheel out of balance, or a bent wheel.' },
  'tire-round': { name: 'Tire out of round', causes: 'A low rating points to a tire that is out of round or has flat spots.' },
  brakes: { name: 'Brakes', causes: 'A low rating points to a rotor or drum that makes the tires shake more while braking.' },
  'shaft-balance': { name: 'Driveshaft balance', causes: 'A low rating points to a driveshaft that is out of balance or bent.' },
  'u-joints': { name: 'U-joints', causes: 'A low rating points to worn U-joints or incorrect U-joint angles.' },
  'axle-joints': { name: 'Axle joints', causes: 'A low rating points to a worn inner joint. The vibration rises only when the vehicle pulls away.' },
  // B56: not shown, and their words not drawn, while the flag is off
  idle: { name: 'Engine at idle', causes: 'The engine mounts, or the idle itself.' },
  misfire: { name: 'Misfire', causes: 'The cylinders not pulling alike.' },
};
const ENGINE_KEYS: readonly AnswerKey[] = ['idle', 'misfire'];
/** The order between answers with the same stars. */
const ORDER: AnswerKey[] = ['wheel-balance', 'tire-round', 'brakes', 'shaft-balance', 'u-joints', 'axle-joints', 'idle', 'misfire'];

/** The answers this app shows; any other, from a newer server, is left out. */
export const ANSWER_KEYS: readonly AnswerKey[] = ORDER.filter((k) => ENGINE_SHOWN || !ENGINE_KEYS.includes(k));

type Told = Pick<AnswerReading, 'key' | 'axle'>;

/** B54: a name with its axle in front, "Front wheel and tire balance"; B53: the joints say theirs the same way. */
function withAxle(name: string, axle: HalfShafts | undefined): string {
  const said = axle === 'front' ? 'Front ' : axle === 'rear' ? 'Rear ' : null;
  return said ? said + name.charAt(0).toLowerCase() + name.slice(1) : name;
}
/** On all-wheel drive the driveshaft is the propshaft. The tires' answers say their axle where a drive told the two apart, and the joints where the half shafts are, with nothing said of both ends. */
export function answerName(a: Told, car: Car): string {
  if (a.key === 'shaft-balance' && car.layout === 'awd') return 'Propshaft balance';
  return withAxle(ANSWER_WORDS[a.key].name, a.key === 'axle-joints' ? car.halfShafts : a.axle);
}
export function answerCauses(a: Told, car: Car): string {
  if (a.key === 'shaft-balance' && car.layout === 'awd') return 'A low rating points to a propshaft that is out of balance or bent.';
  if (a.key === 'axle-joints' && car.halfShafts === 'both') return 'A low rating points to a worn inner joint, front or rear. The vibration rises only when the vehicle pulls away.';
  return ANSWER_WORDS[a.key].causes;
}
/** B54: an answer's own name in the app, since the tires' stand twice where the axles were told apart. */
export function answerId(a: Told): string {
  return a.axle ? `${a.key}-${a.axle}` : a.key;
}
/** B54: a vehicle with two tire sizes, on a drive that couldn't tell the axles apart: each of the tires' answers says it is for all four, on its row, and why once opened. */
export const FOR_ALL = {
  row: 'All four tires',
  opened: {
    driving: 'This rating covers all four tires. The drive had too little steady driving to separate the front from the rear.',
    sizes: 'This rating covers all four tires. The front and rear sizes are too close in height to separate.',
    smooth: 'This rating covers all four tires. The drive couldn’t separate the front from the rear.',
  } satisfies Record<Together, string>,
} as const;
export function forAllFour(a: Told, r: DriveReading): Together | null {
  return (a.key === 'wheel-balance' || a.key === 'tire-round') && !a.axle ? (r.tires?.together ?? null) : null;
}

/** B58: the driveshaft's balance and the U-joints are both read at the axle ratio. Entered, nothing is said. Left empty, the opened answer says what the drive made it, or that it couldn't, and both then stand as not checked. A drive is never read twice, so either way the ratio is for the next one. */
export function ratioNote(a: Told, r: DriveReading): string | null {
  if ((a.key !== 'shaft-balance' && a.key !== 'u-joints') || r.axle?.from === 'entered') return null;
  const name = axleLabel(r).toLowerCase();
  return r.axle
    ? `Calculated ${name}: ${r.axle.ratio}. If incorrect, enter the correct ratio and record again.`
    : `The ${name} wasn’t entered and couldn’t be calculated from this drive. Enter it and record again.`;
}
/** B58: the way from that note to the vehicle's form, at the axle ratio. */
export function ratioWay(r: DriveReading): string {
  return `Enter the ${axleLabel(r).toLowerCase()}`;
}

/** Worst first: fewest stars first, the order above between equals and the front before the rear, the not-checked ones last. */
export function orderAnswers<T extends Told & { stars: Stars | null }>(answers: readonly T[]): T[] {
  const at = (a: T) => 2 * ORDER.indexOf(a.key) + (a.axle === 'rear' ? 1 : 0);
  return answers
    .filter((a) => ANSWER_KEYS.includes(a.key))
    .sort((a, b) => Number(a.stars == null) - Number(b.stars == null) || (a.stars ?? 0) - (b.stars ?? 0) || at(a) - at(b));
}
/** The top says so plainly only when every answer listed is at five stars. */
export function allAtFive(answers: readonly { stars: Stars | null }[]): boolean {
  return answers.length > 0 && answers.every((a) => a.stars === 5);
}
export const ALL_AT_FIVE = 'All parts are rated five stars. No faults were found.';
/** Five stars, that many filled. */
export function starMarks(stars: number): boolean[] {
  return [1, 2, 3, 4, 5].map((i) => i <= stars);
}
export function starsLabel(stars: Stars | null): string {
  return stars == null ? 'Not checked' : `${stars} of 5 stars`;
}
/** The pale band of a star count, five pale green to one pale red. */
const BANDS: Record<number, string> = { 1: 'var(--band-1)', 2: 'var(--band-2)', 3: 'var(--band-3)', 4: 'var(--band-4)', 5: 'var(--band-5)' };
export function bandColor(stars: number | null): string {
  return stars == null ? 'var(--ground-soft)' : BANDS[stars];
}

// B55: the brakes and the joints against how hard the vehicle braked or pulled away. What counts as moderate is the
// server's to say, in the answer; the screen says it in words.
/** Why an answer wasn't checked; null for want of the axle ratio, which `ratioNote` says. */
export function notCheckedText(a: Pick<AnswerReading, 'key' | 'why'>): string | null {
  if (a.why === 'ratio') return null;
  if (a.why === 'light') {
    return a.key === 'brakes'
      ? 'This drive had too little moderate braking to rate the brakes. Record again and brake moderately three times or more, where it is safe.'
      : 'This drive had too little moderate acceleration to rate the axle joints. Record again and accelerate moderately from a stop twice or more, where it is safe.';
  }
  return a.why === 'brake' ? 'This drive had no braking, which is needed to rate the brakes.' : 'This drive had too little data to rate this part.';
}
/** The axis: to 0.4 g, and to the next 0.1 over the hardest where a drive goes further. */
export function gAxis(hardest: number): number {
  return Math.max(0.4, Math.ceil(10 * hardest + 0.2) / 10);
}
/** A tick every 0.1, or every 0.2 past 0.6 and at large text, where they would run together; the last says "g". */
export function gTicks(axisMax: number, textScale: number): { at: number; text: string }[] {
  const step = axisMax > 0.65 || textScale > 1.4 ? 2 : 1;
  const out: { at: number; text: string }[] = [];
  for (let k = 0; k <= Math.round(10 * axisMax); k += step) out.push({ at: k / 10 / axisMax, text: k ? (k / 10).toFixed(1) : '0' });
  out[out.length - 1].text += ' g';
  return out;
}
/** The line under the axis. */
const G_NOTES = { braking: 'Shows how hard the vehicle braked.', pulling: 'Shows how hard the vehicle pulled away.' } as const;
/** Under the axis, either side of where they are rated. */
export const EFFORT_SIDES = { light: 'Light, not rated', rated: 'Moderate or harder, rated' } as const;
/** A dot touched: whether it counted, in words, and when it was. */
export function effortText(view: 'braking' | 'pulling', e: Effort): string {
  const [what, way] = view === 'braking' ? ['braking', 'from'] : ['acceleration', 'up to'];
  return `${e.rated ? 'Moderate or harder' : 'Light'} ${what} at ${clock(e.t)} into the drive, ${way} ${Math.round(e.mph)} mph`;
}

// B35: an answer's chart.
/** The chart's top: room above the worst reading, and the one-star band always shown. */
export function chartTop(values: readonly (number | null)[], edges: readonly number[]): number {
  const worst = Math.max(0, ...values.filter((x): x is number => x != null));
  return Math.max(edges[edges.length - 1] * 1.5, worst * 1.12);
}
/** Below the knee, the first band's edge, the scale is plain; above it, it closes up toward logarithmic. */
export function chartKnee(edges: readonly number[]): number {
  return edges[0];
}
/** A reading's height on the chart, 0 to 1. */
export function chartY(x: number, top: number, knee: number): number {
  return Math.log(1 + x / knee) / Math.log(1 + top / knee);
}
/** The bands behind the line, five stars at the bottom to one at the top. */
export function chartBands(edges: readonly number[], top: number, knee: number): { stars: number; lo: number; hi: number }[] {
  const cuts = [0, ...edges, top];
  return [5, 4, 3, 2, 1].map((stars, i) => ({ stars, lo: chartY(cuts[i], top, knee), hi: chartY(cuts[i + 1], top, knee) }));
}
/** The line against speed: the stops as one point at zero, the driving by 5 mph band at its middle. A band with no reading between two that have one is a gap. */
export function bySpeed(mphs: readonly number[], values: readonly (number | null)[]): { mph: number | null; x: number | null }[] {
  const stopped: number[] = [];
  const bins = new Map<number, number[]>();
  mphs.forEach((m, i) => {
    const v = values[i];
    if (v == null) return;
    if (m < 1) stopped.push(v);
    else {
      const k = Math.floor(m / 5);
      bins.set(k, [...(bins.get(k) ?? []), v]);
    }
  });
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  const points: { mph: number | null; x: number | null }[] = stopped.length ? [{ mph: 0, x: mean(stopped) }] : [];
  if (!bins.size) return points;
  const keys = [...bins.keys()];
  const lo = Math.min(...keys);
  const hi = Math.max(...keys);
  if (points.length && lo > 0) points.push({ mph: null, x: null });
  for (let k = lo; k <= hi; k++) points.push(bins.has(k) ? { mph: 5 * k + 2.5, x: mean(bins.get(k)!) } : { mph: 5 * k + 2.5, x: null });
  return points;
}
/** The one nearest a touched place. */
export function nearestAt(places: readonly number[], at: number): number {
  let best = 0;
  places.forEach((x, i) => {
    if (Math.abs(x - at) < Math.abs(places[best] - at)) best = i;
  });
  return best;
}
export function touchText(t: number, mph: number): string {
  return `${clock(t)} into the drive, ${Math.round(mph)} mph`;
}
/** Ticks along the time: every 1, 2, 5, 10, 15, 20 or 30 minutes, at most six; the last says "min". */
export function timeTicks(seconds: number): { at: number; text: string }[] {
  const minutes = seconds / 60;
  const step = [1, 2, 5, 10, 15, 20, 30].find((s) => minutes / s <= 5) ?? 30;
  const out: { at: number; text: string }[] = [];
  for (let m = 0; m <= minutes + 1e-9; m += step) out.push({ at: (60 * m) / seconds, text: String(m) });
  out[out.length - 1].text += ' min';
  return out;
}
/** The speed axis: to the next 10 mph over the fastest, ticks every 10 or 20; the last says "mph". */
export function speedAxis(maxMph: number): number {
  return Math.max(10, Math.ceil((maxMph + 0.5) / 10) * 10);
}
export function speedTicks(axisMax: number): { at: number; text: string }[] {
  const step = axisMax > 60 ? 20 : 10;
  const out: { at: number; text: string }[] = [];
  for (let m = 0; m <= axisMax; m += step) out.push({ at: m / axisMax, text: String(m) });
  out[out.length - 1].text += ' mph';
  return out;
}
/** A line as a path on a 1000-square, broken where there's no reading. */
export function linePath(points: readonly { x: number | null; y: number | null }[]): string {
  let d = '';
  let pen = false;
  for (const p of points) {
    if (p.y == null || p.x == null) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${(1000 * p.x).toFixed(1)} ${(1000 * (1 - p.y)).toFixed(1)}`;
    pen = true;
  }
  return d;
}

export type ChartView = 'time' | 'speed' | 'braking' | 'pulling';
export const VIEWS: Record<ChartView, { label: string; against: string }> = {
  time: { label: 'Time', against: 'time' },
  speed: { label: 'Speed', against: 'speed' },
  braking: { label: 'Braking', against: 'how hard the vehicle braked, with one dot for each braking' },
  pulling: { label: 'Pulling away', against: 'how hard the vehicle pulled away, with one dot for each time' },
};
export function chartLabel(view: ChartView, stars: Stars | null, lost: boolean): string {
  const rating = stars == null ? 'The vibration isn’t rated.' : `The rating is ${starsLabel(stars)}.`;
  return `Chart of the vibration against ${VIEWS[view].against}. The bands run from five stars at the bottom to one at the top. ${rating}${lost ? ` ${chartGapNote(lost)}` : ''}`;
}
/** The brakings or the pulls with a dot to draw. */
function drawn(a: Pick<AnswerReading, 'efforts'>): (Effort & { x: number })[] {
  return (a.efforts ?? []).filter((e): e is Effort & { x: number } => e.x != null);
}
/** B55: the brakes and the axle joints have how hard the vehicle braked or pulled in place of speed, and the U-joints have it beside speed. Brakes and axle joints that couldn't be rated show that alone. A view with nothing in it isn't offered. */
export function chartViews(a: Pick<AnswerReading, 'key' | 'stars' | 'chart' | 'efforts'>): ChartView[] {
  const rated: Partial<Record<AnswerKey, ChartView[]>> = { brakes: ['time', 'braking'], 'axle-joints': ['time', 'pulling'], 'u-joints': ['time', 'speed', 'pulling'] };
  const views: ChartView[] = a.stars != null ? (rated[a.key] ?? ['time', 'speed']) : a.key === 'brakes' ? ['braking'] : a.key === 'axle-joints' ? ['pulling'] : [];
  return views.filter((v) => (v === 'braking' || v === 'pulling' ? drawn(a).length > 0 : a.chart != null));
}
export function chartGapNote(lost: boolean): string | null {
  return lost ? 'The line breaks where the vibration couldn’t be measured.' : null;
}
/** Each tick's place along the axis, kept inside the chart. */
export function tickPlace(at: number): { left: string; shift: string } {
  return { left: `${(100 * at).toFixed(1)}%`, shift: at < 0.02 ? 'none' : at > 0.9 ? 'translateX(-100%)' : 'translateX(-50%)' };
}

/** A chart laid out for the screen, as the round's view lays it out (B35, B55). */
export interface ChartModel {
  views: ChartView[];
  view: ChartView;
  timeView: boolean;
  bands: { stars: number; bottom: string; height: string; mid: string; bg: string }[];
  /** Where the bands begin: a braking or a pull is rated only from here on; null where they all stand. */
  ratedFrom: string | null;
  path: string;
  dots: { x: string; y: string; kind: 'point' | 'effort' | 'light' }[];
  ticks: { text: string; left: string; shift: string }[];
  /** The line under the axis, on a chart by g. */
  axisNote: string | null;
  speedArea: string;
  speedLine: string;
  speedTop: string;
  touched: boolean;
  touchX: string;
  touchOnLine: boolean;
  touchY: string;
  /** Null where a touch says nothing: against speed. */
  readout: string | null;
  label: string;
  gapNote: string | null;
  /** The time a touch that far along stands for, s; null where a touch says nothing. */
  timeAt: ((share: number) => number) | null;
}

const pct = (f: number) => `${(100 * f).toFixed(2)}%`;

/** An answer's chart in the view asked for, or its first; null where it has none. */
export function chartModel(a: AnswerReading, wanted: ChartView, touch: number | null, seconds: number, textScale = 1): ChartModel | null {
  const views = chartViews(a);
  if (!views.length || !(seconds > 0)) return null;
  const view = views.includes(wanted) ? wanted : views[0];
  const byG = view === 'braking' || view === 'pulling';
  const top = chartTop(byG ? drawn(a).map((e) => e.x) : a.chart!.x, a.edges);
  const knee = chartKnee(a.edges);
  const y = (x: number) => chartY(x, top, knee);
  const bands = chartBands(a.edges, top, knee).map((b) => ({ stars: b.stars, bottom: pct(b.lo), height: pct(b.hi - b.lo), mid: pct((b.lo + b.hi) / 2), bg: bandColor(b.stars) }));
  const plain = { views, view, timeView: false, bands, ratedFrom: null, path: '', dots: [], axisNote: null, speedArea: '', speedLine: '', speedTop: '', touched: false, touchX: '0%', touchOnLine: false, touchY: '0%', readout: null, gapNote: null, timeAt: null };
  const placed = (ticks: { at: number; text: string }[]) => ticks.map((k) => ({ text: k.text, ...tickPlace(k.at) }));

  if (byG) {
    const efforts = drawn(a);
    const axis = gAxis(Math.max(...efforts.map((e) => e.g)));
    const on = touch == null ? null : efforts[nearestAt(efforts.map((e) => e.t), touch)];
    return {
      ...plain,
      ratedFrom: a.ratedFrom ? pct(a.ratedFrom / axis) : null,
      dots: efforts.map((e) => ({ x: pct(e.g / axis), y: pct(y(e.x)), kind: e.rated ? 'effort' : 'light' })),
      ticks: placed(gTicks(axis, textScale)),
      axisNote: G_NOTES[view],
      ...(on ? { touched: true, touchX: pct(on.g / axis), touchOnLine: true, touchY: pct(y(on.x)) } : {}),
      readout: on ? effortText(view, on) : 'Touch a dot to see its time and speed.',
      label: chartLabel(view, a.stars, false),
      // a touch takes the nearest braking or pull, and passes when it was
      timeAt: (share) => efforts[nearestAt(efforts.map((e) => e.g), share * axis)].t,
    };
  }

  const c: Chart = a.chart!;
  const axisMax = speedAxis(Math.max(0, ...c.mph));
  const common = { label: chartLabel(view, a.stars, c.lost), gapNote: chartGapNote(c.lost) };
  if (view === 'speed') {
    const points = bySpeed(c.mph, c.x).map((p) => ({ x: p.mph == null ? null : p.mph / axisMax, y: p.x == null ? null : y(p.x) }));
    return {
      ...plain,
      ...common,
      path: linePath(points),
      dots: points.filter((p) => p.x != null && p.y != null).map((p) => ({ x: pct(p.x!), y: pct(p.y!), kind: 'point' })),
      ticks: placed(speedTicks(axisMax)),
    };
  }
  const at = touch != null && c.t.length ? nearestAt(c.t, touch) : null;
  const sp = c.t.map((t, i) => `${((1000 * t) / seconds).toFixed(1)} ${(1000 * (1 - c.mph[i] / axisMax)).toFixed(1)}`);
  return {
    ...plain,
    ...common,
    timeView: true,
    path: linePath(c.t.map((t, i) => ({ x: t / seconds, y: c.x[i] == null ? null : y(c.x[i]!) }))),
    ticks: placed(timeTicks(seconds)),
    speedArea: sp.length ? `M0 1000L${sp.join('L')}L1000 1000Z` : '',
    speedLine: sp.length ? `M${sp.join('L')}` : '',
    speedTop: String(axisMax),
    ...(at == null ? {} : { touched: true, touchX: pct(c.t[at] / seconds), touchOnLine: c.x[at] != null, touchY: c.x[at] == null ? '0%' : pct(y(c.x[at]!)) }),
    readout: at == null ? 'Touch the line to see the time and speed.' : touchText(c.t[at], c.mph[at]),
    timeAt: (share) => share * seconds,
  };
}

/** A recording made before the spot was asked carries none, and is read as the floor (B32). */
export function spotText(spot: Spot | null): string {
  return SPOTS.find((s) => s.key === (spot ?? 'floor'))!.read;
}
export function spotFrom(spot: Spot | null): string | null {
  return spot ? null : 'The recording doesn’t say where the device was. It was read as on the floor.';
}

/** "How it was read". */
const SOURCE_WORDS = { tire: 'Tire', driveshaft: 'Driveshaft', engine: 'Engine' } as const;
const FOUND_NAMES: readonly (['hold' | 'pull' | 'brake', string])[] = [
  ['hold', 'Steady speeds'],
  ['pull', 'Speeding up'],
  ['brake', 'Braking'],
];
/** An order in the shop's words: 1st, 2nd, 3rd, 4th. */
export function ordinal(n: number): string {
  const t = n % 100;
  return n + (t >= 11 && t <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] || 'th');
}
/** A line in the shop's words, GM's "order": "Tire, 1st order", "Driveshaft, 2nd order". */
export function lineName(l: Line): string {
  return l.order ? `${SOURCE_WORDS[l.source]}, ${ordinal(l.order)} order` : SOURCE_WORDS[l.source];
}
export function tireText(t: TireTurns): string {
  return `${Math.round(t.turnsPerMile)} turns per mile`;
}
export function tireFrom(t: TireTurns): string {
  if (t.from === 'measured') {
    const measured = 'Measured from the tire’s vibration and GPS speed.';
    return t.sidewallOver == null ? measured : `${measured} The sidewall size gives ${Math.abs(t.sidewallOver).toFixed(1)}% ${t.sidewallOver >= 0 ? 'more' : 'fewer'}.`;
  }
  // B23: no tire size entered, and the drive didn’t measure it: a mid-size tire.
  return t.from === 'sidewall'
    ? 'Calculated from the sidewall size, because the drive couldn’t measure it.'
    : 'Assumed from a mid-size tire, because the drive couldn’t measure it and the vehicle has no tire size.';
}
/** B54: "How it was read" has the tire, or each axle's with its size, or all of them together where the drive couldn't tell them apart. */
export function tiresRead(r: DriveReading): { name: string; turns: string; from: string }[] {
  const two = r.tires;
  const row = (name: string, t: TireTurns) => ({ name, turns: tireText(t), from: tireFrom(t) });
  if (!two) return [row('Tire', r.tire)];
  const { front, rear } = two.sizes;
  if (two.together === null) return [row(`Front tires, ${front}`, two.front), row(`Rear tires, ${rear}`, two.rear)];
  const why = {
    driving: `The drive had too little steady driving to separate the front, ${front}, from the rear, ${rear}.`,
    sizes: `The front, ${front}, and the rear, ${rear}, are too close in height to separate.`,
    smooth: `The drive couldn’t separate the front, ${front}, from the rear, ${rear}.`,
  }[two.together];
  return [{ name: FOR_ALL.row, turns: tireText(r.tire), from: r.tire.from === 'measured' ? `Measured over all four tires. ${why}` : tireFrom(r.tire) }];
}
export function axleFrom(a: NonNullable<DriveReading['axle']>): string {
  return a.from === 'entered' ? 'Entered for this vehicle.' : 'Calculated from the driveshaft’s vibration.';
}
function stageItem(kind: 'hold' | 'pull' | 'brake', s: number[]): string {
  const span = `${clock(s[0])}–${clock(s[1])}`;
  if (kind === 'hold') return `${span}, ${s[2].toFixed(1)} mph`;
  if (kind === 'pull') return `${span}, to ${s[2]} mph`;
  return `${span}, ${s[2]} to ${s[3]} mph`;
}
export function stagesFound(r: { stages: Stages }): { name: string; items: string[] }[] {
  return FOUND_NAMES.filter(([k]) => r.stages[k].length).map(([k, n]) => ({ name: n, items: (r.stages[k] as number[][]).map((s) => stageItem(k, s)) }));
}
/** B56: while the engine is hidden, a pair with one of its lines isn't listed. */
export function tooCloseText(pairs: readonly [Line, Line][]): string {
  const listed = pairs.filter((p) => ENGINE_SHOWN || p.every((l) => l.source !== 'engine'));
  return listed.length ? listed.map((p) => `${lineName(p[0])} and ${lineName(p[1])}`).join('. ') : 'None.';
}
