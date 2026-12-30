/**
 * A drive read by the server: sent once, asked for until its answer is in, and the answer kept on the phone. The
 * app can be closed at any moment. What is to be sent is written down before it is sent, so the next open picks up
 * where this one stopped. What only the running app knows of a drive on its way is said to whoever watches.
 */
import { RESULTS_VERSION, type Results } from '@buttometer/format';

import { type Drive, driveOf, setDrive } from './drives.ts';
import { codeOf } from './faults.ts';
import { keepResults, keptOlder, keptResults } from './kept.ts';
import { keepOn, payloadOf } from './sending.ts';
import { Refused, type Server } from './server.ts';
import type { KeyStore } from './vehicles.ts';
import type { Live } from './way.ts';

/** How often the drive on screen is asked for, each request held by the server, before it is said to be still being read. */
export const TRIES = 3;

/** How long to leave a server that isn't taking drives, where it doesn't say, ms. */
const BUSY_MS = 60_000;

/** How long to leave a server older than the app, ms. */
const OLDER_MS = 3_600_000;

/** What came of reading a drive. Only `failed` is a failure; the next open asks again about the rest. */
export type Outcome =
  | { came: 'results'; results: Results }
  /** Not sent: no signal, or the server isn't taking drives now. It goes by itself later. */
  | { came: 'waiting' }
  /** Sent, and still being read. */
  | { came: 'reading' }
  /** Its recording couldn't be opened to be sent. */
  | { came: 'unopened' }
  /** The server couldn't read it, or something else went wrong: ours to look at. */
  | { came: 'failed' }
  /** The server no longer speaks to an app this old. */
  | { came: 'too-old' };

export interface ReaderParts {
  store: KeyStore;
  server: Server;
  /** A recording's text. */
  text(file: string): Promise<string>;
  now?(): number;
}

/** The recording couldn't be read off the device, which isn't the network's doing. */
class NotOpened extends Error {}

export async function compressed(text: string): Promise<Blob> {
  return new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
}

export class Reader {
  private readonly parts: ReaderParts;
  /** The drives being seen to, so the one on screen and the catching up never send or ask side by side. */
  private readonly under = new Map<string, Promise<Outcome>>();
  /** How often each has been asked for since it was sent, with no answer yet. */
  private readonly asked = new Map<string, number>();
  private live: ReadonlyMap<string, Live> = new Map();
  private watcher: ((live: ReadonlyMap<string, Live>) => void) | null = null;
  /** Until when a server that isn't taking drives is left alone. */
  private notBefore = 0;
  /** Until when one older than the app is, whose answers can't be drawn: a drive sent to it comes back the same. */
  private olderUntil = 0;
  /** The drives sent since the app was opened. */
  private readonly sentHere = new Set<string>();
  /** Whether an answer this app can draw has come since then. Until one has, a single drive read before goes again: the first. */
  private current = false;
  private first: string | null = null;

  constructor(parts: ReaderParts) {
    this.parts = parts;
  }

  /** Says what is under way, now and at each change. One watcher: the app. */
  watch(watcher: (live: ReadonlyMap<string, Live>) => void): void {
    this.watcher = watcher;
    watcher(this.live);
  }

  /** The drive on screen: sent if it hasn't gone, then waited for. */
  async read(file: string): Promise<Outcome> {
    const running = this.under.get(file);
    if (running) {
      const o = await running;
      if (o.came !== 'reading') return o;
    }
    return this.seeTo(file, TRIES);
  }

  /** On every open, on coming back to the front, and once there is a signal: sends what hasn't gone, and asks once about what has. */
  async catchUp(files: readonly string[]): Promise<Record<string, Outcome>> {
    const { store } = this.parts;
    const out: Record<string, Outcome> = {};
    // What stopped one drive stops the rest: no signal, a server that isn't taking them, or an app too old.
    let stopped: Live | undefined = this.now() < this.notBefore ? { state: 'waiting', busy: true } : undefined;
    for (const file of files) {
      if (this.under.has(file)) continue;
      const drive = driveOf(store, file);
      if (drive.refused || drive.unopened || (drive.state === 'in' && keptResults(store, file))) {
        await this.tellDone(file, drive);
        continue;
      }
      if (stopped) {
        if (stopped.state === 'too-old' || drive.state !== 'sent') this.say(file, stopped);
        continue;
      }
      if (drive.state !== 'sent' && keptOlder(store, file) && !this.goesFirst(file)) {
        this.say(file, { state: 'waiting' });
        continue;
      }
      try {
        const o = await this.seeTo(file, 0);
        out[file] = o;
        if (o.came === 'waiting' || o.came === 'too-old') stopped = this.live.get(file);
      } catch (e) {
        // One that has just been deleted doesn't hold up the others.
        console.error(e);
      }
    }
    return out;
  }

  private now(): number {
    return this.parts.now?.() ?? Date.now();
  }

  private say(file: string, live: Live | null): void {
    const next = new Map(this.live);
    if (live) next.set(file, live);
    else next.delete(file);
    this.live = next;
    this.watcher?.(next);
  }

  private goesFirst(file: string): boolean {
    this.first ??= file;
    return this.current || this.first === file;
  }

