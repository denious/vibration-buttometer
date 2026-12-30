import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Recorder, type RecorderStatus, type RecordingEntry } from '@buttometer/recorder';

import { reader } from './device.ts';
import { driveOf, keepDrivesFor, markOpened, setDrive } from './drives.ts';
import type { Reported } from './errors.ts';
import { EXAMPLE_RESULTS } from './example.ts';
import { codeOf, listNote, locationRefusal, startRefusal } from './faults.ts';
import { backAction, type Env, type Failed, openingOn, type State, step } from './flow.ts';
import { allKept, getReadyOn, keepResultsFor, keptResults, markOpening, opensOn, setGetReady } from './kept.ts';
import { openOutside, report } from './outside.ts';
import { Phone, type Tap } from './Phone.tsx';
import type { Shown } from './results.ts';
import type { ListRow } from './screen.ts';
import { STEPS_URL } from './opening.ts';
import { keepOn, PRIVACY_URL, setKeep } from './sending.ts';
import { chosenVehicle, type Garage, keepNotesFor, loadGarage, noteRecording, recordingNote, saveGarage, startOptions, vehicleOf } from './vehicles.ts';
import { isOver, type Live, wayOf } from './way.ts';

const ENV: Env = {
  /** A vehicle's id: unique on this device. */
  newId: () => `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  now: () => Date.now(),
};

/** How often the app, while it is in front, looks again after the drives that are on their way, ms. */
const LOOK_AGAIN_MS = 30_000;

/** Whether precise location is allowed now; the owner can take it back in the device's settings at any time. */
async function locationAllowed(): Promise<boolean> {
  return (await Recorder.checkPermissions()).location === 'granted';
}

/** What a tap leaves to keep on the device beside the vehicles: how far the first open has got, and the switch for Get ready. */
function keepSettings(before: State, next: State): void {
  if (next.getReady !== before.getReady) setGetReady(localStorage, next.getReady);
  const [from, to] = [before.flow.screen, next.flow.screen];
  if (from === 'first' && to === 'understand') markOpening(localStorage, 'seen');
  if (from === 'understand' && to === 'check') markOpening(localStorage, 'understood');
}

/**
 * The recorder's list, each recording with the vehicle and start time noted at its start. Every recording on the
 * device has them (design blocker B11); one without, which the app never makes, stays on the device unlisted.
 */
function withNotes(recordings: readonly RecordingEntry[]): ListRow[] {
  return recordings.flatMap((r) => {
    const n = recordingNote(localStorage, r.file);
    return n?.vehicle ? [{ ...r, vehicle: n.vehicle, startedAt: n.startedAt }] : [];
  });
}

/** The list with where each drive has got to (B40): what is kept of it, and what the reader says is under way. */
function withWays(rows: readonly ListRow[], live: ReadonlyMap<string, Live>): ListRow[] {
  const kept = allKept(localStorage);
  return rows.map((r) => (r.recording ? r : { ...r, way: wayOf(driveOf(localStorage, r.file), kept[r.file] ?? null, live.get(r.file)) }));
}

/** The app: the screens of the design (Phone.tsx) over the recorder, the saved vehicles and each recording's results. */
export default function App() {
  const [state, setState] = useState<State>(() => ({ flow: openingOn(opensOn(localStorage)), garage: loadGarage(localStorage), getReady: getReadyOn(localStorage), allowed: false }));
  const [status, setStatus] = useState<RecorderStatus | null>(null);
  const [list, setList] = useState<ListRow[]>([]);
  const [folder, setFolder] = useState('');
  const [listFailed, setListFailed] = useState(false);
  const [noMail, setNoMail] = useState(false);
  const [busy, setBusy] = useState(false);
  // B39: on until the owner turns it off.
  const [keep, setKeepShown] = useState(() => keepOn(localStorage));
  const stateRef = useRef(state);
  stateRef.current = state;
  const rows = useRef<ListRow[]>([]);
  const live = useRef<ReadonlyMap<string, Live>>(new Map());
  const catching = useRef(false);

  /**
   * The state after a tap, its vehicles kept on the device. Where the device can't keep them, a Save or a Remove it
   * says so (`failing`) and changes nothing; anything else, such as the vehicle last picked, goes on without.
   */
  const update = useCallback((next: State, failing?: Failed) => {
    if (next.garage !== stateRef.current.garage) {
      try {
        saveGarage(localStorage, next.garage);
      } catch (e) {
        console.error(e);
        if (failing) next = step(stateRef.current, { type: 'failed', what: failing }, ENV);
      }
    }
    try {
      keepSettings(stateRef.current, next);
    } catch (e) {
      console.error(e); // it holds until the app is closed
    }
    stateRef.current = next;
    setState(next);
  }, []);

  /** Where each drive has got to, drawn again; a drive waited for on screen gives way to its results once they are in. */
  const look = useCallback(() => {
    let next = withWays(rows.current, live.current);
    const { screen, results } = stateRef.current.flow;
    if (screen === 'reading' && results && isOver(next.find((r) => r.file === results)?.way)) {
      markOpened(localStorage, results);
      update(step(stateRef.current, { type: 'read', file: results }, ENV));
      next = withWays(rows.current, live.current);
    }
    setList(next);
  }, [update]);

  useEffect(() => {
    void reader().then((r) =>
      r.watch((now) => {
        live.current = now;
        look();
      }),
    );
  }, [look]);

  /** Sends what hasn't gone and asks about what has; what comes in is kept for its row. */
  const catchUp = useCallback(async () => {
    if (catching.current) return;
    catching.current = true;
    try {
      await (await reader()).catchUp(rows.current.filter((r) => !r.recording).map((r) => r.file));
    } catch (e) {
      console.error(e);
    } finally {
      catching.current = false;
    }
  }, []);

  const refresh = useCallback(async () => {
    let listed = false;
    try {
      const l = await Recorder.list();
      const files = l.recordings.map((r) => r.file);
      keepNotesFor(localStorage, files);
      keepResultsFor(localStorage, files);
      keepDrivesFor(localStorage, files);
      rows.current = withNotes(l.recordings);
      look();
      setFolder(l.folder);
      listed = true;
    } catch (e) {
      console.error(e);
    }
    setListFailed(!listed);
    try {
      setStatus(await Recorder.status());
      // Waited for first: the screen may have moved on by the time it is known.
      const allowed = await locationAllowed();
      update(step(stateRef.current, { type: 'allowed', allowed }, ENV));
    } catch (e) {
      console.error(e); // asked again at the next look
    }
    if (listed) void catchUp();
  }, [look, catchUp, update]);

  useEffect(() => {
    // Back in front, or with a signal again.
    const again = () => void refresh();
    const listener = CapacitorApp.addListener('resume', again);
    window.addEventListener('online', again);
    return () => {
      void listener.then((l) => l.remove());
      window.removeEventListener('online', again);
    };
  }, [refresh]);

  // In front, a drive on its way is looked after again now and then: its row says when the result is in (B40).
  const onTheWay = list.some((r) => r.way && !isOver(r.way) && r.way.state !== 'too-old');
  useEffect(() => {
    if (!onTheWay) return;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') void catchUp();
    }, LOOK_AGAIN_MS);
    return () => clearInterval(id);
  }, [onTheWay, catchUp]);

  useEffect(() => {
    // The system's Back button: the screen's own way back, or away from the app as the system goes, a recording going on.
    const listener = CapacitorApp.addListener('backButton', () => {
      const a = backAction(stateRef.current.flow);
      if (a) update(step(stateRef.current, a, ENV));
      else void CapacitorApp.minimizeApp();
    });
    return () => {
      void listener.then((l) => l.remove());
    };
  }, [update]);

  const recording = status?.recording ?? false;
  useEffect(() => {
    if (!recording) {
      // On opening, and whenever a recording ends, on its own (the limit, a fault) too: the list gains it.
      void refresh();
      return;
    }
    const id = setInterval(() => {
      Recorder.status().then(setStatus, () => undefined);
    }, 500);
    return () => clearInterval(id);
  }, [recording, refresh]);

  /** Agree: the device's own prompt, and on by its answer (B44, B49). */
  async function locationAgree() {
    setBusy(true);
    try {
      const { location } = await Recorder.askLocation();
      update(step(stateRef.current, { type: 'locationAnswered', location }, ENV));
    } catch (e) {
      console.error(e); // the page stays, to try again
    } finally {
      setBusy(false);
    }
  }

  function toggleKeep() {
    const on = !keepOn(localStorage);
    setKeep(localStorage, on);
    setKeepShown(on);
  }

  /**
   * Start recording, on Get ready or on the pick. Location may have been taken back since the pick opened, so the
   * device is asked once more: the page that says why comes before every time its prompt does (B44).
   */
  async function startRecording() {
    setBusy(true);
    try {
      const allowed = await locationAllowed();
      update(step(stateRef.current, { type: 'allowed', allowed }, ENV));
      const next = step(stateRef.current, { type: 'startRecording' }, ENV);
      const goes = next.garage !== stateRef.current.garage;
      update(next);
      if (goes) await record(next.garage);
    } catch (e) {
      update(step(stateRef.current, { type: 'startRefused', why: startRefusal(e) }, ENV));
    } finally {
      setBusy(false);
    }
  }

  async function record(garage: Garage) {
    const vehicle = chosenVehicle(garage)!;
    try {
      const { file } = await Recorder.start(startOptions(garage));
      noteRecording(localStorage, file, vehicle, Date.now());
    } catch (e) {
      const location = locationRefusal(e);
      if (location) return update(step(stateRef.current, { type: 'locationAnswered', location }, ENV));
      // The one that runs is what the screen shows then.
      if (codeOf(e) !== 'ALREADY_RECORDING') throw e;
    }
    update(step(stateRef.current, { type: 'started' }, ENV));
    await refresh();
  }

  /** Stop, then the drive sent and read, and its results (B20, B40). */
  async function stop() {
    const file = status?.recording ? status.file : null;
    setBusy(true);
    try {
      setStatus(await Recorder.stop());
    } catch (e) {
      // One that ended by itself just before the tap goes on as after any Stop; its row says how it ended.
      if (codeOf(e) !== 'NOT_RECORDING') {
        console.error(e);
        update(step(stateRef.current, { type: 'failed', what: 'stop' }, ENV));
        return;
      }
    } finally {
      setBusy(false);
    }
    await refresh();
    if (file) read(file);
  }

  /** A recording sent to be read, on screen until its results are in; left meanwhile, its row goes on saying where it is. */
  function read(file: string) {
    update(step(stateRef.current, { type: 'reading', file }, ENV));
    void (async () => {
      try {
        await (await reader()).read(file);
      } catch (e) {
        // Deleted meanwhile: the list says so, and no longer holds it.
        update(step(stateRef.current, { type: 'readFailed', file, note: listNote(e) }, ENV));
        await refresh();
      }
    })();
  }

  /** A row opens its results where they are in, and where its drive has got to where they aren't; one that wasn't sent or read goes again. */
  function openRow(file: string) {
    const drive = driveOf(localStorage, file);
    if (drive.state === 'in' && !drive.refused && !drive.unopened && keptResults(localStorage, file)) {
      markOpened(localStorage, file);
      update(step(stateRef.current, { type: 'openResults', file }, ENV));
      return look();
    }
    if (drive.refused || drive.unopened) setDrive(localStorage, file, { ...drive, refused: false, unopened: false });
    look();
    read(file);
  }

  async function deleteIt() {
    const file = stateRef.current.flow.deleting;
    if (!file) return;
    setBusy(true);
    try {
      await Recorder.deleteRecording({ file });
      update(step(stateRef.current, { type: 'deleted' }, ENV));
    } catch (e) {
      update(step(stateRef.current, { type: 'deleteRefused', note: listNote(e) }, ENV));
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  /** A page in the device's browser; with none to open it, `failed` is said under the link. */
  async function openPage(url: string, failed: 'browser' | 'steps') {
    const opened = await openOutside(url);
    update(step(stateRef.current, { type: 'failed', what: opened ? null : failed }, ENV));
  }

  async function reportIt(name: Reported) {
    setNoMail(!(await report(name)));
  }

  function act(t: Tap) {
    switch (t.type) {
      case 'save':
        return update(step(stateRef.current, t, ENV), 'save');
      case 'removeIt':
        return update(step(stateRef.current, t, ENV), 'remove');
      case 'openPrivacy':
        return void openPage(PRIVACY_URL, 'browser');
      case 'openSteps':
        return void openPage(STEPS_URL, 'steps');
      case 'listAgain':
        return void refresh();
      case 'report':
        return void reportIt(t.name);
      case 'startRecording':
        return void startRecording();
      case 'locationAgree':
        return void locationAgree();
      case 'openRow':
        return openRow(t.file);
      case 'stop':
        return void stop();
      case 'deleteIt':
        return void deleteIt();
      case 'toggleKeep':
        return toggleKeep();
      default:
        return update(step(stateRef.current, t, ENV));
    }
  }

  const { results: open, example: isExample } = state.flow;
  const way = list.find((r) => r.file === open)?.way?.state;
  // Why it wasn't sent or read, where it wasn't.
  const why = way === 'failed' ? 'ours' : way === 'open' ? 'open' : null;
  // `list` is here because it is drawn again whenever an answer comes in.
  const shown = useMemo<Shown | null>(
    () => (isExample ? EXAMPLE_RESULTS : why ? { unreadable: why } : open ? keptResults(localStorage, open) : null),
    [isExample, open, why, list],
  );
  const vehicleName = status?.recording ? (recordingNote(localStorage, status.file)?.vehicle ?? null) : null;
  // B58: the open drive's own vehicle, while it is still saved.
  const drivenOn = open ? (vehicleOf(recordingNote(localStorage, open), state.garage.vehicles)?.id ?? null) : null;
  return <Phone view={{ ...state, status, vehicleName, list, listFailed, noMail, folder, busy, results: shown, drivenOn, keep }} act={act} />;
}
