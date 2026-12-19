/**
 * The recording format's reader (docs/recording-format.md).
 * Text in, arrays out: no file, sensor or screen calls.
 */

export const FIRST_LINE = '# vibration-buttometer recording';
/** The newest version this reader knows. */
export const FORMAT_VERSION = 1;
export const COLUMNS = ['t', 'ax', 'ay', 'az', 'speed', 'speed_acc'] as const;

/** One drive as recorded: the samples and GPS fixes in time order, and the notes as written. */
export interface Recording {
  format: number;
  /** Every `# key=value` note, its value parsed from JSON; `end` among them when the recording was stopped. */
  notes: Record<string, unknown>;
  /** Samples: seconds from Start, and acceleration along the phone's axes in m/s², gravity included. */
  t: Float64Array;
  ax: Float64Array;
  ay: Float64Array;
  az: Float64Array;
  /** GPS fixes: seconds from Start, speed in m/s, and its accuracy in m/s (NaN where the phone gave none). */
  gps: { t: Float64Array; speed: Float64Array; speedAcc: Float64Array };
}

export class RecordingError extends Error {}

/**
 * A recording's text, as the recorder writes it: the opening notes, the column row, then samples and
 * GPS fixes interleaved in time order, and the notes that close it. For drives made on a PC, such as
 * the synthetic ones; the phone's own recorder is the Kotlin writer.
 */
export function writeRecording(rec: Recording, closing: string[] = ['end']): string {
  const out: string[] = [FIRST_LINE, `# format=${rec.format}`];
  for (const [key, value] of Object.entries(rec.notes)) {
    if (key !== 'format' && !closing.includes(key)) out.push(`# ${key}=${JSON.stringify(value)}`);
  }
  out.push(COLUMNS.join(','));
  const { t, ax, ay, az, gps } = rec;
  let g = 0;
  for (let i = 0; i < t.length; i++) {
    while (g < gps.t.length && gps.t[g] <= t[i]) {
      const acc = gps.speedAcc[g];
      out.push(`${gps.t[g].toFixed(9)},,,,${gps.speed[g].toFixed(2)},${Number.isNaN(acc) ? '' : acc.toFixed(2)}`);
      g++;
    }
    out.push(`${t[i].toFixed(9)},${ax[i].toFixed(5)},${ay[i].toFixed(5)},${az[i].toFixed(5)},,`);
  }
  for (; g < gps.t.length; g++) {
    const acc = gps.speedAcc[g];
    out.push(`${gps.t[g].toFixed(9)},,,,${gps.speed[g].toFixed(2)},${Number.isNaN(acc) ? '' : acc.toFixed(2)}`);
  }
  for (const key of closing) if (key in rec.notes) out.push(`# ${key}=${JSON.stringify(rec.notes[key])}`);
  return out.join('\n') + '\n';
}

/** Reads a recording's text. Throws a RecordingError on anything that isn't a recording this reader knows. */
export function parseRecording(text: string): Recording {
  const lines = text.split(/\r?\n/);
  // Every line is written whole, newline last; a file that doesn't end in one was cut off mid-line
  // (a crash, a kill, a dead battery), so its last line is dropped as torn.
  if (lines.length > 1 && !text.endsWith('\n')) lines.pop();
  if (lines[0]?.replace(/^﻿/, '') !== FIRST_LINE) {
    throw new RecordingError('Not a Vibration Buttometer recording: the first line is wrong.');
  }

  const notes: Record<string, unknown> = {};
  const st: number[] = [];
  const sx: number[] = [];
  const sy: number[] = [];
  const sz: number[] = [];
  const gt: number[] = [];
  const gv: number[] = [];
  const ga: number[] = [];
  let header = false;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (line === '') continue;
    if (line.startsWith('#')) {
      const eq = line.indexOf('=');
      if (eq < 0) continue;
      const key = line.slice(1, eq).trim();
      try {
        notes[key] = JSON.parse(line.slice(eq + 1));
      } catch {
        throw new RecordingError(`Line ${i + 1}: the note "${key}" doesn't hold JSON.`);
      }
      continue;
    }
    if (!header) {
      if (line.trim() !== COLUMNS.join(',')) {
        throw new RecordingError(`Line ${i + 1}: expected the columns ${COLUMNS.join(',')}.`);
      }
      header = true;
      continue;
    }
    const cells = line.split(',');
    if (cells.length !== COLUMNS.length) {
      throw new RecordingError(`Line ${i + 1}: ${cells.length} cells where ${COLUMNS.length} belong.`);
    }
    const t = Number(cells[0]);
    if (cells[1] !== '') {
      st.push(t);
      sx.push(Number(cells[1]));
      sy.push(Number(cells[2]));
      sz.push(Number(cells[3]));
    } else if (cells[4] !== '') {
      gt.push(t);
      gv.push(Number(cells[4]));
      ga.push(cells[5] === '' ? NaN : Number(cells[5]));
    }
  }

  const format = notes.format;
  if (typeof format !== 'number' || !Number.isInteger(format)) {
    throw new RecordingError('The recording names no format version.');
  }
  if (format > FORMAT_VERSION) {
    throw new RecordingError(`Format ${format} is newer than this reader, which knows up to ${FORMAT_VERSION}.`);
  }
  if (!header) throw new RecordingError('The recording has no column row.');

  return {
    format,
    notes,
    t: Float64Array.from(st),
    ax: Float64Array.from(sx),
    ay: Float64Array.from(sy),
    az: Float64Array.from(sz),
    gps: { t: Float64Array.from(gt), speed: Float64Array.from(gv), speedAcc: Float64Array.from(ga) },
  };
}
