/**
 * The recorder's native side as the app meets it (recorder/src/definitions.ts), for the tests: it holds the finished
 * recordings, sends each drive by itself, keeps each result, and lives on when the app is closed.
 */
import type { DriveSending, RecorderPlugin, RecordingEntry } from '@buttometer/recorder';

/** What comes of a drive's sending: it gets there, it stays on its way, it waits for something, or it ends without having gone. */
export type Does = 'sends' | 'holds' | 'signal' | 'busy' | 'too-old' | 'refused' | 'unopened';

type Told = Parameters<RecorderPlugin['setSending']>[0];
type Listener = (now: { drives: DriveSending[] }) => void;

export const finished = (file: string): RecordingEntry => ({ file, bytes: 1, recording: false, samples: 1, gps: 1, seconds: 900, rateHz: 400, gaps: 0, gapSeconds: 0, stopped: 'stop' });

/** A refusal in the recorder's words, with its code where it has one. */
export function refusal({ code, message }: { code?: string; message: string }): Error {
  return Object.assign(new Error(message), code ? { code } : {});
}

export class Native {
  recordings: RecordingEntry[] = [];
  readonly results = new Map<string, string>();
  readonly sending = new Map<string, DriveSending>();
  /** What the app said last that sending goes by; nothing goes before it has said an address. */
  told: Told | null = null;
  does: Does = 'sends';
  /** What comes of one drive, where that isn't what comes of the rest. */
  readonly odd = new Map<string, Does>();
  /** No room for a result. */
  full = false;
  /** Every drive that got to the server, by its ID there, and whether it may be kept. */
  readonly sent: { id: string; keep: boolean }[] = [];
  /** The server's end of an upload. */
  arrives: (id: string) => void = () => undefined;
  private readonly ids = new Map<string, string>();
  private readonly listeners = new Set<Listener>();

  /** The app is closed: nobody listens any more, and all else goes on. */
  appClosed(): void {
    this.listeners.clear();
  }

  /** A recording has ended: it goes without being asked for. */
  ended(file: string): void {
    this.recordings = [finished(file), ...this.recordings];
    this.waits(file);
  }

  /** Sends what waits, as far as it can now. */
  go(): void {
    if (!this.told?.address) return;
    for (const [file, { state }] of this.sending) {
      if (state !== 'waiting' && state !== 'sending') continue;
      const does = this.odd.get(file) ?? this.does;
      if (does === 'signal' || does === 'busy' || does === 'too-old') this.sending.set(file, { file, state: 'waiting', why: does });
      else if (does === 'holds') this.sending.set(file, { file, state: 'sending', share: 0.4 });
      else this.sending.set(file, { file, state: does === 'sends' ? 'sent' : does });
      if (does !== 'sends') continue;
      const id = this.ids.get(file) ?? file.replace(/\.csv$/, '');
      this.sent.push({ id, keep: this.told.keep });
      this.arrives(id);
    }
    this.changed();
  }

  async list(): Promise<{ recordings: RecordingEntry[]; folder: string }> {
    return { recordings: this.recordings, folder: '' };
  }

  async setSending(told: Told): Promise<void> {
    this.told = told;
    void Promise.resolve().then(() => this.go());
  }

  async send({ file, id }: { file: string; id?: string }): Promise<void> {
    if (!this.recordings.some((r) => r.file === file)) throw refusal({ code: 'NO_RECORDING', message: 'That recording is already gone from this device.' });
    if (id) this.ids.set(file, id);
    const state = this.sending.get(file)?.state;
    if (state !== 'waiting' && state !== 'sending') this.waits(file);
  }

  async sendings(): Promise<{ drives: DriveSending[] }> {
    return { drives: [...this.sending.values()] };
  }

  async addListener(_: 'sendings', listener: Listener): Promise<{ remove(): Promise<void> }> {
    this.listeners.add(listener);
    return { remove: async () => void this.listeners.delete(listener) };
  }

  /** As in a store build: the recording goes once its result is kept. */
  async keepResult({ file, text }: { file: string; text: string }): Promise<{ recording: 'deleted' | 'kept' }> {
    if (this.full) throw refusal({ code: 'WRITE_FAILED', message: 'The result couldn’t be kept.' });
    this.results.set(file, text);
    this.recordings = this.recordings.filter((r) => r.file !== file);
    this.sending.delete(file);
    this.changed();
    return { recording: 'deleted' };
  }

  async result({ file }: { file: string }): Promise<{ text: string | null }> {
    return { text: this.results.get(file) ?? null };
  }

  async deleteDrive({ file }: { file: string }): Promise<void> {
    const had = this.recordings.some((r) => r.file === file);
    this.recordings = this.recordings.filter((r) => r.file !== file);
    const held = [this.results.delete(file), this.sending.delete(file), had].includes(true);
    if (!held) throw refusal({ code: 'NO_RECORDING', message: 'That recording is already gone from this device.' });
    this.changed();
  }

  /** To be sent, and on its way as soon as whoever said so has gone on. */
  private waits(file: string): void {
    this.sending.set(file, { file, state: 'waiting' });
    this.changed();
    void Promise.resolve().then(() => this.go());
  }

  private changed(): void {
    const drives = [...this.sending.values()];
    void Promise.resolve().then(() => this.listeners.forEach((told) => told({ drives })));
  }
}
