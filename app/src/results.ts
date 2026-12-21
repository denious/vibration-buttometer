/**
 * A drive's results as the design draws them (design blockers B34 and B35): the round's
 * named functions that turn the server's answers into what the screens show: the stars, worst first, each
 * answer's causes, and its chart through the drive. Nothing here measures; it only names, words and lays out.
 */
import type { AnswerKey, AnswerReading, Chart, DriveReading, Layout, Line, Stages, Stars } from '@buttometer/format';

import { clock } from './screen.ts';
import type { Unreadable } from './way.ts';

/** What the results' screen draws: the server's answers, or why there are none (B40). */
export type Shown = DriveReading | { unreadable: Unreadable };

/** The results' last line, in the shop's words. */
export const GUIDE_LINE = 'A guide, not a certified measurement. Check the part before replacing it.';

// B34: the answers in the round's words.
const ANSWER_WORDS: Record<AnswerKey, { name: string; causes: string }> = {
  'wheel-balance': { name: 'Wheel and tire balance', causes: 'A tire or wheel out of balance, or a bent wheel.' },
  'tire-round': { name: 'Tire out of round', causes: 'A tire out of round, or flat spots.' },
  brakes: { name: 'Brakes', causes: 'A rotor or a drum: the tires shake more only while braking.' },
  'shaft-balance': { name: 'Driveshaft balance', causes: 'The driveshaft out of balance, or bent.' },
  'u-joints': { name: 'U-joints', causes: 'Worn U-joints, or their angles.' },
  'axle-joints': { name: 'Front axle joints', causes: 'An inner joint: the shake rises only when pulling away.' },
  idle: { name: 'Engine at idle', causes: 'The engine mounts, or the idle itself.' },
  misfire: { name: 'Misfire', causes: 'The cylinders not pulling alike.' },
};
/** The order between answers with the same stars. */
const ORDER: AnswerKey[] = ['wheel-balance', 'tire-round', 'brakes', 'shaft-balance', 'u-joints', 'axle-joints', 'idle', 'misfire'];

/** The answers this app has words for; any other, from a newer server, is left out. */
export const ANSWER_KEYS: readonly AnswerKey[] = ORDER;

