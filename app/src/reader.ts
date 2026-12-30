/**
 * A drive read by the server. The recorder sends each one by itself, with the app open or closed; the reader follows
 * how that goes, asks for the answer of what has been sent, and gives the answer to the recorder to keep in the app's
 * own files. The app can be closed at any moment: each step is written down, here or by the recorder, so the next
 * open picks up where this one stopped. What only the running app knows of a drive is said to whoever watches.
 */
import { type DriveAnswer, RESULTS_VERSION, type Results } from '@buttometer/format';
import type { DriveSending, RecorderPlugin } from '@buttometer/recorder';

import { type Drive, type Drives, isNamedById, resultOf } from './drives.ts';
import { codeOf } from './faults.ts';
import { type Kept, keptFrom, keptText, OldResults } from './kept.ts';
import { keepOn } from './sending.ts';
import { Refused, type Server } from './server.ts';
import type { KeyStore } from './vehicles.ts';
import type { Live } from './way.ts';

/** How often the drive on screen is asked for, each request held by the server, before it is said to be still being read. */
export const TRIES = 3;

/** How long to leave a server that isn't taking calls, where it doesn't say, ms. */
const BUSY_MS = 60_000;

/** How long to leave a server older than the app, and a drive the server keeps losing, ms. */
const HOUR_MS = 3_600_000;

const BUSY: Live = { state: 'waiting', busy: true };

/** What the reader asks of the recorder. */
export type DriveKeeper = Pick<RecorderPlugin, 'list' | 'setSending' | 'send' | 'sendings' | 'addListener' | 'keepResult' | 'result' | 'deleteDrive'>;

export interface ReaderParts {
  drives: Drives;
  store: KeyStore;
  recorder: DriveKeeper;
  server: Server;
  /** The server's address, which the recorder sends to; null for a build that has none. */
  address: string | null;
  now?(): number;
  /** The shape an answer has to have for this app. */
  shape?: number;
}

/** What stopped one drive and stops the others with it, until the next round; `others`, what their rows say, where that changes. */
type Stopped = { others?: Live } | null;