  private seeTo(file: string, tries: number): Promise<Outcome> {
    // One that comes to nothing says nothing of the server: the next goes first.
    const passed = () => {
      if (this.first === file) this.first = null;
    };
    const run = this.settle(file, tries)
      .then((o) => {
        if (o.came === 'failed' || o.came === 'unopened') passed();
        return o;
      })
      .catch((e: unknown) => {
        passed();
        this.say(file, null);
        throw e;
      })
      .finally(() => this.under.delete(file));
    this.under.set(file, run);
    return run;
  }

  /** `tries` held requests; with none, it is asked once as things stand. */
  private async settle(file: string, tries: number): Promise<Outcome> {
    const { store, server } = this.parts;
    let resent = false;
    let left = Math.max(1, tries);
    const reading = () => this.say(file, { state: (this.asked.get(file) ?? 0) < TRIES ? 'reading' : 'still' });
    try {
      if (this.now() < this.olderUntil) throw new Refused('later', (this.olderUntil - this.now()) / 1000);
      if (driveOf(store, file).state !== 'sent') await this.send(file);
      while (left > 0) {
        left--;
        reading();
        const drive = driveOf(store, file);
        let answer;
        try {
          answer = await server.ask(drive.id, tries > 0);
        } catch (e) {
          if (!(e instanceof Refused && e.error === 'not-here') || resent) throw e;
          // The server doesn't have it after all: it goes again, once.
          resent = true;
          left++;
          await this.send(file);
          continue;
        }
        if (answer.state === 'reading') {
          this.asked.set(file, (this.asked.get(file) ?? 0) + 1);
          continue;
        }
        if (answer.state === 'failed') {
          // Sent again only when its row is tapped: once its ID leads nowhere, every open would send it all over.
          const failed = setDrive(store, file, { ...drive, state: 'to-send', refused: true, forget: true });
          this.say(file, null);
          await this.tellDone(file, failed);
          return { came: 'failed' };
        }
        if (answer.shape < RESULTS_VERSION) {
          const older = this.sentHere.has(file);
          // Read before the server was brought up to this app: it goes again, the first of them ahead of the rest.
          if (!older && tries === 0 && !this.goesFirst(file)) {
            this.say(file, { state: 'waiting' });
            return { came: 'reading' };
          }
          await this.tellDone(file, setDrive(store, file, { ...drive, state: 'to-send', forget: true }));
          if (older) {
            // Sent by this app as it runs, and still an answer it can't draw: the server is older than the app.
            this.olderUntil = this.now() + OLDER_MS;
            this.sentHere.clear();
            this.first = null;
            throw new Refused('later', OLDER_MS / 1000);
          }
          left++;
          await this.send(file);
          continue;
        }
        this.current = true;
        keepResults(store, file, answer.results, answer.shape);
        const read = setDrive(store, file, { ...drive, state: 'in', isNew: true, forget: true });
        this.say(file, null);
        await this.tellDone(file, read);
        return { came: 'results', results: answer.results };
      }
      reading();
      return { came: 'reading' };
    } catch (e) {
      const sent = driveOf(store, file).state === 'sent';
      const later = (busy: boolean): Outcome => {
        this.say(file, sent ? { state: 'still' } : busy ? { state: 'waiting', busy } : { state: 'waiting' });
        return { came: sent ? 'reading' : 'waiting' };
      };
      // The network's own error, a fetch's or an upload's: no signal.
      if (e instanceof TypeError) return later(false);
      // Deleted meanwhile: there is no drive left to say anything of.
      if (codeOf(e) === 'NO_RECORDING') throw e;
      if (e instanceof NotOpened) {
        console.error(e);
        setDrive(store, file, { ...driveOf(store, file), unopened: true });
        this.say(file, null);
        return { came: 'unopened' };
      }
      switch (e instanceof Refused ? e.error : null) {
        case 'app-too-old':
          this.say(file, { state: 'too-old' });
          return { came: 'too-old' };
        case 'later':
        case 'ours':
          this.notBefore = this.now() + ((e as Refused).after === null ? BUSY_MS : (e as Refused).after! * 1000);
          return later(true);
        case 'not-here':
          return later(false);
        default:
          console.error(e);
          setDrive(store, file, { ...driveOf(store, file), refused: true });
          this.say(file, null);
          return { came: 'failed' };
      }
    }
  }

  private async send(file: string): Promise<void> {
    const { store, server, text } = this.parts;
    const drive = setDrive(store, file, { ...driveOf(store, file), state: 'to-send', keep: keepOn(store), refused: false, unopened: false });
    this.asked.delete(file);
    this.say(file, { state: 'sending', share: 0 });
    let recording: Blob;
    try {
      recording = await compressed(payloadOf(await text(file)));
    } catch (e) {
      throw codeOf(e) === 'NO_RECORDING' ? e : new NotOpened(`Couldn't open ${file}`, { cause: e });
    }
    let said = 0;
    await server.send(drive.id, recording, drive.keep, (share) => {
      // Only whole percents, which is all a screen shows.
      if (Math.floor(share * 100) === said) return;
      said = Math.floor(share * 100);
      this.say(file, { state: 'sending', share });
    });
    setDrive(store, file, { ...drive, state: 'sent' });
    this.sentHere.add(file);
  }

  /** Tells the server the phone has what it came for. Not told, it is told at the next open; the server also sees to it by itself in time. */
  private async tellDone(file: string, drive: Drive): Promise<void> {
    if (!drive.forget) return;
    try {
      await this.parts.server.forget(drive.id);
      setDrive(this.parts.store, file, { ...driveOf(this.parts.store, file), forget: false });
    } catch (e) {
      console.warn(e);
    }
  }
}