/** On all-wheel drive the driveshaft is the propshaft. */
export function answerName(key: AnswerKey, layout: Layout): string {
  return key === 'shaft-balance' && layout === 'awd' ? 'Propshaft balance' : ANSWER_WORDS[key].name;
}
export function answerCauses(key: AnswerKey, layout: Layout): string {
  return key === 'shaft-balance' && layout === 'awd' ? 'The propshaft out of balance, or bent.' : ANSWER_WORDS[key].causes;
}
/** Worst first: fewest stars first, the order above between equals, the not-checked ones last. */
export function orderAnswers<T extends { key: AnswerKey; stars: Stars | null }>(answers: readonly T[]): T[] {
  const at = (a: T) => ORDER.indexOf(a.key);
  return [...answers].sort((a, b) => Number(a.stars == null) - Number(b.stars == null) || (a.stars ?? 0) - (b.stars ?? 0) || at(a) - at(b));
}
/** The top says so plainly only when every answer listed is at five stars. */
export function allAtFive(answers: readonly { stars: Stars | null }[]): boolean {
  return answers.length > 0 && answers.every((a) => a.stars === 5);
}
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
/** Why an answer wasn't checked. */
export function notCheckedText(why: AnswerReading['why']): string {
  return why === 'brake' ? 'This drive had no braking to read it from.' : why === 'stop' ? 'This drive had no stop to read it from.' : 'This drive held nothing to read it from.';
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
/** The reading nearest a touched time. */
export function nearestAt(times: readonly number[], t: number): number {
  let best = 0;
  times.forEach((x, i) => {
    if (Math.abs(x - t) < Math.abs(times[best] - t)) best = i;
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
/** The engine at idle: the stops where it was read, as stretches of the time. */
export function readStretches(times: readonly number[], values: readonly (number | null)[], seconds: number): { at: number; width: number }[] {
  const out: { from: number; to: number }[] = [];
  let from: number | null = null;
  values.forEach((x, i) => {
    if (x != null && from == null) from = times[i];
    if ((x == null || i === values.length - 1) && from != null) {
      out.push({ from, to: x == null ? times[i - 1] : times[i] });
      from = null;
    }
  });
  return out.map((s) => ({ at: s.from / seconds, width: Math.max(0.004, (s.to - s.from) / seconds) }));
}
export function chartLabel(view: 'time' | 'speed', stars: Stars | null, lost: boolean): string {
  return `Its strength through the drive against ${view}, over bands from five stars at the bottom to one at the top; at its worst, ${starsLabel(stars)}${lost ? '; it breaks where the device couldn’t follow it' : ''}.`;
}
/** The engine answers stand only at the stops, so they have the time view alone: against speed they would be one point at zero. */
export function chartViews(key: AnswerKey): ('time' | 'speed')[] {
  return key === 'idle' || key === 'misfire' ? ['time'] : ['time', 'speed'];
}
export function chartGapNote(lost: boolean): string | null {
  return lost ? 'Where the line breaks, the device couldn’t follow it.' : null;
}
/** Each tick's place along the axis, kept inside the chart. */
export function tickPlace(at: number): { left: string; shift: string } {
  return { left: `${(100 * at).toFixed(1)}%`, shift: at < 0.02 ? 'none' : at > 0.9 ? 'translateX(-100%)' : 'translateX(-50%)' };
}

/** A chart laid out for the screen, as the round's view lays it out (B35). */
export interface ChartModel {
  views: ('time' | 'speed')[];
  timeView: boolean;
  bands: { stars: number; bottom: string; height: string; mid: string; bg: string }[];
  stops: { left: string; width: string }[];
  path: string;
  dots: { x: string; y: string }[];
  ticks: { text: string; left: string; shift: string }[];
  speedArea: string;
  speedLine: string;
  speedTop: string;
  touched: boolean;
  touchX: string;
  touchOnLine: boolean;
  touchY: string;
  readout: string;
  label: string;
  gapNote: string | null;
  /** The drive's length, s, for a touch's time. */
  seconds: number;
}

export function chartModel(a: AnswerReading & { chart: Chart }, view: 'time' | 'speed', touch: number | null, seconds: number): ChartModel {
  const c = a.chart;
  const top = chartTop(c.x, a.edges);
  const knee = chartKnee(a.edges);
  const y = (x: number) => chartY(x, top, knee);
  const pct = (f: number) => `${(100 * f).toFixed(2)}%`;
  const views = chartViews(a.key);
  const timeView = view !== 'speed' || !views.includes('speed');
  const axisMax = speedAxis(Math.max(0, ...c.mph));
  const points = timeView
    ? c.t.map((t, i) => ({ x: t / seconds, y: c.x[i] == null ? null : y(c.x[i]!) }))
    : bySpeed(c.mph, c.x).map((p) => ({ x: p.mph == null ? null : p.mph / axisMax, y: p.x == null ? null : y(p.x) }));
  const ticks = timeView ? timeTicks(seconds) : speedTicks(axisMax);
  const at = timeView && touch != null && c.t.length ? nearestAt(c.t, touch) : null;
  const sp = c.t.map((t, i) => `${((1000 * t) / seconds).toFixed(1)} ${(1000 * (1 - c.mph[i] / axisMax)).toFixed(1)}`);
  return {
    views,
    timeView,
    bands: chartBands(a.edges, top, knee).map((b) => ({ stars: b.stars, bottom: pct(b.lo), height: pct(b.hi - b.lo), mid: pct((b.lo + b.hi) / 2), bg: bandColor(b.stars) })),
    stops: timeView && views.length === 1 ? readStretches(c.t, c.x, seconds).map((s) => ({ left: pct(s.at), width: pct(s.width) })) : [],
    path: linePath(points),
    dots: timeView ? [] : points.filter((p) => p.x != null && p.y != null).map((p) => ({ x: pct(p.x!), y: pct(p.y!) })),
    ticks: ticks.map((k) => ({ text: k.text, ...tickPlace(k.at) })),
    speedArea: sp.length ? `M0 1000L${sp.join('L')}L1000 1000Z` : '',
    speedLine: sp.length ? `M${sp.join('L')}` : '',
    speedTop: String(axisMax),
    touched: at != null,
    touchX: at != null ? pct(c.t[at] / seconds) : '0%',
    touchOnLine: at != null && c.x[at] != null,
    touchY: at != null && c.x[at] != null ? pct(y(c.x[at]!)) : '0%',
    readout: at != null ? touchText(c.t[at], c.mph[at]) : 'Touch the line for the time and the speed.',
    label: chartLabel(timeView ? 'time' : 'speed', a.stars, c.lost),
    gapNote: chartGapNote(c.lost),
    seconds,
  };
}

/** B32: the two spots, as Start asks and as "How it was read" says. */
export const SPOTS: { key: 'rail' | 'floor'; label: string; read: string }[] = [
  { key: 'rail', label: 'Seat rail', read: 'On a seat rail' },
  { key: 'floor', label: 'Floor', read: 'On the floor' },
];
/** A recording made before the spot was asked carries none, and is read as the floor. */
export function spotText(spot: 'rail' | 'floor' | null): string {
  return SPOTS.find((s) => s.key === (spot ?? 'floor'))!.read;
}
export function spotFrom(spot: 'rail' | 'floor' | null): string | null {
  return spot ? null : 'Not in the recording, so read as on the floor.';
}

/** "How it was read". */
const SOURCE_WORDS = { tire: 'Tire', driveshaft: 'Driveshaft', engine: 'Engine' } as const;
const FOUND_NAMES: [keyof Stages, string][] = [
  ['idle', 'Idle'],
  ['hold', 'Holds'],
  ['pull', 'Pulls'],
  ['coast', 'Coasts'],
  ['brake', 'Stops'],
  ['runUp', 'Slow rev'],
];
/** An order in the shop's words: 1st, 2nd, 3rd, 4th, ½. */
export function ordinal(n: number): string {
  if (n === 0.5) return '½';
  const t = n % 100;
  return n + (t >= 11 && t <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] || 'th');
}
/** A line in the shop's words, GM's "order": "Tire, 1st order", "Driveshaft, 2nd order"; the firing line is "Engine firing". */
export function lineName(l: Line): string {
  if (l.source === 'engine' && l.firing) return 'Engine firing';
  return l.order ? `${SOURCE_WORDS[l.source]}, ${ordinal(l.order)} order` : SOURCE_WORDS[l.source];
}
export function rpmText(rpm: number): string {
  return `${rpm.toLocaleString('en-US')} rpm`;
}
export function tireText(t: DriveReading['tire']): string {
  return `${Math.round(t.turnsPerMile)} turns a mile`;
}
export function tireFrom(t: DriveReading['tire']): string {
  if (t.from === 'measured') {
    return t.sidewallOver == null
      ? 'Measured from its lines against GPS speed.'
      : `Measured from its lines against GPS speed; the sidewall’s size gives ${Math.abs(t.sidewallOver).toFixed(1)}% ${t.sidewallOver >= 0 ? 'more' : 'fewer'}.`;
  }
  // B23: no tire size entered, and the drive didn’t measure it: a mid-size tire.
  return t.from === 'sidewall' ? 'From the sidewall’s size; the drive didn’t measure it.' : 'A mid-size tire’s; the drive didn’t measure it, and the vehicle has no tire size.';
}
export function axleFrom(a: NonNullable<DriveReading['axle']>): string {
  return a.from === 'entered' ? 'As entered for the vehicle.' : 'Read from the driveshaft’s line.';
}
export function stageItem(kind: keyof Stages, s: number[]): string {
  const span = `${clock(s[0])}–${clock(s[1])}`;
  if (kind === 'hold') return `${span}, ${s[2].toFixed(1)} mph`;
  if (kind === 'pull') return `${span}, to ${s[2]} mph`;
  if (kind === 'brake' || kind === 'coast') return `${span}, ${s[2]} to ${s[3]} mph`;
  if (kind === 'runUp') return `${span}, to ${rpmText(s[2])}`;
  return span;
}
export function stagesFound(r: { stages: Stages }): { name: string; items: string[] }[] {
  return FOUND_NAMES.filter(([k]) => r.stages[k].length).map(([k, n]) => ({ name: n, items: (r.stages[k] as number[][]).map((s) => stageItem(k, s)) }));
}
export function tooCloseText(pairs: [Line, Line][]): string {
  return pairs.length ? pairs.map((p) => `${lineName(p[0])} and ${lineName(p[1])}`).join('; ') : 'None.';
}
