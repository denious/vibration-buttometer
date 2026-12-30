/**
 * The app's one screen, drawn from a view as the newest design round draws it (its Phone.dc.html): the first open and
 * the page to understand, Instructions, the page on location, Settings, the libraries and their licenses, the check
 * screen, the vehicles and their form, a drive on its way, the results as answers, an answer and its charts, and the
 * popups over them. It only draws: what it shows is decided in opening.ts, screen.ts, form.ts, way.ts, results.ts,
 * licenses.ts and sending.ts, how it moves in flow.ts, and the recorder's calls in App.tsx. The device's own prompt
 * and browser are the device's.
 */
import type { AnswerReading, DriveReading, SizeBoxes, Spot } from '@buttometer/format';
import type { RecorderStatus } from '@buttometer/recorder';
import { type CSSProperties, Fragment, type MouseEvent, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import { ERRORS, type Reported, startErrorText, SUPPORT_ADDRESS } from './errors.ts';
import { EXAMPLE_RESULTS } from './example.ts';
import type { Action, Flow, State } from './flow.ts';
import {
  asksAxle,
  asksCylinders,
  AXLE_OPTIONAL,
  axleLabel,
  beforeWheel,
  describe,
  DRIVES,
  type Field,
  MISSING_MARK,
  missingIn,
  NAME_EXAMPLE,
  PARTS,
  partsOf,
  type Place,
  POWERS,
  rearBoxes,
  SIZE_BOXES,
  SIZE_KINDS,
  vehicleLacks,
} from './form.ts';
import { breakAfterMarks, libraryLine, licenseParagraphs, LICENSES_TITLE, type Notices, opensScrolledTo, withAddress } from './licenses.ts';
import {
  DRIVE_FOR,
  DRIVE_LEAD,
  EXAMPLE_ROWS,
  FIRST_SCREENS,
  type FirstScreen,
  HANDS_OFF,
  LAST_TAP,
  LOCATION_REFUSALS,
  LOCATION_TIP,
  LOCATION_WORDS,
  NEEDS,
  NEVER_TOUCH,
  PARKED,
  STEPS_ADDRESS,
  STEPS_ELSEWHERE,
  UNDERSTAND_LINES,
  UNDERSTAND_REFUSAL,
  UNDERSTAND_TITLE,
  WHAT_IT_DOES,
  WHERE,
} from './opening.ts';
import {
  ANSWERS_LABEL,
  answerCauses,
  answerId,
  answerName,
  bandColor,
  carOf,
  chartModel,
  EFFORT_SIDES,
  FOR_ALL,
  forAllFour,
  notCheckedText,
  orderAnswers,
  ratioNote,
  ratioWay,
  type Shown,
  starMarks,
  starsLabel,
  VIEWS,
} from './results.ts';
import { keepLine } from './sending.ts';
import {
  canDelete,
  CHECK_BUTTON,
  checkHeading,
  checkLead,
  clock,
  endLine,
  EXAMPLE,
  gpsNow,
  lengthText,
  LIST_NOTES,
  type ListRow,
  listShows,
  liveWarnings,
  opensResults,
  pickFootRecords,
  pickLeadsTo,
  pickScrollsAsOne,
  recordingLabel,
  recordingTitle,
  refusalScroll,
  refusalScrolls,
  SPOT_ASKED,
  SPOTS,
  startedText,
  timeLine,
  timeShare,
} from './screen.ts';
import { byLastUse } from './vehicles.ts';
import { driveHeading, driveLine, driveMeanwhile, type Live, percentSent, rowState, unreadableText, unreadableTitle } from './way.ts';

/** The flow's state as it is, and what the recorder, the reader and the device say. */
export interface View extends State {
  flow: Flow;
  status: RecorderStatus | null;
  /** The vehicle the recording under way is on. */
  vehicleName: string | null;
  list: ListRow[];
  /** The drives couldn't be listed (B48). */
  listFailed?: boolean;
  /** False while the list isn't known yet: nothing is said of it then (B75). */
  listKnown: boolean;
  /** Nothing on the device opens Report it's message, so its address takes its place (B48). */
  noMail?: boolean;
  /** A recorder call under way: Start, Stop and Delete wait for it. */
  busy?: boolean;
  /** The open recording's results (design blocker B20), once read, or the example's (B42). */
  results?: Shown | null;
  /** The vehicle the open recording was made on, while it is still saved (B58). */
  drivenOn?: string | null;
  /** Whether each drive is kept once it is read (B39). */
  keep: boolean;
  /** The libraries in the app and their licenses' texts (B73). */
  notices: Notices;
  /**
   * The text size the design's options are drawn at. On the device it is left out: the web view already draws
   * the text at the system's text size, which is read off the page for what has to grow with it.
   */
  textScale?: number;
}

/** A tap: a move between screens (flow.ts), or one of the recorder's calls. */
export type Tap =
  | Action
  | { type: 'stop' }
  | { type: 'deleteIt' }
  | { type: 'locationAgree' }
  | { type: 'openRow'; file: string }
  | { type: 'toggleKeep' }
  | { type: 'openPrivacy' }
  | { type: 'openSteps' }
  | { type: 'listAgain' }
  | { type: 'report'; name: Reported };

// Each input has a name of its own as well as its label: the system's accessibility tree, which TalkBack and the
// device checks read, otherwise gets a radio or a switch with no name.

/** The text scale of a page that draws the app larger, in the fonts too; on a device the system has put its own in them already. */
function scaled(textScale: number | undefined, drawnAt = 1): CSSProperties {
  return { '--fs': String(textScale ?? 1), '--ts': String(textScale ?? drawnAt) } as CSSProperties;
}

export function Phone({ view: given, act }: { view: View; act: (t: Tap) => void }) {
  const { flow } = given;
  // How large the system draws the text, read off the page, since nothing else says it. A change of it opens the app afresh.
  const page = useRef<HTMLDivElement>(null);
  const [drawnAt, setDrawnAt] = useState(1);
  useLayoutEffect(() => {
    const body = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--text-body'));
    const drawn = parseFloat(getComputedStyle(page.current!).fontSize);
    if (body && drawn) setDrawnAt(drawn / body);
  }, []);
  const view: View = { ...given, textScale: given.textScale ?? drawnAt };
  // Each screen opens at its top, wherever the one before was scrolled to; the libraries, back from one, where they were left (B73).
  const { screen, page: nth } = flow;
  const was = useRef({ screen, nth });
  const listLeftAt = useRef(0);
  useLayoutEffect(() => {
    const from = was.current;
    if (from.screen === screen && from.nth === nth) return;
    was.current = { screen, nth };
    const top = opensScrolledTo(from.screen, screen, listLeftAt.current);
    // The app scrolls in its own frame (bars.css); a page that draws a screen for a check scrolls as a whole.
    page.current?.scrollTo(0, top);
    window.scrollTo(0, top);
  }, [screen, nth]);
  const openLibrary = (library: string) => {
    listLeftAt.current = page.current?.scrollTop || window.scrollY;
    act({ type: 'openLicense', library });
  };
  return (
    <div ref={page} className="phone" style={scaled(given.textScale, drawnAt)}>
      {flow.screen === 'first' && <FirstScreens view={view} act={act} />}
      {flow.screen === 'understand' && <UnderstandScreen view={view} act={act} />}
      {flow.screen === 'instructions' && <InstructionsScreen view={view} act={act} />}
      {flow.screen === 'location' && <LocationScreen view={view} act={act} />}
      {flow.screen === 'settings' && <SettingsScreen view={view} act={act} />}
      {flow.screen === 'licenses' && <LicensesScreen view={view} act={act} onOpen={openLibrary} />}
      {flow.screen === 'license' && <LicenseScreen view={view} act={act} />}
      {flow.screen === 'check' && <CheckScreen view={view} act={act} />}
      {flow.screen === 'vehicles' && <VehiclesScreen view={view} act={act} />}
      {flow.screen === 'form' && flow.form && <FormScreen view={view} act={act} />}
      {flow.screen === 'reading' && <ReadingScreen view={view} act={act} />}
      {flow.screen === 'results' && <ResultsScreen view={view} act={act} />}
      {flow.screen === 'answer' && <AnswerScreen view={view} act={act} />}
      {flow.sheet && <SheetOver view={view} act={act} />}
    </div>
  );
}

function Warning() {
  return (
    <svg className="mark" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l9.5 17h-19z" />
      <path d="M12 10v4.5M12 17.5v.01" />
    </svg>
  );
}

function Alert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="alert">
      <Warning />
      <span className="wrap">{children}</span>
    </p>
  );
}

