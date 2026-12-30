// What `npm run phone -- memory` reads and what it holds it to: the app's memory as Google Play counts it, from what
// Android prints. Only the app's own processes are read; the rest of what Android prints is passed over.
//
// The thresholds are Google's, on its page of Product Requirements, for an app and not a game. They count from
// February 15, 2027, against the 90th percentile over all phones in a day, so one phone under them is a sign and no proof.
export const SOURCE = 'https://support.google.com/googleplay/android-developer/answer/18852573';

const GB = 1024;
/** Anonymous RSS and swap together, in MB, by the memory the phone says it has: each class up to `under` MB. */
const CLASSES = [
  { under: 3200, name: 'under 4 GB', limits: null },
  { under: 4800, name: '4 GB', limits: { foreground: 2 * GB, service: 1 * GB, background: 1 * GB } },
  { under: 6800, name: '6 GB', limits: { foreground: 2.25 * GB, service: 1.25 * GB, background: 1.25 * GB } },
  { under: 9216, name: '8 GB', limits: { foreground: 2.25 * GB, service: 1.5 * GB, background: 1.5 * GB } },
  { under: 14336, name: '12 GB', limits: { foreground: 3.25 * GB, service: 1.75 * GB, background: 1.75 * GB } },
  { under: 18432, name: '16 GB', limits: { foreground: 4.25 * GB, service: 2 * GB, background: 2 * GB } },
  { under: Infinity, name: 'over 16 GB', limits: null },
];
/** Bitmaps, in MB, on every phone. In front there is no threshold. */
const BITMAPS = { service: 200, background: 200, cached: 400 };
const STATES = { foreground: 'in front', service: 'a service the person notices', background: 'in the background', cached: 'cached' };

export const classOf = (totalMb) => CLASSES.find((c) => totalMb < c.under);

/** The state Play files a process under, by Android's oom_score_adj (developer.android.com/google/play/vitals/memory-usage). */
export function stateOf(adj) {
  if (adj < 200) return 'foreground';
  if (adj < 250) return 'service';
  if (adj < 700 || (adj >= 800 && adj < 900)) return 'background';
  return 'cached';
}

/**
 * The app's processes in `dumpsys activity oom`: its own, and the web view's, which belongs to the web view's package
 * and is the app's by whom it works for, on the line under it. Another app's that works for this one, such as Google
 * Play services, is not the app's memory.
 */
export function processesIn(oom, app) {
  const own = (name) => name === app || name.startsWith(`${app}:`);
  const found = new Map();
  let last = null;
  for (const line of oom.split('\n')) {
    const process = /\s(\d+):(\S+)\/u?\d\S* \(.*\)\s*$/.exec(line);
    const client = /<=Proc\{\d+:([^/\s]+)\//.exec(line);
    if (process) {
      last = { pid: Number(process[1]), name: process[2] };
      if (own(last.name)) found.set(last.pid, last.name === app ? 'app' : last.name.slice(app.length + 1));
    } else if (client && last && own(client[1]) && !own(last.name) && /webview|chrom/i.test(last.name)) found.set(last.pid, 'web view');
  }
  return [...found].map(([pid, part]) => ({ pid, part }));
}

/** The one command a sample takes, for the phone's shell: a process that has just ended prints nothing, and is no failure of the command's. */
export const commandFor = (pids) => `grep MemTotal /proc/meminfo; for p in ${pids.join(' ')}; do echo "pid $p"; echo "adj $(cat /proc/$p/oom_score_adj 2>/dev/null)"; grep -E "RssAnon|VmSwap" /proc/$p/status 2>/dev/null; done; true`;

/** Its answer: the phone's memory, and each process's with its oom_score_adj, in MB. */
export function figuresIn(text) {
  const kb = (part, name) => { const m = new RegExp(`${name}:\\s+(\\d+) kB`).exec(part); return m ? Number(m[1]) / 1024 : null; };
  const [head, ...parts] = text.split(/^pid /m);
  const total = kb(head, 'MemTotal');
  if (total == null) throw new Error(`The phone didn't say how much memory it has: ${head.trim()}`);
  return {
    total,
    processes: parts.map((p) => ({ pid: parseInt(p, 10), adj: Number(/^adj (-?\d+)/m.exec(p)?.[1] ?? NaN), rss: kb(p, 'RssAnon'), swap: kb(p, 'VmSwap') })).filter((p) => p.rss != null && p.swap != null && !Number.isNaN(p.adj)),
  };
}

/** The bitmaps in `dumpsys meminfo <pid>`, in MB: 0 where its list of native allocations has none, null where Android prints no such list. */
export function bitmapsIn(meminfo) {
  const list = meminfo.split(/^\s*Native Allocations\s*$/m)[1];
  if (list == null) return null;
  return [...list.matchAll(/^\s*Bitmap \((?:non)?malloced\):\s+\d+\s+(\d+)\s*$/gm)].reduce((sum, m) => sum + Number(m[1]), 0) / 1024;
}

/** One sample: every process of the app together, under the state of the app's own. */
export function sampleOf(processes, figures, bitmaps) {
  const parts = processes.map((p) => ({ part: p.part, ...figures.processes.find((f) => f.pid === p.pid) })).filter((p) => p.rss != null);
  const app = parts.find((p) => p.part === 'app');
  if (!app) return null;
  return { state: stateOf(app.adj), memory: parts.reduce((sum, p) => sum + p.rss + p.swap, 0), swap: parts.reduce((sum, p) => sum + p.swap, 0), parts: parts.map((p) => ({ part: p.part, memory: p.rss + p.swap })), bitmaps };
}

/** The highest of each state so far, with a sample added. */
export function highestWith(highest, sample) {
  const was = highest[sample.state] ?? { memory: 0, bitmaps: null };
  const bitmaps = sample.bitmaps == null ? was.bitmaps : Math.max(was.bitmaps ?? 0, sample.bitmaps);
  return { ...highest, [sample.state]: { memory: Math.max(was.memory, sample.memory), bitmaps } };
}

const size = (mb) => (mb >= GB ? `${+(mb / GB).toFixed(2)} GB` : `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`);

export const lineOf = (s) => `${STATES[s.state]}: ${size(s.memory)} (${s.parts.map((p) => `${p.part} ${size(p.memory)}`).join(', ')}; ${size(s.swap)} of it in swap), bitmaps ${s.bitmaps == null ? 'not told' : size(s.bitmaps)}`;

/** The highest figures against the thresholds, as lines, and whether one is over. */
export function verdict(highest, totalMb) {
  const { name, limits } = classOf(totalMb);
  const lines = [`Highest, on a phone of ${size(totalMb)}, which Play counts as ${name}:`];
  let over = false;
  const against = (value, limit) => {
    if (value == null) return 'not told by this Android';
    if (limit == null) return `${size(value)}, no threshold`;
    if (value >= limit) over = true;
    return `${size(value)} of ${size(limit)}${value >= limit ? ', OVER' : ''}`;
  };
  for (const state of Object.keys(STATES)) {
    if (highest[state]) lines.push(`  ${STATES[state]}: memory ${against(highest[state].memory, limits?.[state])}; bitmaps ${against(highest[state].bitmaps, BITMAPS[state])}`);
  }
  lines.push(`${over ? 'Over a threshold.' : 'Under every threshold there is.'} They are Google's: ${SOURCE}`);
  return { lines, over };
}