export class Reader {
  /** The app's own list of drives. */
  readonly drives: Drives;
  private readonly parts: ReaderParts;
  private readonly old: OldResults;
  private live: ReadonlyMap<string, Live> = new Map();
  private watcher: ((live: ReadonlyMap<string, Live>) => void) | null = null;
  /** What the recorder said last of each drive it has sent or is to send. */
  private sending: ReadonlyMap<string, DriveSending> = new Map();
  private listening = false;
  /** Whether the recorder has the address and the switch as they are now. */
  private told = false;
  /** The drives whose recordings weren't on the device when it was last looked at. */
  private gone: ReadonlySet<string> = new Set();
  private round: Promise<void> | null = null;
  /** The drives being asked about, so the one on screen and the rounds never ask side by side. */
  private readonly under = new Map<string, Promise<Stopped>>();
  /** The drives being handed to the recorder: what it said of them before no longer holds. */
  private readonly going = new Set<string>();
  /** The results being kept, and the drives being deleted, which nothing more is kept of. */
  private readonly keeping = new Map<string, Promise<void>>();
  private readonly deleting = new Set<string>();
  private onScreen: string | null = null;
  /** How often each has been asked for since it was sent, with no answer yet. */
  private readonly asked = new Map<string, number>();
  /** When a drive the server had lost was last sent again. */
  private readonly lost = new Map<string, number>();
  /** Until when a server that isn't taking calls is left alone. */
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
    this.drives = parts.drives;
    this.old = new OldResults(parts.store);
  }

  /** Says the drives that are under way, now and whenever anything about a drive changes. One watcher: the app. */
  watch(watcher: (live: ReadonlyMap<string, Live>) => void): void {
    this.watcher = watcher;
    this.drives.watch(() => watcher(this.live));
    watcher(this.live);
  }

  /** The recordings on the device: how each ended, and which are gone. */
  async look(): Promise<void> {
    const asked = this.drives.files();
    const { recordings } = await this.parts.recorder.list();
    const there = new Set(recordings.map((r) => r.file));
    this.gone = new Set(asked.filter((file) => !there.has(file)));
    this.drives.correct(recordings, asked);
  }

  /** Tells the recorder where the drives go, and whether they may be kept: at every open, and at each change of the switch. Not told, it is told at the next round. */
  async tell(): Promise<void> {
    this.told = true;
    try {
      await this.parts.recorder.setSending({ address: this.parts.address, keep: keepOn(this.parts.store) });
    } catch (e) {
      console.error(e);
      this.told = false;
    }
  }

  /** On every open, on coming back to the front, once there is a signal, and now and then in front: every drive seen to once. */
  catchUp(): Promise<void> {
    this.round ??= this.goRound().finally(() => (this.round = null));
    return this.round;
  }

  /** The drive on screen, asked for with requests the server holds, once it is there. One that wasn't sent or read goes again. */
  async read(file: string): Promise<void> {
    this.onScreen = file;
    const drive = this.here(file);
    if (drive?.refused || drive?.unopened) return this.handOver(file);
    // Asked about once as things stand, by a round or as it was sent: then with held requests.
    if (this.under.has(file)) await this.under.get(file);
    if (this.here(file)?.state === 'to-send') {
      await this.askRecorder();
      if (!this.sending.has(file)) await this.handOver(file);
    }
    if (this.here(file)?.state === 'sent' && !this.under.has(file)) await this.ask(file, TRIES);
  }

  /** A kept result, or null where it can't be read back: its drive then goes again, or, with its recording gone, leaves the list. */
  async results(file: string): Promise<Results | null> {
    const kept = this.old.get(file) ?? keptFrom((await this.parts.recorder.result({ file })).text);
    if (kept) return kept.results;
    this.drives.change(file, { state: 'to-send', shape: undefined, unreadable: undefined });
    await this.handOver(file);
    return null;
  }

  /** Deletes all the device holds of a drive, its row with it. */
  async delete(file: string): Promise<void> {
    this.deleting.add(file);
    try {
      await this.keeping.get(file);
      await this.parts.recorder.deleteDrive({ file });
      this.drop(file);
    } catch (e) {
      if (codeOf(e) === 'NO_RECORDING') this.drop(file);
      throw e;
    } finally {
      this.deleting.delete(file);
    }
  }

  private now(): number {
    return this.parts.now?.() ?? Date.now();
  }

  /** A drive that is still on the list, and isn't being deleted. */
  private here(file: string): Drive | undefined {
    return this.deleting.has(file) ? undefined : this.drives.get(file);
  }

  private say(file: string, live: Live | null): void {
    if (JSON.stringify(live) === JSON.stringify(this.live.get(file) ?? null)) return;
    const next = new Map(this.live);
    if (live) next.set(file, live);
    else next.delete(file);
    this.live = next;
    this.watcher?.(next);
  }

  private drop(file: string): void {
    this.drives.drop(file);
    this.old.drop(file);
    this.passed(file);
    this.say(file, null);
  }

  private goesFirst(file: string): boolean {
    this.first ??= file;
    return this.current || this.first === file;
  }

  /** One that comes to nothing says nothing of the server: the next goes first. */
  private passed(file: string): void {
    if (this.first === file) this.first = null;
  }

  private async goRound(): Promise<void> {
    if (!this.told) await this.tell();
    if (!this.listening) await this.listen();
    await this.askRecorder();
    // A recording goes once its result is kept, and until the list is known only the recording says how long its drive was.
    if (this.drives.known) await this.moveOld();
    // What stopped one drive stops the rest: no signal, a server that isn't taking calls, or an app too old.
    let stopped: Stopped = null;
    for (const file of this.drives.files()) {
      // Looked at for each: a drive that has just arrived is asked about beside the round.
      stopped ??= this.now() < this.olderUntil ? { others: BUSY } : this.now() < this.notBefore ? {} : null;
      const drive = this.here(file);
      if (!drive || drive.state === 'recording' || this.under.has(file) || this.going.has(file)) continue;
      try {
        if (drive.refused || drive.unopened || this.drives.isRead(file)) {
          if (!stopped) await this.tellDone(file);
          continue;
        }
        const unknown = !this.sending.has(file);
        // Its result was kept, and the app closed before it could write that down.
        if (unknown && (await this.found(file))) continue;
        if (stopped?.others && drive.state !== 'to-send') this.say(file, stopped.others);
        if (drive.state === 'sent') {
          if (!stopped) stopped = await this.ask(file, 0);
        } else if (unknown && this.gone.has(file)) {
          this.drop(file);
        } else if (drive.state === 'in') {
          if (!stopped?.others && this.goesFirst(file)) await this.handOver(file);
          else if (!stopped?.others) this.say(file, { state: 'waiting' });
        } else if (unknown || drive.forget) {
          await this.handOver(file);
        }
      } catch (e) {
        // One that has just been deleted doesn't hold up the others.
        console.error(e);
      }
    }
  }

  private async listen(): Promise<void> {
    this.listening = true;
    try {
      await this.parts.recorder.addListener('sendings', ({ drives }) => this.askAbout(this.take(drives)));
    } catch (e) {
      console.error(e);
      this.listening = false;
    }
  }

  /** The drives that have just arrived at the server while the app is open, asked about at once: the one on screen with held requests. */
  private askAbout(arrived: readonly string[]): void {
    for (const file of arrived) {
      this.sentHere.add(file);
      const run = async () => {
        await this.under.get(file);
        const tries = file === this.onScreen ? TRIES : 0;
        if (this.here(file)?.state === 'sent' && !this.under.has(file) && (tries || this.now() >= this.notBefore)) await this.ask(file, tries);
      };
      run().catch((e: unknown) => console.error(e));
    }
  }

  private async askRecorder(): Promise<string[]> {
    return this.take((await this.parts.recorder.sendings()).drives);
  }

  /** What the recorder says of the drives it has sent or is to send. Comes back with the ones that have just arrived. */
  private take(now: readonly DriveSending[]): string[] {
    this.sending = new Map(now.map((s) => [s.file, s]));
    const arrived: string[] = [];
    for (const { file, state, why, share } of now) {
      const drive = this.here(file);
      if (!drive || this.going.has(file) || this.drives.isRead(file)) continue;
      if (state === 'refused' || state === 'unopened') {
        this.passed(file);
        this.drives.change(file, { state: 'to-send', refused: state === 'refused', unopened: state === 'unopened' });
        this.say(file, null);
      } else if (state !== 'sent') {
        this.drives.change(file, { state: 'to-send', refused: false, unopened: false });
        this.say(file, state === 'sending' ? { state, share: share ?? 0 } : why === 'too-old' ? { state: why } : why === 'busy' ? BUSY : { state: 'waiting' });
      } else if (drive.state !== 'sent' && !drive.refused && !drive.forget) {
        // One the server couldn't read, or is still to let go of, isn't there to be asked about.
        this.asked.delete(file);
        this.drives.change(file, { state: 'sent', unopened: false });
        this.say(file, { state: 'reading' });
        arrived.push(file);
      }
    }
    return arrived;
  }

  /** What an app before 0.12.0 kept in the web view's storage goes to the app's own files, and leaves the storage only once it is there. */
  private async moveOld(): Promise<void> {
    for (const file of this.old.files()) {
      const kept = this.old.get(file);
      if (!this.drives.get(file)) this.old.drop(file);
      // One this app doesn't draw stays until its drive has been read again.
      else if (kept && this.here(file)) await this.keep(file, kept, {});
    }
  }

  /** Gives a result to the recorder to keep. Where it can't be, nothing is lost: it is asked for again, or tried again, at the next round. */
  private async keep(file: string, kept: Kept, more: Partial<Drive>): Promise<boolean> {
    const keeping = this.parts.recorder.keepResult({ file, text: keptText(kept) });
    this.keeping.set(
      file,
      keeping.then(
        () => undefined,
        () => undefined,
      ),
    );
    try {
      await keeping;
    } catch (e) {
      console.error(e);
      return false;
    } finally {
      this.keeping.delete(file);
    }
    this.old.drop(file);
    this.drives.change(file, { ...resultOf(kept), ...more });
    this.say(file, null);
    return true;
  }

  private async found(file: string): Promise<boolean> {
    const kept = keptFrom((await this.parts.recorder.result({ file })).text);
    if (!kept) return false;
    this.drives.change(file, { ...resultOf(kept), isNew: true, forget: true });
    this.say(file, null);
    await this.tellDone(file);
    return true;
  }

  /**
   * Gives a drive to the recorder to send, or to send again. What the server has of it goes first, or it would answer
   * as it did; where it can't be told, the drive waits for the next round.
   */
  private async handOver(file: string): Promise<void> {
    const drive = this.here(file);
    if (!drive || this.going.has(file)) return;
    this.going.add(file);
    this.asked.delete(file);
    this.drives.change(file, { state: 'to-send', refused: false, unopened: false });
    this.say(file, { state: 'waiting' });
    try {
      if (!(await this.tellDone(file))) return;
      await this.parts.recorder.send({ file, ...(isNamedById(file) ? {} : { id: drive.id }) });
      this.sentHere.add(file);
    } catch (e) {
      if (codeOf(e) !== 'NO_RECORDING') return console.error(e);
      this.drop(file);
      throw e;
    } finally {
      this.going.delete(file);
    }
    this.askAbout(await this.askRecorder());
  }

  private ask(file: string, tries: number): Promise<Stopped> {
    const run = this.asking(file, tries).finally(() => this.under.delete(file));
    this.under.set(file, run);
    return run;
  }

  /** `tries` held requests; with none, it is asked once as things stand. */
  private async asking(file: string, tries: number): Promise<Stopped> {
    const reading = () => this.say(file, { state: (this.asked.get(file) ?? 0) < TRIES ? 'reading' : 'still' });
    if (this.now() < this.olderUntil) {
      this.say(file, BUSY);
      return { others: BUSY };
    }
    for (let left = Math.max(1, tries); left > 0; left--) {
      reading();
      let answer: DriveAnswer;
      try {
        answer = await this.parts.server.ask(this.drives.get(file)!.id, tries > 0);
      } catch (e) {
        return this.here(file) ? this.unanswered(file, e) : null;
      }
      // Deleted meanwhile: nothing is kept of it.
      if (!this.here(file)) return null;
      if (answer.state === 'failed') {
        // Sent again only when its row is tapped: once its ID leads nowhere, every open would send it all over.
        this.passed(file);
        this.drives.change(file, { state: 'to-send', refused: true, forget: true });
        this.say(file, null);
        await this.tellDone(file);
        return null;
      }
      if (answer.state === 'read') {
        if (answer.shape < (this.parts.shape ?? RESULTS_VERSION)) return this.older(file, tries);
        this.current = true;
        if (await this.keep(file, answer, { isNew: true, forget: true })) await this.tellDone(file);
        else if (this.here(file)) this.say(file, { state: 'still' });
        return null;
      }
      this.asked.set(file, (this.asked.get(file) ?? 0) + 1);
    }
    if (this.here(file)) reading();
    return null;
  }

  /** An answer in a shape from before this app. */
  private async older(file: string, tries: number): Promise<Stopped> {
    const sentHere = this.sentHere.has(file);
    // Read before the server was brought up to this app: it goes again, the first of them ahead of the rest.
    if (!sentHere && tries === 0 && !this.goesFirst(file)) {
      this.say(file, { state: 'waiting' });
      return null;
    }
    this.drives.change(file, { forget: true });
    if (!sentHere) {
      await this.handOver(file);
      return null;
    }
    // Sent by this app as it runs, and still an answer it can't draw: the server is older than the app. The same one finds out in an hour.
    this.olderUntil = this.now() + HOUR_MS;
    this.sentHere.clear();
    this.first = file;
    await this.tellDone(file);
    this.say(file, BUSY);
    return { others: BUSY };
  }

  /** The server didn't answer about a drive it was sent, or said why not. */
  private async unanswered(file: string, e: unknown): Promise<Stopped> {
    // The network's own error, a fetch's: no signal.
    if (e instanceof TypeError) {
      this.say(file, { state: 'still' });
      return {};
    }
    switch (e instanceof Refused ? e.error : null) {
      case 'app-too-old':
        this.say(file, { state: 'too-old' });
        return { others: { state: 'too-old' } };
      case 'later':
      case 'ours': {
        const { after } = e as Refused;
        this.notBefore = this.now() + (after === null ? BUSY_MS : after * 1000);
        this.say(file, { state: 'still' });
        return {};
      }
      case 'not-here':
        // The server doesn't have it after all: it goes again, though not over and over where it is lost each time.
        if (this.now() - (this.lost.get(file) ?? -Infinity) < HOUR_MS) this.say(file, { state: 'still' });
        else {
          this.lost.set(file, this.now());
          await this.handOver(file);
        }
        return null;
      default:
        console.error(e);
        this.passed(file);
        this.drives.change(file, { state: 'to-send', refused: true });
        this.say(file, null);
        return null;
    }
  }

  /** Tells the server the phone has what it came for. Not told, it is told at the next round; the server also sees to it by itself in time. */
  private async tellDone(file: string): Promise<boolean> {
    const drive = this.drives.get(file);
    if (!drive?.forget) return true;
    try {
      await this.parts.server.forget(drive.id);
      this.drives.change(file, { forget: false });
      return true;
    } catch (e) {
      console.warn(e);
      return false;
    }
  }
}