/** B48: Report it, a message in the device's mail app; with no mail app, the address it would go to. */
function Report({ noMail, onReport }: { noMail?: boolean; onReport: () => void }) {
  const letter = (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18v12H3zM3 7l9 6 9-6" />
    </svg>
  );
  if (noMail) {
    return (
      <p role="status" className="link address">
        {letter}
        <span className="wrap">{SUPPORT_ADDRESS}</span>
      </p>
    );
  }
  return (
    <button type="button" className="link" onClick={onReport}>
      {letter}
      Report it
    </button>
  );
}

/** B48: in the place of a screen that failed to draw (ErrorBoundary.tsx). */
export function BrokenScreen({ recording, noMail, onReload, onReport, textScale }: { recording: boolean; noMail?: boolean; onReload: () => void; onReport: () => void; textScale?: number }) {
  return (
    <div className="phone" style={scaled(textScale)}>
      <main className="broken">
        <p className="first-app">Vibration Buttometer</p>
        <h1 role="alert" className="first-title">
          {ERRORS.screen.text}
        </h1>
        {recording && <p className="lead">{ERRORS.screen.recording}</p>}
        <button type="button" className="big start" onClick={onReload}>
          Reload
        </button>
        <Report noMail={noMail} onReport={onReport} />
      </main>
    </div>
  );
}

/** A line on the pale accent, with its icon: something to know, not a warning. */
function Note({ children }: { children: ReactNode }) {
  return (
    <p className="note">
      <Info />
      <span className="shrink">{children}</span>
    </p>
  );
}

function Info() {
  return (
    <svg className="mark" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 7.8v.01" />
    </svg>
  );
}

/** B42: every screen of the example says it is one. */
function ExampleNote({ view }: { view: View }) {
  return view.flow.example ? <Note>{EXAMPLE.note}</Note> : null;
}

