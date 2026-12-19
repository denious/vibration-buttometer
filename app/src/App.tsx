import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import type { DriveReading } from '@buttometer/format';
import { Recorder, type RecorderStatus, type RecordingEntry } from '@buttometer/recorder';

import example from '../../fixtures/answers/example.json';
import { reader } from './device.ts';
import { driveOf, keepDrivesFor, markOpened, setDrive } from './drives.ts';
import { ERRORS, type Reported } from './errors.ts';
import { codeOf, friendly, ownWords } from './faults.ts';
import { backAction, type Env, type Failed, FIRST, OPENING, type State, step } from './flow.ts';
import { allKept, firstLaunchDone, guideShown, keepResultsFor, keptResults, markFirstLaunch, markGuideShown } from './kept.ts';
import { openOutside, report } from './outside.ts';
import { Phone, type Tap } from './Phone.tsx';
import type { Shown } from './results.ts';
import { type ListRow, locationAsked } from './screen.ts';
import { keepOn, PRIVACY_URL, setKeep } from './sending.ts';
import { chosenVehicle, type Garage, keepNotesFor, loadGarage, noteRecording, recordingNote, saveGarage, startOptions } from './vehicles.ts';
import { isOver, type Live, wayOf } from './way.ts';

const ENV: Env = {
  /** A vehicle's id: unique on this device. */
  newId: () => `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  now: () => Date.now(),
};

/** How often the app, while it is in front, looks again after the drives that are on their way, ms. */
const LOOK_AGAIN_MS = 30_000;

/** B42: the example drive's answers, as the server gives them. */
const EXAMPLE_RESULTS = example.results as unknown as DriveReading;

/**
 * The recorder's list, each recording with the vehicle and start time noted at its Start. Every recording on the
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
  const [state, setState] = useState<State>(() => ({ flow: firstLaunchDone(localStorage) ? OPENING : FIRST, garage: loadGarage(localStorage) }));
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
    } catch (e) {
      console.error(e); // asked again at the next look
    }
    if (listed) void catchUp();
  }, [look, catchUp]);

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

  /** Agree: the device's own prompt, at the first launch, or at Start, where the answer decides whether it records (B44). */
  async function locationAgree() {
    if (stateRef.current.flow.screen === 'location') return record(stateRef.current.garage);
    setBusy(true);
    try {
      await Recorder.askLocation();
    } catch (e) {
      console.error(e);
    } finally {
      update(step(stateRef.current, { type: 'firstDone' }, ENV));
      setBusy(false);
    }
  }

  /** The sending page's Continue: the first launch is done, and never shows again. */
  function sendingDone() {
    markFirstLaunch(localStorage);
    update(step(stateRef.current, { type: 'sendingDone' }, ENV));
  }

  function toggleKeep() {
    const on = !keepOn(localStorage);
    setKeep(localStorage, on);
    setKeepShown(on);
  }

  /** Start in the pick: the guide the first time on this device (B18), recording at once after that. */
  async function startRecording() {
    const picked = step(stateRef.current, { type: 'startRecording', guide: !guideShown(localStorage) }, ENV);
    if (picked === stateRef.current || !chosenVehicle(picked.garage)) return; // a recording is always on a vehicle
    if (picked.flow.screen === 'guide') {
      update(picked);
      return markGuideShown(localStorage);
    }
    await begin(picked);
  }

  /** The guide's Start, at its end when opened from Start. */
  async function guideStart() {
    const next = step(stateRef.current, { type: 'guideStart' }, ENV);
    if (next !== stateRef.current) await begin(next);
  }

  /** The page that says why, where the device is about to ask for location; else the recording (B44). */
  async function begin(next: State) {
    setBusy(true);
    let asks = false;
    try {
      asks = locationAsked((await Recorder.checkPermissions()).location);
    } catch (e) {
      console.error(e); // Start asks, and says what came of it
    } finally {
      setBusy(false);
    }
    update(asks ? step(next, { type: 'locationFirst' }, ENV) : next);
    if (!asks) await record(next.garage);
  }

  async function record(garage: Garage) {
    const vehicle = chosenVehicle(garage);
    if (!vehicle) return;
    setBusy(true);
    try {
      const { file } = await Recorder.start(startOptions(garage));
      noteRecording(localStorage, file, vehicle.name, Date.now());
      update(step(stateRef.current, { type: 'started' }, ENV));
      await refresh();
    } catch (e) {
      if (codeOf(e) === 'ALREADY_RECORDING') {
        // The one that runs is what the screen shows then.
        update(step(stateRef.current, { type: 'started' }, ENV));
        await refresh();
      } else update(step(stateRef.current, { type: 'startRefused', message: ownWords(e) ?? ERRORS.start.text }, ENV));
    } finally {
      setBusy(false);
    }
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
        update(step(stateRef.current, { type: 'readFailed', file, message: friendly(e) }, ENV));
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
      update(step(stateRef.current, { type: 'deleteRefused', message: friendly(e) }, ENV));
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  async function openPrivacy() {
    const opened = await openOutside(PRIVACY_URL);
    update(step(stateRef.current, { type: 'failed', what: opened ? null : 'browser' }, ENV));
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
        return void openPrivacy();
      case 'listAgain':
        return void refresh();
      case 'report':
        return void reportIt(t.name);
      case 'startRecording':
        return void startRecording();
      case 'guideStart':
        return void guideStart();
      case 'locationAgree':
        return void locationAgree();
      case 'openRow':
        return openRow(t.file);
      case 'stop':
        return void stop();
      case 'deleteIt':
        return void deleteIt();
      case 'sendingDone':
        return sendingDone();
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
  return <Phone view={{ flow: state.flow, garage: state.garage, status, vehicleName, list, listFailed, noMail, folder, busy, results: shown, keep }} act={act} />;
}
