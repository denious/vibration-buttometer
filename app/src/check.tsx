/**
 * The newest design round's options, each drawn by the app's own screen, to check beside the round's
 * pages. Development only: `npm run dev`, then /check.html. It reads the options and their sample
 * data from the design folder itself, so nothing of the round is copied into the app.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './index.css';
import { OPENING } from './flow.ts';
import { BrokenScreen, Phone, type View } from './Phone.tsx';
import type { AnswerKey, DriveReading, Stars } from '@buttometer/format';

import type { Shown } from './results.ts';
import { offeredPick } from './screen.ts';
import type { Unreadable, Way } from './way.ts';

const files = import.meta.glob('../../design/package-v*/*.dc.html', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
/** A round's number as parts, so v1.1 follows v1 and v1.10 follows v1.9. */
const parts = (v: string) => v.split('.').map(Number);
const newer = (a: string, b: string) => {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};
const round = Object.keys(files)
  .map((p) => /package-v([\d.]+)\//.exec(p)?.[1] ?? '0')
  .reduce((a, b) => (newer(b, a) ? b : a), '0');
const page = (name: string) => files[`../../design/package-v${round}/${name}.dc.html`] ?? '';
const pageNames = Object.keys(files)
  .filter((p) => p.startsWith(`../../design/package-v${round}/`))
  .map((p) => /\/([^/]+)\.dc\.html$/.exec(p)![1])
  .filter((name) => name !== 'Phone' && name !== 'Prototype')
  // The entries' pages in their order (B1, B2 … B13), then any others by name.
  .sort((a, b) => (Number(/^B(\d+)/.exec(a)?.[1] ?? 1e9) - Number(/^B(\d+)/.exec(b)?.[1] ?? 1e9)) || a.localeCompare(b));

class DCLogic {
  props = {};
}

/** A page's script, run as the design's runtime runs it, giving back what it names. */
function run<T>(html: string, names: string[]): T {
  const script = /<script type="text\/x-dc" data-dc-script[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';
  return new Function('DCLogic', `${script}\nreturn { ${names.join(', ')} };`)(DCLogic) as T;
}

interface DesignAnswer {
  key: string;
  stars: Stars | null;
  why?: 'brake' | 'stop' | 'other';
}
type DesignReading = Pick<DriveReading, 'stages' | 'axle' | 'tooClose'> & {
  plan: string;
  vehicle: { layout: DriveReading['layout']; cylinders: number };
  answers: DesignAnswer[];
  tire: Omit<DriveReading['tire'], 'sidewallOver'> & { sidewallOver?: number };
};
/** A row of the round: its start as text, none on the example, and its drive's state under `drive`. */
type DesignRow = Omit<View['list'][number], 'startedAt' | 'way'> & { startedAt: string | null; drive?: Way };

interface DesignView {
  screen: Exclude<View['flow']['screen'], 'first'> | 'welcome' | 'broken' | 'too-old-device';
  /** The device's own prompt, browser and mail app are drawn by the round as stand-ins; the app leaves them to the device. */
  sheet: View['flow']['sheet'] | 'prompt' | 'browser' | 'mail';
  vehicles: View['garage']['vehicles'];
  chosen: string | null;
  pickId?: string | null;
  status: View['status'];
  vehicleName?: string | null;
  list: DesignRow[];
  folder: string;
  form?: { mode: 'add' | 'edit'; id?: string; from?: 'vehicles' | 'pick' | 'start'; answers: NonNullable<View['flow']['form']>['answers']; error: NonNullable<View['flow']['form']>['error']; saveFailed?: boolean };
  stopFailed?: boolean;
  removeFailed?: boolean;
  browserFailed?: boolean;
  listFailed?: boolean;
  noMail?: boolean;
  deleting?: string | null;
  startError?: string | null;
  listNote?: string | null;
  fit: 'screen' | 'full';
  removingId?: string | null;
  textScale: number;
  limitSeconds: number;
  guide?: NonNullable<View['flow']['guide']>;
  /** The recording on the reading and results screens, by its file or whole. */
  showing?: string | DesignRow;
  reading?: DesignReading | { unreadable: Unreadable };
  /** The state of the drive on screen, where the option gives it and not its row. */
  drive?: Way;
  example?: boolean;
  answer?: string;
  chartView?: 'time' | 'speed';
  touch?: number;
  pickSpot?: 'rail' | 'floor' | null;
  keep?: boolean;
  edges?: number[];
}

const { expand, sampleSeries, SAMPLE_EDGES, startingSpot, startErrorText } = run<{
  expand: (spec: object) => DesignView;
  sampleSeries: (plan: string, seconds: number, a: DesignAnswer) => { times: number[]; mph: number[]; values: (number | null)[]; lost: boolean[] };
  SAMPLE_EDGES: number[];
  startingSpot: (v: View['garage']['vehicles'][number] | undefined) => 'rail' | 'floor' | null;
  startErrorText: (error: string | null | undefined) => string | null;
}>(page('Phone'), ['expand', 'sampleSeries', 'SAMPLE_EDGES', 'startingSpot', 'startErrorText']);

/** The round's answers by the results' keys; the round's "fans" isn't given yet, so it isn't listed. */
const KEYS: Record<string, AnswerKey> = {
  wheel: 'wheel-balance', round: 'tire-round', brakes: 'brakes', shaft: 'shaft-balance', ujoints: 'u-joints', frontAxle: 'axle-joints', idle: 'idle', misfire: 'misfire',
};

/** The round's sample reading as the app keeps one, each answer's chart from the round's own sample line. */
function resultsOf(d: DesignView): Shown | null {
  const r = d.reading;
  if (!r) return null;
  if ('unreadable' in r) return r;
  const row = typeof d.showing === 'object' ? d.showing : d.list.find((x) => x.file === d.showing);
  const seconds = row?.seconds ? row.seconds : 900;
  return {
    layout: r.vehicle.layout,
    answers: r.answers
      .filter((a) => KEYS[a.key])
      .map((a) => {
        const s = a.stars != null ? sampleSeries(r.plan, seconds, a) : null;
        return { key: KEYS[a.key], stars: a.stars, why: a.why ?? null, edges: d.edges ?? SAMPLE_EDGES, chart: s ? { t: s.times, mph: s.mph, x: s.values, lost: s.lost.some(Boolean) } : null };
      }),
    spot: (row as { spot?: 'rail' | 'floor' } | undefined)?.spot ?? null,
    seconds,
    stages: r.stages,
    tire: { ...r.tire, sidewallOver: r.tire.sidewallOver ?? null },
    axle: r.axle,
    tooClose: r.tooClose,
  };
}

/** The app's view of a design option. A start time is milliseconds in the app, read here in this computer's time. */
function viewOf(d: DesignView): View {
  const rows = typeof d.showing === 'object' && !d.list.some((r) => r.file === (d.showing as DesignRow).file) ? [...d.list, d.showing] : d.list;
  const shown = typeof d.showing === 'object' ? d.showing.file : (d.showing ?? null);
  const list = rows.map(({ drive, ...r }) => ({ ...r, startedAt: r.startedAt ? new Date(r.startedAt).getTime() : 0, way: r.file === shown ? (d.drive ?? drive) : drive }));
  return {
    flow: {
      ...OPENING,
      screen: d.screen === 'welcome' ? 'first' : (d.screen as View['flow']['screen']),
      sheet: d.sheet === 'prompt' || d.sheet === 'browser' || d.sheet === 'mail' ? null : d.sheet,
      failed: d.stopFailed ? 'stop' : d.form?.saveFailed ? 'save' : d.removeFailed ? 'remove' : d.browserFailed ? 'browser' : null,
      guide: d.guide ?? (d.screen === 'guide' ? { page: 1, from: 'link' } : null),
      results: shown,
      example: !!d.example,
      form: d.form ? { mode: d.form.mode, id: d.form.id, from: d.form.from ?? 'vehicles', answers: d.form.answers, error: d.form.error } : null,
      pickId: d.pickId === undefined ? offeredPick(d.vehicles) : d.pickId,
      deleting: d.deleting ?? null,
      startError: startErrorText(d.startError),
      listNote: d.listNote ?? null,
      removingId: d.removingId ?? d.form?.id ?? null,
      pickSpot: d.pickSpot !== undefined ? d.pickSpot : startingSpot(d.vehicles.find((x) => x.id === (d.pickId === undefined ? offeredPick(d.vehicles) : d.pickId))),
      answer: d.answer ? (KEYS[d.answer] ?? d.answer) : null,
      chartView: d.chartView ?? 'time',
      touchAt: d.touch ?? null,
    },
    garage: { vehicles: d.vehicles, chosen: d.chosen },
    status: d.status,
    // The round draws a recording under way on the 2004 Chevy Silverado unless the option names its vehicle.
    vehicleName: d.vehicleName || '2004 Chevy Silverado',
    list,
    listFailed: d.listFailed,
    noMail: d.noMail,
    folder: d.folder,
    textScale: d.textScale,
    results: resultsOf(d),
    keep: d.keep !== false,
  };
}

/** An option as the app draws it: a page of its own for the two failures that are one, the app's screen for the rest. */
function Drawn({ d }: { d: DesignView }) {
  const nothing = () => undefined;
  if (d.screen === 'broken') return <BrokenScreen recording={!!d.status?.recording} noMail={d.noMail} textScale={d.textScale} onReload={nothing} onReport={nothing} />;
  if (d.screen === 'too-old-device') return <iframe className="phone" title="too-old.html" src="/too-old.html" style={{ border: 0, width: 485, height: 988 }} />;
  return <Phone view={viewOf(d)} act={nothing} />;
}

interface Option {
  id: string;
  line: string;
  view: object;
}

const pages = pageNames.map((name) => {
  const { Component } = run<{ Component: new () => { renderVals(): { options: Option[] } } }>(page(name), ['Component']);
  return { name, options: new Component().renderVals().options };
});

function Check() {
  return (
    <div style={{ padding: 32, background: '#e4e8eb', fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh' }}>
      <h1 style={{ margin: '0 0 24px' }}>Design round v{round}, drawn by the app</h1>
      {pages.map((p) => (
        <section key={p.name} style={{ marginBottom: 48 }}>
          <h2>{p.name}</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 40, alignItems: 'flex-start' }}>
            {p.options.map((o) => {
              const d = expand(o.view);
              return (
                <figure key={o.id} data-option={o.id} style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <figcaption>
                    <b>{o.id}</b> {o.line}
                  </figcaption>
                  {/* transform: the popups' fixed scrim covers the frame, scrollbar and all, as the round's does */}
                  <style>{`.frame .phone { min-height: 988px }`}</style>
                  <div className="frame" style={{ width: 485, height: d.fit === 'full' ? 'auto' : 988, overflow: 'hidden', position: 'relative', transform: 'translateZ(0)', background: '#f2f4f5' }}>
                    <div style={{ height: '100%', overflowY: d.fit === 'full' ? 'visible' : 'auto' }}>
                      <Drawn d={d} />
                    </div>
                  </div>
                </figure>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Check />
  </StrictMode>,
);