function Chevron() {
  return (
    <svg style={{ stroke: 'var(--ink-faint)' }} width="20" height="20" viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="chevron">
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

function BackArrow() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}

function Plus() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function Bin({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
    </svg>
  );
}

/** When a recording started, and how long it ran behind a stopwatch once it has stopped. */
function When({ r, children }: { r: ListRow; children?: ReactNode }) {
  return (
    <WhenSaid started={startedText(r.startedAt)} length={lengthText(r)}>
      {children}
    </WhenSaid>
  );
}

function WhenSaid({ started, length, children }: { started: string | null; length: string | null; children?: ReactNode }) {
  return (
    <span className="rec-when">
      {started && <span>{started}</span>}
      {length && (
        <span className="rec-length">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="13" r="8" />
            <path d="M12 9v4l2.5 2M10 2h4" />
          </svg>
          {length}
        </span>
      )}
      {children}
    </span>
  );
}

function CheckScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const s = view.status;
  const recording = !!s?.recording;
  const shows = listShows(view.list, view.listKnown, !!view.listFailed);
  return (
    <>
      <header className="bar">
        <h1 className="app-title">Vibration Buttometer</h1>
        <div className="bar-actions">
          <button type="button" className="pill" onClick={() => act({ type: 'openVehicles' })}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 13l2-5.5A2 2 0 0 1 6.9 6h10.2a2 2 0 0 1 1.9 1.5L21 13v4a1 1 0 0 1-1 1h-1.5M3 13v4a1 1 0 0 0 1 1h1.5M3 13h18M8.5 18h7" />
              <circle cx="7" cy="18" r="1.6" />
              <circle cx="17" cy="18" r="1.6" />
            </svg>
            Vehicles
          </button>
          <button type="button" className="round" aria-label="Settings" onClick={() => act({ type: 'openSettings' })}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
            </svg>
          </button>
        </div>
      </header>

      <main className="cards">
        <section aria-labelledby="check" className="card check">
          <div className="heading-row">
            {recording && <span aria-hidden="true" className="dot" />}
            <h2 id="check" className={recording ? 'check-heading recording' : 'check-heading'}>
              {checkHeading(s)}
            </h2>
          </div>
          {checkLead(s) && <p className="lead">{checkLead(s)}</p>}
          {recording ? (
            <button type="button" className="big stop" onClick={() => act({ type: 'stop' })} disabled={view.busy}>
              <span aria-hidden="true" className="square" />
              Stop
            </button>
          ) : (
            <button type="button" className="big start" onClick={() => act({ type: 'start' })} disabled={view.busy}>
              {CHECK_BUTTON}
            </button>
          )}
          {recording && view.flow.failed === 'stop' && (
            <>
              <Alert>{ERRORS.stop.text}</Alert>
              <Report noMail={view.noMail} onReport={() => act({ type: 'report', name: 'stop' })} />
            </>
          )}
          {!recording && view.flow.notNow && <Alert>{LOCATION_REFUSALS.notNow}</Alert>}
          {!recording && (
            <button type="button" className="guide-link" onClick={() => act({ type: 'openInstructions' })}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5zM20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 1 1.5 1.5z" />
              </svg>
              Instructions
            </button>
          )}
          {!recording && (
            <button type="button" className="guide-link" onClick={() => act({ type: 'openExample' })}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z" />
              </svg>
              See an example result
            </button>
          )}

          {s && recording && (
            <div className="status">
              <dl className="readings">
                <div>
                  <dt>Vehicle</dt>
                  <dd className="wrap">{view.vehicleName}</dd>
                </div>
                <div>
                  <dt>Time</dt>
                  <dd className="time">
                    <span>{timeLine(s)}</span>
                    <span aria-hidden="true" className="bar-track">
                      <span className="bar-fill" style={{ width: timeShare(s) }} />
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>GPS</dt>
                  <dd>{gpsNow(s)}</dd>
                </div>
              </dl>
              {liveWarnings(s).map((w) => (
                <Alert key={w}>{w}</Alert>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="drives" aria-busy={shows === 'unknown'} className="card drives">
          <h2 id="drives" className="card-title">
            Drives
          </h2>
          {view.flow.listNote && <Alert>{LIST_NOTES[view.flow.listNote]}</Alert>}
          {view.listFailed && (
            <>
              <Alert>{ERRORS.list.text}</Alert>
              <button type="button" className="second" onClick={() => act({ type: 'listAgain' })}>
                Try again
              </button>
              <Report noMail={view.noMail} onReport={() => act({ type: 'report', name: 'list' })} />
            </>
          )}
          {/* The room of the words or the first row to come, so that nothing under the heading moves. */}
          {shows === 'unknown' && <div aria-hidden="true" className="list-unknown" />}
          {shows === 'none' && <p className="lead">No drives</p>}
          {view.list.filter((r) => !view.listFailed || r.recording).map((r) => {
            const end = endLine(r);
            return (
              <div key={r.file} className="row">
                <div className="row-top">
                  {opensResults(r) ? (
                    <button type="button" className="rec-open" onClick={() => act({ type: 'openRow', file: r.file })}>
                      <span className="rec-name">
                        <span className="rec-title wrap">{recordingTitle(r)}</span>
                        <When r={r} />
                        {end && !end.early && <span className="rec-plain">{end.text}</span>}
                        <RowState r={r} />
                      </span>
                      <Chevron />
                    </button>
                  ) : (
                    <div className="rec-name">
                      <span className="rec-title wrap">{recordingTitle(r)}</span>
                      <When r={r}>{r.recording && <span className="tag now">Recording now</span>}</When>
                    </div>
                  )}
                  {canDelete(r) && (
                    <button type="button" className="row-delete" aria-label={`Delete ${recordingLabel(r)}`} onClick={() => act({ type: 'askDelete', file: r.file })} disabled={view.busy}>
                      <Bin size={18} />
                      Delete
                    </button>
                  )}
                </div>
                {end?.early && (
                  <p className="alert small">
                    <Warning />
                    <span>{end.text}</span>
                  </p>
                )}
              </div>
            );
          })}
        </section>
      </main>
    </>
  );
}

/** B40: where a row's drive has got to, or why it wasn't read. */
function RowState({ r }: { r: ListRow }) {
  const said = rowState(r.way);
  if (!said) return null;
  return (
    <>
      <span className={`row-state ${said.tone}`}>{said.text}</span>
      {r.way?.state === 'sending' && (
        <span aria-hidden="true" className="bar-track row-bar">
          <span className="bar-fill" style={{ width: `${percentSent(r.way.share)}%` }} />
        </span>
      )}
    </>
  );
}

function VehiclesScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const vehicles = byLastUse(view.garage.vehicles);
  return (
    <>
      <header className="bar back-bar">
        <button type="button" className="round" aria-label="Back" onClick={() => act({ type: 'back' })}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <h1 className="screen-title">Vehicles</h1>
      </header>
      <main className="list">
        {vehicles.length === 0 && (
          <div className="card empty">
            <p className="empty-title">No vehicles</p>
            <p className="lead">Add the vehicle to test before recording a drive.</p>
          </div>
        )}
        {vehicles.map((v) => (
          <div key={v.id} className="vehicle">
            <button type="button" className="vehicle-edit" aria-label={`Edit ${v.name}`} onClick={() => act({ type: 'editVehicle', id: v.id })}>
              <span className="vehicle-text">
                <span className="vehicle-title wrap">{v.name}</span>
                <span className="vehicle-line wrap">{describe(v)}</span>
              </span>
              <Chevron />
            </button>
            <button type="button" className="vehicle-remove" aria-label={`Remove ${v.name}`} onClick={() => act({ type: 'askRemove', id: v.id })}>
              <Bin size={20} />
              Remove
            </button>
          </div>
        ))}
        <button type="button" className={vehicles.length === 0 ? 'add filled' : 'add'} onClick={() => act({ type: 'addVehicle' })}>
          <Plus />
          Add a vehicle
        </button>
      </main>
    </>
  );
}

/** The nearest box that scrolls the field: the design's frame on the check page, the page itself on the device. */
function scrollerOf(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY;
    if ((y === 'auto' || y === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement as HTMLElement;
}

/**
 * B15: the cursor into the refused field, then, once the keyboard has taken its place, one smooth scroll that puts
 * the field's label 16 px under the top of what shows, or as far as the form goes; a jump with reduced motion.
 */
function bringIntoView(uid: string, at: Place) {
  const input = document.getElementById(inputId(uid, at.field, at.box)) as HTMLInputElement | null;
  if (input && !input.disabled) input.focus({ preventScroll: true });
  // A choice has no cursor and no keyboard: one that is open from another field closes.
  else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  const box = document.querySelector<HTMLElement>(`[data-field="${uid}-${at.field}"]`);
  if (!box) return;
  const scroll = () => {
    const sc = scrollerOf(box);
    const page = sc === document.scrollingElement;
    const top = box.getBoundingClientRect().top - (page ? 0 : sc.getBoundingClientRect().top) + sc.scrollTop;
    const visible = page ? (window.visualViewport?.height ?? window.innerHeight) : sc.clientHeight;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sc.scrollTo({ top: refusalScroll(top, sc.scrollHeight, visible), behavior: reduced ? 'auto' : 'smooth' });
  };
  setTimeout(scroll, 80);
  // The device's keyboard resizes what shows as it opens: scroll again once it has.
  const vv = window.visualViewport;
  if (vv) {
    const again = () => scroll();
    vv.addEventListener('resize', again, { once: true });
    setTimeout(() => vv.removeEventListener('resize', again), 1000);
  }
}

const inputId = (uid: string, field: Field, box: number | null = null) => `${uid}-${field}${box == null ? '' : `-${box}`}`;

/**
 * B74: a tap on a vehicle or a place that is scrolled half out of view. Left to itself, the browser scrolls the list to
 * the radio button as it takes the focus, under the finger; here it takes the focus where it is, and is then tapped
 * itself.
 */
function tapInPlace(e: MouseEvent<HTMLLabelElement>) {
  const radio = e.currentTarget.querySelector('input')!;
  if (e.target === radio) return;
  e.preventDefault();
  radio.focus({ preventScroll: true });
  radio.click();
}

/** One of a few choices, side by side: a radio with a name of its own. */
function Tile({ name, label, said = label, on, bad, onPick, onTap }: { name: string; label: string; said?: string; on: boolean; bad?: boolean; onPick: () => void; onTap?: (e: MouseEvent<HTMLLabelElement>) => void }) {
  return (
    <label className={on ? 'tile on' : bad ? 'tile bad' : 'tile'} onClick={onTap}>
      <input type="radio" name={name} aria-label={said} checked={on} onChange={onPick} />
      <span>{label}</span>
    </label>
  );
}

/** A box to tick with its words beside it. */
function Tick({ label, on, closed, onTick }: { label: string; on: boolean; closed?: boolean; onTick: () => void }) {
  return (
    <label className={closed ? 'check-row closed' : 'check-row'}>
      <input type="checkbox" aria-label={label} checked={on} disabled={closed} onChange={onTick} />
      <span className="shrink">{label}</span>
    </label>
  );
}

function FieldError({ children }: { children: string }) {
  return (
    <p role="alert" className="field-error">
      {children}
    </p>
  );
}

/** B52, B53: the vehicle's form. Nothing on it comes or goes: a box that doesn't apply stands in its place, closed. */
function FormScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const form = view.flow.form!;
  const uid = useId();
  const a = form.answers;
  const lacking = missingIn(a);
  // What Save found missing stays marked until it is given.
  const missing = (f: Field) => form.missing.includes(f) && lacking.includes(f);
  const refused = (f: Field) => (form.error?.field === f ? form.error : null);
  // B15: a refused Save puts the cursor in the field to fix, so the keyboard opens, and brings the field into view.
  useEffect(() => {
    if (form.at) bringIntoView(uid, form.at);
  }, [form.at, uid]);
  // B48: a Save the device couldn't keep is said above Save, so the form goes to its end, where both show.
  const save = useRef<HTMLButtonElement>(null);
  const unsaved = view.flow.failed === 'save';
  useEffect(() => {
    if (!unsaved || !save.current) return;
    const s = scrollerOf(save.current);
    s.scrollTop = s.scrollHeight;
  }, [unsaved]);
  const required = (...fields: Field[]) => fields.some(missing) && <span className="required">{MISSING_MARK}</span>;
  const boxClass = (closed: boolean, bad: boolean) => `input${closed ? ' closed' : bad ? ' bad' : ''}`;
  /** A label at the left and its box at the right, or under it where the text is large. */
  const beside = (f: 'axle' | 'cylinders', label: string, closed: boolean, inputMode: 'decimal' | 'numeric', placeholder = '') => {
    const bad = missing(f) || !!refused(f);
    return (
      <div className={f === 'cylinders' ? 'field beside marks' : 'field beside'} data-field={`${uid}-${f}`}>
        <label htmlFor={inputId(uid, f)} className={closed ? 'field-label closed' : 'field-label'}>
          {label}
          {required(f)}
        </label>
        <input
          id={inputId(uid, f)}
          type="text"
          aria-label={label}
          autoComplete="off"
          inputMode={inputMode}
          placeholder={closed ? '' : placeholder}
          value={closed ? '' : a[f]}
          disabled={closed}
          onChange={(e) => act({ type: 'text', field: f, value: e.target.value })}
          aria-invalid={bad}
          className={boxClass(closed, bad)}
        />
        {refused(f) && <FieldError>{refused(f)!.message}</FieldError>}
      </div>
    );
  };
  const drive = (d: (typeof DRIVES)[number]) => (
    <Tile key={d.key} name={`${uid}-layout`} label={d.short} said={d.full} on={a.layout === d.key} bad={missing('layout')} onPick={() => act({ type: 'drive', layout: d.key })} />
  );
  const parts = partsOf(a);
  const kind = a.tire.kind;
  /** One end's size: three boxes with what the sidewall prints between them. The rear's are closed, on the front's numbers, until it has its own. */
  const size = (end: 'front' | 'rear', boxes: SizeBoxes) => {
    const f: Field = end === 'front' ? 'tire' : 'tireRear';
    const whose = end === 'front' ? 'Front' : 'Rear';
    const closed = end === 'rear' && !a.tire.two;
    return (
      <div data-field={`${uid}-${f}`} role="group" aria-label={`${whose} tire size`} className={closed ? 'size closed' : 'size'}>
        <span className="size-end">{whose}</span>
        <div className="size-boxes">
          {SIZE_BOXES[kind].map((b, i) => {
            const bad = !closed && (refused(f)?.box === i || missing(f));
            return (
              <Fragment key={b.label}>
                <input
                  id={inputId(uid, f, i)}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-label={`${whose}: ${b.label}`}
                  value={boxes[i]}
                  disabled={closed}
                  onChange={(e) => act({ type: 'tireBox', end, box: i, value: e.target.value })}
                  aria-invalid={bad}
                  className={boxClass(closed, bad)}
                />
                {b.after && (
                  <span aria-hidden="true" className="size-after">
                    {b.after === 'R' ? beforeWheel(a.layout) : b.after}
                  </span>
                )}
              </Fragment>
            );
          })}
        </div>
        {!closed && refused(f) && <FieldError>{refused(f)!.message}</FieldError>}
      </div>
    );
  };
  return (
    <>
      <header className="bar back-bar">
        <button type="button" className="round" aria-label="Cancel" onClick={() => act({ type: 'cancelForm' })}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <h1 className="screen-title">{form.mode === 'edit' ? 'Edit the vehicle' : 'Add a vehicle'}</h1>
      </header>
      <main className="form">
        <div className="field" data-field={`${uid}-name`}>
          <label htmlFor={inputId(uid, 'name')} className="field-label">
            Name
            {required('name')}
          </label>
          <input
            id={inputId(uid, 'name')}
            type="text"
            aria-label="Name"
            autoComplete="off"
            placeholder={NAME_EXAMPLE}
            value={a.name}
            onChange={(e) => act({ type: 'text', field: 'name', value: e.target.value })}
            aria-invalid={missing('name') || !!refused('name')}
            className={boxClass(false, missing('name') || !!refused('name'))}
          />
          {refused('name') && <FieldError>{refused('name')!.message}</FieldError>}
        </div>
        <fieldset className="choices" data-field={`${uid}-layout`} aria-invalid={missing('layout')}>
          <legend className="field-label">
            <span>
              Drive
              {required('layout')}
            </span>
          </legend>
          <div className="tiles four">{DRIVES.slice(0, 4).map(drive)}</div>
          {DRIVES.slice(4).map(drive)}
        </fieldset>
        <div className="field beside marks" data-field={`${uid}-power`} role="radiogroup" aria-labelledby={`${uid}-power`} aria-invalid={missing('power')}>
          <span id={`${uid}-power`} className="field-label">
            Power
            {required('power')}
          </span>
          <div className="powers">
            {POWERS.map((p) => (
              <Tile key={p.key} name={`${uid}-power-of`} label={p.label} on={a.power === p.key} bad={missing('power')} onPick={() => act({ type: 'power', power: p.key })} />
            ))}
          </div>
        </div>
        <fieldset aria-label="Vehicle parts" className="parts">
          {PARTS.map((p) => (
            <Tick key={p.key} label={p.label} on={parts[p.key].on} closed={!parts[p.key].open} onTick={() => act({ type: 'part', part: p.key, on: !parts[p.key].on })} />
          ))}
        </fieldset>
        {beside('axle', axleLabel(a), !asksAxle(a), 'decimal', AXLE_OPTIONAL)}
        {beside('cylinders', 'Cylinders', !asksCylinders(a), 'numeric')}
        <div role="group" aria-labelledby={`${uid}-size`} className="field">
          <span id={`${uid}-size`} className="field-label">
            Tire size
            {required('tire', 'tireRear')}
          </span>
          <div role="radiogroup" aria-label="Tire size units" className="tiles two kinds">
            {SIZE_KINDS.map((k) => (
              <Tile key={k.key} name={`${uid}-kind`} label={k.label} said={k.full} on={kind === k.key} onPick={() => act({ type: 'tireKind', kind: k.key })} />
            ))}
          </div>
          {size('front', a.tire[kind].front)}
          {size('rear', rearBoxes(a.tire))}
          <Tick label="A different size at the rear" on={a.tire.two} onTick={() => act({ type: 'twoSizes', on: !a.tire.two })} />
        </div>
        {unsaved && <Alert>{ERRORS.save.text}</Alert>}
        <button ref={save} type="button" className="save" onClick={() => act({ type: 'save' })}>
          Save
        </button>
        {form.mode === 'edit' && form.id && (
          <button type="button" className="remove" onClick={() => act({ type: 'askRemove', id: form.id! })}>
            Remove this vehicle
          </button>
        )}
      </main>
    </>
  );
}

/** B50: a part of the steps under its number. */
function Numbered({ uid, n, title, as: Heading = 'h2', children }: { uid: string; n: number; title: string; as?: 'h2' | 'h3'; children: ReactNode }) {
  const id = `${uid}-step-${n}`;
  return (
    <section aria-labelledby={id} className={Heading === 'h2' ? 'card steps' : 'ready-part'}>
      <Heading id={id} className="numbered">
        <span aria-hidden="true" className="num">
          {n}
        </span>
        {title}
      </Heading>
      {children}
    </section>
  );
}

function Dots({ items }: { items: readonly { text: string; note?: string }[] }) {
  return (
    <ul className="dots">
      {items.map((it) => (
        <li key={it.text}>
          <span aria-hidden="true" className="dot-mark" />
          <span className="shrink">
            {it.text}
            {it.note && <span className="dot-note">{it.note}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
const lines = (texts: readonly string[]) => texts.map((text) => ({ text }));

/** An arrow out of a box: what opens outside the app. */
function Outside() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </svg>
  );
}

/** B69: the web page's address, to open here or to type on another device: broken only at its dots and its slash. */
function StepsElsewhere({ view, act }: { view: View; act: (t: Tap) => void }) {
  const failed = view.flow.failed === 'steps';
  // What is said under the link comes into view, on the page or in the popup, by the least that shows it whole.
  const said = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (failed) said.current?.scrollIntoView?.({ block: 'nearest' });
  }, [failed]);
  return (
    <>
      <p className="lead">{STEPS_ELSEWHERE}</p>
      <button type="button" role="link" className="example-link out" onClick={() => act({ type: 'openSteps' })}>
        <span className="shrink">
          <Pieces of={STEPS_ADDRESS} />
        </span>
        <Outside />
      </button>
      {failed && (
        <div ref={said}>
          <Alert>{ERRORS.browser.steps}</Alert>
        </div>
      )}
    </>
  );
}

/** B50: the steps for the spot picked, right before the recording. */
function ReadySteps({ view, act, uid, spot }: { view: View; act: (t: Tap) => void; uid: string; spot: Spot }) {
  return (
    <>
      <Numbered uid={uid} n={1} title="Set up" as="h3">
        <p>Tools:</p>
        <Dots items={lines(NEEDS[spot])} />
        <p>{WHERE}</p>
      </Numbered>
      <Numbered uid={uid} n={2} title="Drive" as="h3">
        <p>{DRIVE_LEAD}</p>
        <Dots items={lines(DRIVE_FOR)} />
        <p className="strong">{NEVER_TOUCH}</p>
      </Numbered>
      <Numbered uid={uid} n={3} title="Parked" as="h3">
        <p>{PARKED}</p>
      </Numbered>
      <div className="ready-elsewhere">
        <StepsElsewhere view={view} act={act} />
      </div>
    </>
  );
}

/** B50: why the last tap on Start recording didn't start one. */
function Refusal({ view, act }: { view: View; act: (t: Tap) => void }) {
  const why = view.flow.startError;
  return (
    <>
      {why && <Alert>{startErrorText(why)}</Alert>}
      {why === 'start' && <Report noMail={view.noMail} onReport={() => act({ type: 'report', name: 'start' })} />}
    </>
  );
}

/** B77: the same at the largest text, at the end of what scrolls. Each tap clears it before it says why again, so it comes into view each time. */
function RefusalInside({ view, act }: { view: View; act: (t: Tap) => void }) {
  const said = useRef<HTMLDivElement>(null);
  const shows = refusalScrolls(view.textScale ?? 1) && !!view.flow.startError;
  useEffect(() => {
    if (shows) said.current?.scrollIntoView?.({ block: 'nearest' });
  }, [shows]);
  if (!shows) return null;
  return (
    <div ref={said} className="refusal">
      <Refusal view={view} act={act} />
    </div>
  );
}

/**
 * B50: Start recording, under what has to be known right before it, and over it why the last tap didn't start one.
 * B74: with `goesOn`, Next stands in its place and the line's room is empty: the vehicle picked lacks something, and
 * the foot is as tall as for one that doesn't.
 */
function StartRecording({ view, act, uid, back, goesOn }: { view: View; act: (t: Tap) => void; uid: string; back: { word: string; tap: Tap }; goesOn?: boolean }) {
  return (
    <div className="sheet-foot">
      {!refusalScrolls(view.textScale ?? 1) && <Refusal view={view} act={act} />}
      <div className="last-tap">
        <p id={`${uid}-last`} className={goesOn ? 'room' : undefined}>
          {LAST_TAP}
        </p>
        {goesOn ? (
          <button type="button" className="big start" onClick={() => act({ type: 'pickNext' })} disabled={view.busy || !view.flow.pickSpot}>
            Next
          </button>
        ) : (
          <button type="button" className="big start" aria-describedby={`${uid}-last`} onClick={() => act({ type: 'startRecording' })} disabled={view.busy || !view.flow.pickSpot}>
            Start recording
          </button>
        )}
      </div>
      <button type="button" className="sheet-cancel" onClick={() => act(back.tap)}>
        {back.word}
      </button>
    </div>
  );
}

function SheetOver({ view, act }: { view: View; act: (t: Tap) => void }) {
  const { flow, garage } = view;
  const uid = useId();
  const vehicles = byLastUse(garage.vehicles);
  const removing = garage.vehicles.find((v) => v.id === flow.removingId);
  const deleting = view.list.find((r) => r.file === flow.deleting);
  const picked = garage.vehicles.find((v) => v.id === flow.pickId);
  // B50: the pick ends on Start recording itself where nothing more comes before the recording. B74: its foot has the same room whichever vehicle is picked.
  const records = pickLeadsTo(view.allowed, view.getReady, !!picked && vehicleLacks(picked)) === 'record';
  const footRecords = flow.sheet === 'pick' && pickFootRecords(view.allowed, view.getReady);
  const asOne = pickScrollsAsOne(footRecords, view.textScale ?? 1);
  return (
    <div className="scrim">
      <div role="dialog" aria-modal="true" aria-labelledby={`${uid}-title`} className={`sheet${flow.sheet === 'pick' || flow.sheet === 'ready' ? ' on-the-way' : ''}${asOne ? ' as-one' : ''}`}>
        <span aria-hidden="true" className="grip" />
        {flow.sheet === 'ready' && (
          <>
            <h2 id={`${uid}-title`} className="sheet-title">
              Get ready
            </h2>
            <div className="between ready">
              <ReadySteps view={view} act={act} uid={uid} spot={flow.pickSpot ?? 'rail'} />
              <Tick label="Don’t show again" on={!view.getReady} onTick={() => act({ type: 'toggleGetReady' })} />
              <RefusalInside view={view} act={act} />
            </div>
            <StartRecording view={view} act={act} uid={uid} back={{ word: 'Back', tap: { type: 'readyBack' } }} />
          </>
        )}
        {flow.sheet === 'pick' && (
          <>
            <h2 id={`${uid}-title`} className="sheet-title">
              Choose the vehicle
            </h2>
            <div className="between">
              <div className="sheet-body">
                {vehicles.length > 0 && (
                  <div role="radiogroup" aria-labelledby={`${uid}-title`} className="picks">
                    {vehicles.map((v) => (
                      <label key={v.id} className={flow.pickId === v.id ? 'pick on' : 'pick'} onClick={tapInPlace}>
                        <input type="radio" name={`${uid}-pick`} aria-label={v.name} checked={flow.pickId === v.id} onChange={() => act({ type: 'pick', id: v.id })} />
                        <span className="pick-text">
                          <span className="pick-name wrap">{v.name}</span>
                          {describe(v) && <span className="pick-line wrap">{describe(v)}</span>}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
                <button type="button" className="link" onClick={() => act({ type: 'addFromPick' })}>
                  <Plus />
                  Add a vehicle
                </button>
              </div>
              <fieldset className="spot">
                <legend className="spot-title">Choose where the device goes</legend>
                <div className="tiles three">
                  {SPOTS.map((s) => (
                    <Tile key={s.key} name={`${uid}-spot`} label={s.label} on={flow.pickSpot === s.key} onPick={() => act({ type: 'pickSpot', spot: s.key })} onTap={tapInPlace} />
                  ))}
                </div>
                <p className="lead">{SPOT_ASKED}</p>
              </fieldset>
              <RefusalInside view={view} act={act} />
            </div>
            {footRecords ? (
              <StartRecording view={view} act={act} uid={uid} goesOn={!records} back={{ word: 'Cancel', tap: { type: 'cancelSheet' } }} />
            ) : (
              <>
                <button type="button" className="sheet-go" onClick={() => act({ type: 'pickNext' })} disabled={view.busy || !flow.pickSpot}>
                  Next
                </button>
                <button type="button" className="sheet-cancel" onClick={() => act({ type: 'cancelSheet' })}>
                  Cancel
                </button>
              </>
            )}
          </>
        )}
        {flow.sheet === 'delete' && (
          <>
            <h2 id={`${uid}-title`} className="sheet-title">
              Delete this drive?
            </h2>
            <div className="sheet-body roomy">
              <div className="deleting">
                <span className="deleting-title wrap">{deleting ? recordingTitle(deleting) : ''}</span>
                {deleting && <When r={deleting} />}
              </div>
              {/* B38: delete is delete; the sheet says nothing of copies. */}
              <p className="lead">The drive is permanently deleted from this device.</p>
            </div>
            <button type="button" className="danger" onClick={() => act({ type: 'deleteIt' })} disabled={view.busy}>
              Delete it
            </button>
            <button type="button" className="keep" onClick={() => act({ type: 'cancelSheet' })}>
              Keep it
            </button>
          </>
        )}
        {flow.sheet === 'remove' && (
          <>
            {/* A long name scrolls here, and the buttons stay. */}
            <div className="sheet-body wide">
              <h2 id={`${uid}-title`} className="sheet-title wrap">
                Remove {removing?.name ?? ''}?
              </h2>
              <p className="lead">The vehicle’s details are deleted from this device. Existing drives keep them.</p>
            </div>
            {flow.failed === 'remove' && <Alert>{ERRORS.save.remove}</Alert>}
            <button type="button" className="danger" onClick={() => act({ type: 'removeIt' })}>
              Remove it
            </button>
            <button type="button" className="keep" onClick={() => act({ type: 'cancelSheet' })}>
              Keep it
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** The example's worst answers in stars, as a picture: on the last of the first screens and on Instructions. */
function ExampleRows() {
  const car = carOf(EXAMPLE_RESULTS);
  const rows = orderAnswers(EXAMPLE_RESULTS.answers).slice(0, EXAMPLE_ROWS);
  return (
    <div role="img" aria-label={`${rows.map((a) => `${answerName(a, car)}, ${starsLabel(a.stars)}`).join('. ')}.`} className="example-rows">
      {rows.map((a) => (
        <div key={answerId(a)}>
          <span className="strong">{answerName(a, car)}</span>
          <Stars stars={a.stars ?? 0} size={18} />
        </div>
      ))}
    </div>
  );
}

function ExampleLink({ act }: { act: (t: Tap) => void }) {
  return (
    <button type="button" className="example-link" onClick={() => act({ type: 'openExample' })}>
      See an example result
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="chevron">
        <path d="M9 5l7 7-7 7" />
      </svg>
    </button>
  );
}

/** B49: the six screens of the first open. */
function FirstScreens({ view, act }: { view: View; act: (t: Tap) => void }) {
  const { page } = view.flow;
  const here: FirstScreen = FIRST_SCREENS[page - 1];
  return (
    <main className="first six">
      <div className="six-top">
        <div className="six-count">
          <p>
            {page} of {FIRST_SCREENS.length}
          </p>
          <button type="button" className="skip" onClick={() => act({ type: 'firstSkip' })}>
            Skip
          </button>
        </div>
        <div aria-hidden="true" className="six-marks">
          {FIRST_SCREENS.map((s, i) => (
            <span key={s.title} className={i < page ? 'on' : undefined} />
          ))}
        </div>
      </div>
      <h1 className="six-title">{here.title}</h1>
      {here.words?.map((w) => (
        <p key={w}>{w}</p>
      ))}
      {here.items && (
        <div className="six-items">
          {here.itemsLead && <p className="lead">{here.itemsLead}</p>}
          <ul>
            {here.items.map((it) => (
              <li key={it.text}>
                <span aria-hidden="true" className="six-dot" />
                <span>
                  <span>{it.text}</span>
                  {it.note && <span className="six-note">{it.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {here.rows && (
        <section aria-label="Example results" className="card six-example">
          <ExampleRows />
          <ExampleLink act={act} />
        </section>
      )}
      <div className="grow" />
      <div className="back-and-on">
        {page > 1 && (
          <button type="button" className="second" onClick={() => act({ type: 'firstBack' })}>
            Back
          </button>
        )}
        <button type="button" className="big start" onClick={() => act({ type: 'firstNext' })}>
          Next
        </button>
      </div>
    </main>
  );
}

/** B57: the page to understand, which nothing leads around. */
function UnderstandScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const { ticked, refused, alone } = view.flow.understand;
  const box = useRef<HTMLInputElement>(null);
  const done = () => {
    act({ type: 'understandDone' });
    // Refused, the cursor goes to the box, as a refused Save's does (B15).
    if (!ticked) box.current?.focus();
  };
  return (
    <main className="first understand">
      <p className="first-app">Vibration Buttometer</p>
      <h1 className="first-title">{UNDERSTAND_TITLE}</h1>
      {UNDERSTAND_LINES.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <div className="grow" />
      <div className="understand-tick">
        <label className={refused ? 'bad' : undefined}>
          <input ref={box} type="checkbox" aria-label="I understand" checked={ticked} aria-invalid={refused} onChange={() => act({ type: 'understandTick' })} />
          <span className="shrink">I understand</span>
        </label>
        {refused && <FieldError>{UNDERSTAND_REFUSAL}</FieldError>}
      </div>
      <div className="back-and-on">
        {!alone && (
          <button type="button" className="second" onClick={() => act({ type: 'understandBack' })}>
            Back
          </button>
        )}
        <button type="button" className="big start" onClick={done}>
          Continue
        </button>
      </div>
    </main>
  );
}

/** B49, B50: what the first screens say, for good, with the steps in full where the fourth and the fifth stand. */
function InstructionsScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const uid = useId();
  const looks = FIRST_SCREENS[FIRST_SCREENS.length - 1];
  return (
    <>
      <header className="bar back-bar">
        <button type="button" className="round" aria-label="Back" onClick={() => act({ type: 'back' })}>
          <BackArrow />
        </button>
        <h1 className="screen-title">Instructions</h1>
      </header>
      <main className="cards">
        {FIRST_SCREENS.slice(0, 3).map((s, i) => {
          const title = i ? s.title : WHAT_IT_DOES;
          return (
            <section key={title} aria-label={title} className="card steps">
              <h2 className="screen-title">{title}</h2>
              {s.words && <p>{s.words[0]}</p>}
              {s.items && <Dots items={s.items} />}
            </section>
          );
        })}
        <Numbered uid={uid} n={1} title="Set up">
          <div className="steps-part">
            <h3>Tools</h3>
            <Dots items={lines(NEEDS.all)} />
          </div>
          <div className="steps-part">
            <h3>Where the device goes</h3>
            <p>{WHERE}</p>
          </div>
          <p>{HANDS_OFF}</p>
        </Numbered>
        <Numbered uid={uid} n={2} title="Drive">
          <p>{DRIVE_LEAD}</p>
          <Dots items={lines(DRIVE_FOR)} />
          <p className="strong">{NEVER_TOUCH}</p>
        </Numbered>
        <Numbered uid={uid} n={3} title="Parked">
          <p>{PARKED}</p>
        </Numbered>
        <section aria-label="The steps on another device" className="card steps away">
          <StepsElsewhere view={view} act={act} />
        </section>
        <section aria-labelledby={`${uid}-looks`} className="card steps looks">
          <h2 id={`${uid}-looks`} className="screen-title">
            {looks.title}
          </h2>
          <p>{looks.words![0]}</p>
          <ExampleRows />
          <ExampleLink act={act} />
        </section>
        <section aria-labelledby={`${uid}-yours`} className="card steps">
          <h2 id={`${uid}-yours`} className="screen-title">
            {UNDERSTAND_TITLE}
          </h2>
          {UNDERSTAND_LINES.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>
      </main>
    </>
  );
}

/** B44, B49: why the app asks for location, right before every time the device's own prompt comes up; after a refusal there, what to do. */
function LocationScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const refused = view.flow.locationError;
  return (
    <main className="first location">
      <span aria-hidden="true" className="ask-icon">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11z" />
          <circle cx="12" cy="10" r="2.4" />
        </svg>
      </span>
      <h1 className="first-title">Location access is required</h1>
      <div className="location-words">
        {LOCATION_WORDS.map((words) => (
          <p key={words}>{words}</p>
        ))}
      </div>
      <div className="grow" />
      {refused ? <Alert>{LOCATION_REFUSALS[refused]}</Alert> : <Note>{LOCATION_TIP}</Note>}
      <div className="two-ways">
        <button type="button" className="big start" onClick={() => act({ type: 'locationAgree' })} disabled={view.busy}>
          Agree
        </button>
        <button type="button" className="second" onClick={() => act({ type: 'locationNotNow' })} disabled={view.busy}>
          Not now
        </button>
      </div>
    </main>
  );
}

/** A text in the pieces it may break between (B73, B76). */
function Pieces({ of }: { of: readonly string[] }) {
  return of.map((piece, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {piece}
    </Fragment>
  ));
}

const POLICY_REFUSED = withAddress(ERRORS.browser.text);

/** B43: the privacy policy, in the device's own browser; the app stays as it was. B76: where none opens, its address is on a line of its own where it fits whole. */
function PrivacyLink({ view, act }: { view: View; act: (t: Tap) => void }) {
  return (
    <>
      <button type="button" role="link" className="link out" onClick={() => act({ type: 'openPrivacy' })}>
        Privacy policy
        <Outside />
      </button>
      {view.flow.failed === 'browser' && (
        <p role="alert" className="alert">
          <Warning />
          <span className="shrink">
            {POLICY_REFUSED.words}
            <span className="whole">
              <Pieces of={POLICY_REFUSED.address} />
            </span>
          </span>
        </p>
      )}
    </>
  );
}

function Switch({ label, on, onTurn }: { label: string; on: boolean; onTurn: () => void }) {
  return (
    <label className="switch-row">
      <span className="switch-name">{label}</span>
      <input type="checkbox" role="switch" aria-label={label} checked={on} onChange={onTurn} />
      <span aria-hidden="true" className={on ? 'switch on' : 'switch'}>
        <span />
      </span>
    </label>
  );
}

/** B39, B43, B49, B73: Settings: the two switches, the way to the privacy policy, and the way to the licenses. */
function SettingsScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  return (
    <>
      <header className="bar back-bar">
        <button type="button" className="round" aria-label="Back" onClick={() => act({ type: 'back' })}>
          <BackArrow />
        </button>
        <h1 className="screen-title">Settings</h1>
      </header>
      <main className="cards">
        <section aria-label="Get ready" className="card send">
          <Switch label="Get ready before each recording" on={view.getReady} onTurn={() => act({ type: 'toggleGetReady' })} />
        </section>
        <section aria-label="Keep each drive" className="card send">
          <Switch label="Keep each drive" on={view.keep} onTurn={() => act({ type: 'toggleKeep' })} />
          <p className="lead">{keepLine(view.keep)}</p>
        </section>
        <PrivacyLink view={view} act={act} />
        <button type="button" className="link in" onClick={() => act({ type: 'openLicenses' })}>
          {LICENSES_TITLE}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="chevron">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </main>
    </>
  );
}

/** B73: the libraries in the app, each opening its license. */
function LicensesScreen({ view, act, onOpen }: { view: View; act: (t: Tap) => void; onOpen: (library: string) => void }) {
  return (
    <>
      <header className="bar back-bar">
        <button type="button" className="round" aria-label="Back" onClick={() => act({ type: 'back' })}>
          <BackArrow />
        </button>
        <h1 className="screen-title shrink">{LICENSES_TITLE}</h1>
      </header>
      <main className="cards">
        <section aria-label="The libraries in the app" className="card libraries">
          {view.notices.libraries.map((x) => (
            <button key={x.name} type="button" className="library" aria-label={`${x.name}, ${libraryLine(x)}`} onClick={() => onOpen(x.name)}>
              <span className="library-text">
                <span className="library-name wrap">
                  <Pieces of={breakAfterMarks(x.name)} />
                </span>
                <span className="library-line wrap">{libraryLine(x)}</span>
              </span>
              <Chevron />
            </button>
          ))}
        </section>
      </main>
    </>
  );
}

/** B73: a library's copyright lines and its license, whole. */
function LicenseScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const library = view.notices.libraries.find((x) => x.name === view.flow.library);
  if (!library) return null;
  return (
    <>
      <header className="bar back-bar">
        <button type="button" className="round" aria-label="Back" onClick={() => act({ type: 'back' })}>
          <BackArrow />
        </button>
        <h1 className="screen-title shrink wrap">
          <Pieces of={breakAfterMarks(library.name)} />
        </h1>
      </header>
      <main className="cards">
        <section aria-label="The library" className="card notice">
          <p className="lead">{libraryLine(library)}</p>
          <p>{library.notice}</p>
        </section>
        <section aria-label="Its license" className="card license">
          {licenseParagraphs(view.notices.licenses[library.license] ?? '').map((text, i) => (
            <p key={i}>{text}</p>
          ))}
        </section>
      </main>
    </>
  );
}

/** The drive whose results are open or being read. */
function shownRow(view: View): ListRow | undefined {
  return view.list.find((r) => r.file === view.flow.results);
}

/** The drive whose results are open or on their way; the example's has no date. */
function DriveCard({ view }: { view: View }) {
  const r = shownRow(view);
  const seconds = view.results && !('unreadable' in view.results) ? view.results.seconds : 0;
  if (!view.flow.example && !r) return null;
  return (
    <section aria-label="The drive" className="card drive">
      <span className="rec-title wrap">{view.flow.example ? EXAMPLE.title : recordingTitle(r!)}</span>
      {view.flow.example ? <WhenSaid started={null} length={clock(seconds)} /> : <When r={r!} />}
    </section>
  );
}

/** B40: the picture beside each state; the reading has the turning ring instead. */
const WAY_ICONS: Partial<Record<Live['state'], string>> = {
  sending: 'M12 19V6M6 11.5L12 5.5l6 6',
  still: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2',
  waiting: 'M4 4l16 16M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.7M2 8.8a15 15 0 0 1 4.2-2.6M10.7 5.1A15 15 0 0 1 22 8.8M16.9 11.4A10 10 0 0 1 19 12.9M12 20v.01',
  'too-old': 'M12 4v11M6.5 9.8L12 15.3l5.5-5.5M5 20h14',
};

/** B40: a drive on its way after Stop, and what can be done meanwhile. Its results take the cards' place once they are in. */
function ReadingScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const uid = useId();
  const way = shownRow(view)?.way;
  const now: Live = !way || way.state === 'in' || way.state === 'failed' || way.state === 'open' ? { state: 'reading' } : way;
  const icon = WAY_ICONS[now.state];
  return (
    <>
      <header className="bar back-bar">
        <button type="button" className="round" aria-label="Back" onClick={() => act({ type: 'back' })}>
          <BackArrow />
        </button>
        <h1 className="screen-title">Results</h1>
      </header>
      <main className="cards">
        <DriveCard view={view} />
        <section aria-labelledby={`${uid}-way`} aria-busy={now.state === 'sending' || now.state === 'reading'} className="card">
          <div className="way-head">
            {now.state === 'reading' && <span className="spin" aria-hidden="true" />}
            {icon && (
              <span aria-hidden="true" className="ask-icon">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={icon} />
                </svg>
              </span>
            )}
            <h2 id={`${uid}-way`} role="status" className="check-heading way-heading">
              {driveHeading(now.state)}
            </h2>
          </div>
          {now.state === 'sending' && (
            <div className="time">
              <span className="strong">{percentSent(now.share)}% sent</span>
              <span role="progressbar" aria-label="Sent" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentSent(now.share)} className="bar-track">
                <span className="bar-fill" style={{ width: `${percentSent(now.share)}%` }} />
              </span>
            </div>
          )}
          <p className="lead">{driveLine(now.state, now.state === 'waiting' && now.busy)}</p>
        </section>
        <section aria-label="While you wait" className="card meanwhile">
          <p className="lead">{driveMeanwhile(now.state)}</p>
          <button type="button" className="second" onClick={() => act({ type: 'back' })}>
            Back to Drives
          </button>
        </section>
      </main>
    </>
  );
}

function Star({ on, size }: { on: boolean; size: number }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" strokeWidth="1.6" strokeLinejoin="round" className={on ? 'star on' : 'star'} style={{ width: `calc(${size}px * var(--ts))`, height: `calc(${size}px * var(--ts))` }}>
      <path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z" />
    </svg>
  );
}

/** A star rating on its band's pale color; the stars carry it, never the color alone. */
function Stars({ stars, size, label }: { stars: number; size: number; label?: string }) {
  return (
    <span className="stars" role={label ? 'img' : undefined} aria-label={label} style={{ background: bandColor(stars) }}>
      {starMarks(stars).map((on, i) => (
        <Star key={i} on={on} size={size} />
      ))}
    </span>
  );
}

/** The open drive once it is read, and not where there is a reason it can't be. */
function driveRead(view: View): DriveReading | null {
  return view.results && !('unreadable' in view.results) ? view.results : null;
}

/** B34: a drive's results as answers, worst first, or why there are none. Nothing here hands out the recording (B47). */
function ResultsScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const uid = useId();
  const rd = view.results;
  const read = driveRead(view);
  const answers = read ? orderAnswers(read.answers) : [];
  return (
    <>
      <header className="bar back-bar of-results">
        <button type="button" className="round" aria-label="Back" onClick={() => act({ type: 'back' })}>
          <BackArrow />
        </button>
        <h1 className="screen-title">Results</h1>
      </header>
      <main className="cards">
        <ExampleNote view={view} />
        <DriveCard view={view} />
        {rd && 'unreadable' in rd && (
          <section aria-labelledby={`${uid}-unread`} className="card unread">
            <h2 id={`${uid}-unread`} className="screen-title">
              {unreadableTitle(rd.unreadable)}
            </h2>
            <p className="lead">{unreadableText(rd.unreadable)}</p>
            {rd.unreadable === 'open' && <Report noMail={view.noMail} onReport={() => act({ type: 'report', name: 'open' })} />}
          </section>
        )}
        {read && answers.length > 0 && (
          <section aria-label={ANSWERS_LABEL} className="card answers">
            {answers.map((a) => {
              const name = answerName(a, carOf(read));
              const forAll = forAllFour(a, read) && FOR_ALL.row;
              return (
                <button key={answerId(a)} type="button" className="answer-row" aria-label={[name, forAll, starsLabel(a.stars)].filter(Boolean).join(', ')} onClick={() => act({ type: 'openAnswer', id: answerId(a) })}>
                  <span className="answer-name">
                    {name}
                    {forAll && <span className="answer-of">{forAll}</span>}
                  </span>
                  <span className="answer-end">
                    {a.stars != null ? <Stars stars={a.stars} size={18} /> : <span className="not-checked">Not checked</span>}
                    <Chevron />
                  </span>
                </button>
              );
            })}
          </section>
        )}
      </main>
    </>
  );
}

/** B58: what the axle ratio was read as, or that it wasn't, with the way to the vehicle's form while it is still saved. */
function RatioNote({ a, read, view, act }: { a: AnswerReading; read: DriveReading; view: View; act: (t: Tap) => void }) {
  const note = ratioNote(a, read);
  const vehicle = view.drivenOn;
  if (!note) return null;
  return (
    <section aria-label="The axle ratio" className="ratio-note">
      <p>
        <Info />
        <span className="shrink">{note}</span>
      </p>
      {vehicle && (
        <button type="button" className="second" onClick={() => act({ type: 'openRatio', id: vehicle })}>
          {ratioWay(read)}
        </button>
      )}
    </section>
  );
}

/** B34, B35: an answer opened, to its causes and its chart through the drive. */
function AnswerScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const uid = useId();
  const read = driveRead(view);
  const a = read?.answers.find((x) => answerId(x) === view.flow.answer);
  const why = a && a.stars == null ? notCheckedText(a) : null;
  const forAll = a && read ? forAllFour(a, read) : null;
  return (
    <>
      <header className="bar back-bar">
        <button type="button" className="round" aria-label="Back" onClick={() => act({ type: 'back' })}>
          <BackArrow />
        </button>
        <h1 className="screen-title grow">{a && read ? answerName(a, carOf(read)) : ''}</h1>
      </header>
      {a && read && (
        <main className="cards">
          <ExampleNote view={view} />
          <section aria-label="Likely causes" className="card causes">
            {a.stars != null ? <Stars stars={a.stars} size={22} label={starsLabel(a.stars)} /> : <span className="not-checked">Not checked</span>}
            <p>{answerCauses(a, carOf(read))}</p>
            {why && <p className="lead">{why}</p>}
            {forAll && <p className="lead">{FOR_ALL.opened[forAll]}</p>}
          </section>
          <RatioNote a={a} read={read} view={view} act={act} />
          <ChartCard uid={uid} a={a} view={view} act={act} seconds={read.seconds} />
        </main>
      )}
    </>
  );
}

function ChartCard({ uid, a, view, act, seconds }: { uid: string; a: AnswerReading; view: View; act: (t: Tap) => void; seconds: number }) {
  const c = chartModel(a, view.flow.chartView, view.flow.touchAt, seconds, view.textScale);
  if (!c) return null;
  const { timeAt } = c;
  const tap = (e: MouseEvent<HTMLDivElement>) => {
    if (!timeAt) return;
    const box = e.currentTarget.getBoundingClientRect();
    act({ type: 'touch', at: timeAt(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))) });
  };
  return (
    <section aria-labelledby={`${uid}-chart`} className="card chart">
      <h2 id={`${uid}-chart`} className="card-title">
        Through the drive
      </h2>
      {c.views.length > 1 && (
        <div role="radiogroup" aria-labelledby={`${uid}-chart`} className="chart-views">
          {c.views.map((k) => (
            <Tile key={k} name={`${uid}-view`} label={VIEWS[k].label} on={k === c.view} onPick={() => act({ type: 'chartView', view: k })} />
          ))}
        </div>
      )}
      {c.readout && (
        <p aria-live="polite" className="readout">
          <span className={c.readout.touch ? 'hint unseen' : 'hint'}>{c.readout.hint}</span>
          <span className="strong unseen">{c.readout.longest}</span>
          {c.readout.touch && <span className="strong">{c.readout.touch}</span>}
        </p>
      )}
      <div role="img" aria-label={c.label} className="plot">
        <div className="plot-row">
          <div aria-hidden="true" className="band-stars">
            {c.bands.map((b) => (
              <span key={b.stars} style={{ bottom: b.mid }}>
                {Array.from({ length: b.stars }, (_, i) => (
                  <svg key={i} viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z" />
                  </svg>
                ))}
              </span>
            ))}
          </div>
          <div className={timeAt ? 'plot-area touchable' : 'plot-area'} onClick={tap}>
            {c.bands.map((b) => (
              <span key={b.stars} className="plot-band" style={{ ...(c.light && { [c.light.at]: c.light.width }), bottom: b.bottom, height: b.height, background: b.bg }} />
            ))}
            {c.light && <span className={`plot-light at-${c.light.at}`} style={{ width: c.light.width }} />}
            <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" className="plot-svg">
              <path d={c.path} fill="none" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="plot-line" />
            </svg>
            {c.dots.map((d, i) => (
              <span key={i} className={`plot-dot ${d.kind}`} style={{ left: d.x, bottom: d.y }} />
            ))}
            {c.touched && (
              <>
                <span className="plot-rule" style={{ left: c.touchX }} />
                {c.touchOnLine && <span className="plot-ring" style={{ left: c.touchX, bottom: c.touchY }} />}
              </>
            )}
          </div>
        </div>
        {c.timeView && (
          <div className="plot-row">
            <div aria-hidden="true" className="speed-scale">
              <span className="speed-top">{c.speedTop}</span>
              <span className="speed-unit">mph</span>
            </div>
            <div className="speed-area touchable" onClick={tap}>
              <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" className="plot-svg">
                <path d={c.speedArea} className="speed-fill" />
                <path d={c.speedLine} fill="none" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="speed-line" />
              </svg>
              {c.touched && <span className="plot-rule" style={{ left: c.touchX }} />}
            </div>
          </div>
        )}
        <div aria-hidden="true" className="plot-ticks">
          <span className="axis-unit">{VIEWS[c.view].unit}</span>
          <div className="ticks">
            {c.ticks.map((k) => (
              <span key={k.text} style={{ left: k.left, transform: k.shift }}>
                {k.text}
              </span>
            ))}
          </div>
        </div>
        {c.light && (
          <div className="plot-row plot-sides">
            <span className="axis-unit" />
            <div>
              {(c.light.at === 'right' ? (['rated', 'light'] as const) : (['light', 'rated'] as const)).map((side) => (
                <span key={side} className={side} style={{ width: side === 'light' ? c.light!.width : `calc(100% - ${c.light!.width})` }}>
                  {EFFORT_SIDES[side]}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
      {c.axisNote && <p className="gap-note">{c.axisNote}</p>}
      {c.gapNote && <p className="gap-note">{c.gapNote}</p>}
    </section>
  );
}

