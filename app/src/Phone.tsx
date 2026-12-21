/**
 * The app's one screen, drawn from a view as the newest design round draws it (its Phone.dc.html): why the app asks
 * for location, what is sent, Settings, the check screen, the vehicles, the vehicle form, the guide, a drive on its
 * way, the results as answers, an answer and its chart, How it was read, and the popups over them. It only draws:
 * what it shows is decided in screen.ts, way.ts, results.ts and sending.ts, how it moves in flow.ts, and the
 * recorder's calls in App.tsx. The device's own prompt and browser are the device's.
 */
import type { AnswerReading, Chart } from '@buttometer/format';
import type { RecorderStatus } from '@buttometer/recorder';
import { type CSSProperties, type MouseEvent, type ReactNode, useEffect, useId, useRef } from 'react';

import { ERRORS, type Reported, SUPPORT_ADDRESS } from './errors.ts';
import type { Action, Flow } from './flow.ts';
import {
  allAtFive,
  answerCauses,
  answerName,
  axleFrom,
  bandColor,
  chartModel,
  GUIDE_LINE,
  notCheckedText,
  orderAnswers,
  type Shown,
  SPOTS,
  spotFrom,
  spotText,
  stagesFound,
  starMarks,
  starsLabel,
  tireFrom,
  tireText,
  tooCloseText,
} from './results.ts';
import { keepLine, NEVER_SENT, SEND_LEAD, SENT } from './sending.ts';
import {
  canDelete,
  checkHeading,
  checkLead,
  clock,
  endLine,
  EXAMPLE,
  gpsNow,
  lengthText,
  type ListRow,
  liveWarnings,
  LOCATION_WORDS,
  opensResults,
  recordingLabel,
  recordingTitle,
  refusalScroll,
  refusalShows,
  startedText,
  timeLine,
  timeShare,
} from './screen.ts';
import { asksAxle, byLastUse, describe, DRIVES, type Garage, TRANSMISSIONS, type VehicleAnswers } from './vehicles.ts';
import { driveHeading, driveLine, driveMeanwhile, type Live, percentSent, rowState, unreadableText, unreadableTitle } from './way.ts';

export interface View {
  flow: Flow;
  garage: Garage;
  status: RecorderStatus | null;
  /** The vehicle the recording under way is on. */
  vehicleName: string | null;
  list: ListRow[];
  /** The recordings couldn't be listed (B48). */
  listFailed?: boolean;
  /** Nothing on the device opens Report it's message, so its address takes its place (B48). */
  noMail?: boolean;
  folder: string;
  /** A recorder call under way: Start, Stop and Delete wait for it. */
  busy?: boolean;
  /** The open recording's results (design blocker B20), once read, or the example's (B42). */
  results?: Shown | null;
  /** Whether each drive is kept once it is read (B39). */
  keep: boolean;
  /**
   * The text size the design's options are drawn at. On the device it is left out: the web view already draws
   * the text at the system's text size.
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
  | { type: 'listAgain' }
  | { type: 'report'; name: Reported };

// Each input has a name of its own as well as its label: the system's accessibility tree, which TalkBack and the
// device checks read, otherwise gets a radio or a switch with no name.

export function Phone({ view, act }: { view: View; act: (t: Tap) => void }) {
  const { flow } = view;
  const style = view.textScale ? ({ '--ts': String(view.textScale) } as CSSProperties) : undefined;
  return (
    <div className="phone" style={style}>
      {(flow.screen === 'first' || flow.screen === 'location') && <LocationScreen view={view} act={act} first={flow.screen === 'first'} />}
      {flow.screen === 'sending' && <SendingScreen view={view} act={act} where="first" />}
      {flow.screen === 'settings' && <SendingScreen view={view} act={act} where="settings" />}
      {flow.screen === 'check' && <CheckScreen view={view} act={act} />}
      {flow.screen === 'vehicles' && <VehiclesScreen view={view} act={act} />}
      {flow.screen === 'form' && flow.form && <FormScreen view={view} act={act} />}
      {flow.screen === 'guide' && flow.guide && <GuideScreen view={view} act={act} />}
      {flow.screen === 'reading' && <ReadingScreen view={view} act={act} />}
      {flow.screen === 'results' && <ResultsScreen view={view} act={act} />}
      {flow.screen === 'answer' && <AnswerScreen view={view} act={act} />}
      {flow.screen === 'how' && <HowScreen view={view} act={act} />}
      {flow.sheet && <SheetOver view={view} act={act} />}
    </div>
  );
}

function Warning({ size = 20 }: { size?: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
    <svg className="mark" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
    <div className="phone" style={textScale ? ({ '--ts': String(textScale) } as CSSProperties) : undefined}>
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
      <svg className="mark" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 7.8v.01" />
      </svg>
      <span className="shrink">{children}</span>
    </p>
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
          <p className="lead">{checkLead(s)}</p>
          {recording ? (
            <button type="button" className="big stop" onClick={() => act({ type: 'stop' })} disabled={view.busy}>
              <span aria-hidden="true" className="square" />
              Stop
            </button>
          ) : (
            <button type="button" className="big start" onClick={() => act({ type: 'start' })} disabled={view.busy}>
              Start
            </button>
          )}
          {recording && view.flow.failed === 'stop' && (
            <>
              <Alert>{ERRORS.stop.text}</Alert>
              <Report noMail={view.noMail} onReport={() => act({ type: 'report', name: 'stop' })} />
            </>
          )}
          {view.flow.startError && <Alert>{view.flow.startError}</Alert>}
          {view.flow.startError === ERRORS.start.text && <Report noMail={view.noMail} onReport={() => act({ type: 'report', name: 'start' })} />}
          {!recording && (
            <button type="button" className="guide-link" onClick={() => act({ type: 'openGuide' })}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5zM20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 1 1.5 1.5z" />
              </svg>
              How to run the test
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

        <section aria-labelledby="recordings" className="card recordings">
          <h2 id="recordings" className="card-title">
            Recordings
          </h2>
          {view.flow.listNote && <Alert>{view.flow.listNote}</Alert>}
          {view.listFailed && (
            <>
              <Alert>{ERRORS.list.text}</Alert>
              <button type="button" className="second" onClick={() => act({ type: 'listAgain' })}>
                Try again
              </button>
              <Report noMail={view.noMail} onReport={() => act({ type: 'report', name: 'list' })} />
            </>
          )}
          {!view.listFailed && view.list.length === 0 && <p className="lead">None yet.</p>}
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
                    <Warning size={18} />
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
            <p className="empty-title">None saved yet</p>
            <p className="lead">Save the vehicles you test. Start asks which one each drive is on.</p>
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
function bringIntoView(uid: string, field: keyof VehicleAnswers) {
  const input = document.getElementById(`${uid}-${field}`) ?? document.querySelector<HTMLElement>(`input[name="${uid}-${field}"]`);
  input?.focus({ preventScroll: true });
  const box = input?.closest<HTMLElement>('[data-field]');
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

const HINTS: Partial<Record<keyof VehicleAnswers, string>> = {
  name: 'Year, make and model, a nickname, or the repair order (RO) number.',
  tire: 'As on the sidewall, such as 225/65R17 or LT265/70R17. Leave it empty if you don’t know it; GPS finds it.',
  axle: 'The rear axle’s ratio, such as 3.73, from the axle tag or the build sticker. Leave it empty if you don’t know it; the drive can find it.',
  cylinders: 'Leave it empty for an electric motor.',
};

function FormScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const form = view.flow.form!;
  const uid = useId();
  const a = form.answers;
  const said = refusalShows(form.error);
  const marked = (f: keyof VehicleAnswers) => form.error?.field === f;
  const err = (f: keyof VehicleAnswers) => (marked(f) && said ? form.error!.message : null);
  // B15: a refused Save puts the cursor in the refused field, so the keyboard opens, and brings the field into view.
  useEffect(() => {
    if (form.error) bringIntoView(uid, form.error.field);
  }, [form.error, uid]);
  // B48: a Save the device couldn't keep is said above Save, so the form goes to its end, where both show.
  const save = useRef<HTMLButtonElement>(null);
  const unsaved = view.flow.failed === 'save';
  useEffect(() => {
    if (!unsaved || !save.current) return;
    const s = scrollerOf(save.current);
    s.scrollTop = s.scrollHeight;
  }, [unsaved]);
  const text = (f: 'name' | 'tire' | 'axle' | 'cylinders', label: string, inputMode?: 'decimal' | 'numeric') => (
    <div className="field" data-field={f}>
      <label htmlFor={`${uid}-${f}`} className="field-label">
        {label}
      </label>
      <input
        id={`${uid}-${f}`}
        type="text"
        aria-label={label}
        autoComplete="off"
        inputMode={inputMode}
        value={a[f]}
        onChange={(e) => act({ type: 'field', field: f, value: e.target.value })}
        aria-invalid={marked(f)}
        className={marked(f) ? 'input bad' : 'input'}
      />
      {err(f) ? (
        <p role="alert" className="field-error">
          {err(f)}
        </p>
      ) : (
        <p className="hint">{HINTS[f]}</p>
      )}
    </div>
  );
  const tile = (f: 'layout' | 'transmission', value: string, label: string, name: string) => (
    <label key={value} className={a[f] === value ? 'tile on' : 'tile'}>
      <input type="radio" name={`${uid}-${f}`} aria-label={name} checked={a[f] === value} onChange={() => act({ type: 'field', field: f, value })} />
      <span>{label}</span>
    </label>
  );
  const fieldError = (f: keyof VehicleAnswers) =>
    err(f) && (
      <p role="alert" className="field-error">
        {err(f)}
      </p>
    );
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
        {form.from === 'start' && <p className="lead form-lead">Add the vehicle this drive is on, then Start.</p>}
        {text('name', 'Name')}
        <fieldset className="choices" data-field="layout">
          <legend className="field-label">Drive</legend>
          <div className="tiles four">{DRIVES.slice(0, 4).map((d) => tile('layout', d.key, d.short, d.full))}</div>
          {DRIVES.slice(4).map((d) => tile('layout', d.key, d.short, d.full))}
          {fieldError('layout')}
        </fieldset>
        {text('tire', 'Tire size')}
        {asksAxle(a.layout) && text('axle', 'Axle ratio', 'decimal')}
        {text('cylinders', 'Cylinders', 'numeric')}
        <fieldset className="choices" data-field="transmission">
          <legend className="field-label">Transmission</legend>
          <div className="tiles two">{TRANSMISSIONS.map((t) => tile('transmission', t.key, t.label, t.label))}</div>
          {fieldError('transmission')}
        </fieldset>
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

function SheetOver({ view, act }: { view: View; act: (t: Tap) => void }) {
  const { flow, garage } = view;
  const uid = useId();
  const vehicles = byLastUse(garage.vehicles);
  const removing = garage.vehicles.find((v) => v.id === flow.removingId);
  const deleting = view.list.find((r) => r.file === flow.deleting);
  return (
    <div className="scrim">
      <div role="dialog" aria-modal="true" aria-labelledby={`${uid}-title`} className="sheet">
        <span aria-hidden="true" className="grip" />
        {flow.sheet === 'pick' && (
          <>
            <h2 id={`${uid}-title`} className="sheet-title">
              Which vehicle is this drive on?
            </h2>
            <div className="sheet-body">
              {vehicles.length > 0 && (
                <div role="radiogroup" aria-labelledby={`${uid}-title`} className="picks">
                  {vehicles.map((v) => (
                    <label key={v.id} className={flow.pickId === v.id ? 'pick on' : 'pick'}>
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
              <legend className="spot-title">Where is the device?</legend>
              <div className="tiles two">
                {SPOTS.map((s) => (
                  <label key={s.key} className={flow.pickSpot === s.key ? 'tile on' : 'tile'}>
                    <input type="radio" name={`${uid}-spot`} aria-label={s.label} checked={flow.pickSpot === s.key} onChange={() => act({ type: 'pickSpot', spot: s.key })} />
                    <span>{s.label}</span>
                  </label>
                ))}
              </div>
              {!flow.pickSpot && <p className="spot-held">Choose one to start.</p>}
            </fieldset>
            <button type="button" className="sheet-go" onClick={() => act({ type: 'startRecording' })} disabled={view.busy || !flow.pickSpot}>
              Start
            </button>
            <button type="button" className="sheet-cancel" onClick={() => act({ type: 'cancelSheet' })}>
              Cancel
            </button>
          </>
        )}
        {flow.sheet === 'delete' && (
          <>
            <h2 id={`${uid}-title`} className="sheet-title">
              Delete this recording?
            </h2>
            <div className="sheet-body roomy">
              <div className="deleting">
                <span className="deleting-title wrap">{deleting ? recordingTitle(deleting) : ''}</span>
                {deleting && <When r={deleting} />}
              </div>
              {/* B38: delete is delete; the sheet says nothing of copies. */}
              <p className="lead">It’s deleted from this device for good.</p>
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
              <p className="lead">Its details are deleted from this device. Recordings already made keep them.</p>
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

/** B17, B44: why the app asks for location, before every time the device's own prompt comes up: at the first launch, and at Start. */
function LocationScreen({ view, act, first }: { view: View; act: (t: Tap) => void; first: boolean }) {
  return (
    <main className="first">
      {first && <p className="first-app">Vibration Buttometer</p>}
      <h1 className="first-title">Why the app asks for location</h1>
      <section aria-label="What is read, when and what for" className="card">
        <span aria-hidden="true" className="ask-icon">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11z" />
            <circle cx="12" cy="10" r="2.4" />
          </svg>
        </span>
        {LOCATION_WORDS.map((words) => (
          <p key={words}>{words}</p>
        ))}
      </section>
      <Note>When the device asks, allow it with Precise on.</Note>
      <div className="grow" />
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

/** B43: the privacy policy, in the device's own browser; the app stays as it was. */
function PrivacyLink({ view, act }: { view: View; act: (t: Tap) => void }) {
  return (
    <>
    <button type="button" role="link" className="link out" onClick={() => act({ type: 'openPrivacy' })}>
      Privacy policy
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
      </svg>
    </button>
    {view.flow.failed === 'browser' && <Alert>{ERRORS.browser.text}</Alert>}
    </>
  );
}

/** B36, B39: what is sent, after the first launch's prompt, and the same switch and lists in Settings. */
function SendingScreen({ view, act, where }: { view: View; act: (t: Tap) => void; where: 'first' | 'settings' }) {
  const uid = useId();
  const first = where === 'first';
  return (
    <>
      {!first && (
        <header className="bar back-bar">
          <button type="button" className="round" aria-label="Back" onClick={() => act({ type: 'back' })}>
            <BackArrow />
          </button>
          <h1 className="screen-title">Settings</h1>
        </header>
      )}
      <main className={first ? 'first sending' : 'cards'}>
        {first && (
          <>
            <p className="first-app">Vibration Buttometer</p>
            <h1 className="first-title">Each drive is sent</h1>
          </>
        )}
        <p className={first ? 'lead first-under' : 'lead under-bar'}>{SEND_LEAD[where]}</p>
        <section aria-label="Keeping" className="card send">
          <label className="switch-row">
            <span className="switch-name">Keep each drive</span>
            <input type="checkbox" role="switch" aria-label="Keep each drive" checked={view.keep} onChange={() => act({ type: 'toggleKeep' })} />
            <span aria-hidden="true" className={view.keep ? 'switch on' : 'switch'}>
              <span />
            </span>
          </label>
          <p className="lead">{keepLine(view.keep, where)}</p>
        </section>
        <section aria-labelledby={`${uid}-sent`} className="card send-list">
          <h2 id={`${uid}-sent`} className="card-title">
            What is sent
          </h2>
          <ul>
            {SENT.map((s) => (
              <li key={s}>
                <svg className="tick" width="18" height="18" viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
                <span className="shrink">{s}</span>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby={`${uid}-never`} className="card send-list">
          <h2 id={`${uid}-never`} className="card-title">
            Never sent
          </h2>
          <ul>
            {NEVER_SENT.map((s) => (
              <li key={s}>
                <svg className="cross" width="18" height="18" viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                  <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
                </svg>
                <span className="shrink">{s}</span>
              </li>
            ))}
          </ul>
        </section>
        <PrivacyLink view={view} act={act} />
        {first && (
          <>
            <div className="grow" />
            <button type="button" className="big start" onClick={() => act({ type: 'sendingDone' })}>
              Continue
            </button>
          </>
        )}
      </main>
    </>
  );
}

function Numbered({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="numbered">
      <span aria-hidden="true" className="num on">
        {n}
      </span>
      {children}
    </li>
  );
}

/** B31: where the device goes. The seat rail recommended, the floor also good, the never list once. */
const RAIL_RULES = [
  'A front seat’s rail, the part bolted to the floor, on the inner side where there’s room.',
  'Its back flat on the bare metal.',
  'Two zip ties around the rail alone, snug, or a magnet.',
  'Clear of the seat belt buckle’s wiring and of any yellow connector under the seat.',
  'Don’t move the seat while it’s there.',
];
const FLOOR_RULES = ['Beside the tunnel.', 'Wedged against the mat, weighted down, or both, so it can’t move.'];
const SPOT_NEVER = 'Never lying free on something soft, on a seat, in a holder, or where it could reach the pedals.';

/** B37: the road test as a few recommendations; the end-of-drive idle is the one thing done parked. A manual has no Drive to hold (B45). */
const DRIVE_TIPS: [string, string][] = [
  ['Start and drive', 'from cold, up to an hour. The recording stops itself at an hour.'],
  ['Hold steady 20 to 30 s', 'where the road allows, around 30, 45 and 55 to 65 mph, and 70 where it’s legal. Again if it comes up.'],
  ['Pulls and braking', 'as traffic brings them.'],
  ['Switch off', 'whatever isn’t needed.'],
  ['A coast in Neutral', 'only where it’s safe. It’s optional.'],
];
const PARKED_STEPS = ['Blower, A/C and stereo off.', 'About 20 s in Drive, foot on the brake. With a manual, skip this step.', 'Then 20 s in Neutral or Park.', 'Tap Stop.'];

function Dots({ items }: { items: ReactNode[] }) {
  return (
    <ul className="dots">
      {items.map((it, i) => (
        <li key={i}>
          <span aria-hidden="true" className="dot-mark" />
          <span className="shrink">{it}</span>
        </li>
      ))}
    </ul>
  );
}

/** B18, B19: the guide, where the device goes and the road test; from Start it ends in Start, from its link in Done. */
function GuideScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const uid = useId();
  const guide = view.flow.guide!;
  const tab = (n: 1 | 2, label: string) => (
    <button key={n} type="button" className={guide.page === n ? 'guide-tab on' : 'guide-tab'} aria-current={guide.page === n ? 'step' : 'false'} onClick={() => act({ type: 'guidePage', page: n })}>
      <span aria-hidden="true" className={guide.page === n ? 'num on' : 'num'}>
        {n}
      </span>
      <span className="shrink">{label}</span>
    </button>
  );
  const last = guide.page === 2;
  return (
    <>
      <header className="bar back-bar">
        <button type="button" className="round" aria-label="Close" onClick={() => act({ type: 'closeGuide' })}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <h1 className="screen-title">How to run the test</h1>
      </header>
      <nav aria-label="Pages" className="guide-tabs">
        {tab(1, 'Where the device goes')}
        {tab(2, 'The road test')}
      </nav>
      <main className="cards guide">
        {guide.page === 1 ? (
          <>
            <section aria-labelledby={`${uid}-rail`} className="card roomy spot-card">
              <div className="spot-head">
                <h2 id={`${uid}-rail`} className="screen-title">
                  On a seat rail
                </h2>
                <span className="badge accent">Recommended</span>
              </div>
              <figure className="spot-figure">
                <svg viewBox="0 0 400 180" width="100%" role="img" aria-label="A front seat from the side: the device lies against the inner side of the seat’s rail, on the part bolted to the floor, held by two zip ties around the rail." style={{ display: 'block' }}>
                  <rect x="10" y="150" width="380" height="20" rx="4" style={{ fill: 'var(--line)' }} />
                  <path d="M286 104L318 18a10 10 0 0 1 12-6l8 3a10 10 0 0 1 6 12l-30 86z" strokeWidth="2" style={{ fill: 'var(--surface)', stroke: 'var(--line-strong)' }} />
                  <rect x="64" y="72" width="246" height="46" rx="18" strokeWidth="2" style={{ fill: 'var(--surface)', stroke: 'var(--line-strong)' }} />
                  <rect x="104" y="116" width="12" height="22" style={{ fill: 'var(--line-strong)' }} />
                  <rect x="262" y="116" width="12" height="22" style={{ fill: 'var(--line-strong)' }} />
                  <rect x="56" y="134" width="290" height="16" rx="3" style={{ fill: 'var(--line-strong)' }} />
                  <circle cx="74" cy="142" r="4" style={{ fill: 'var(--ink-faint)' }} />
                  <circle cx="328" cy="142" r="4" style={{ fill: 'var(--ink-faint)' }} />
                  <rect x="150" y="128" width="78" height="28" rx="5" style={{ fill: 'var(--accent)' }} />
                  <rect x="164" y="124" width="6" height="36" rx="2" style={{ fill: 'var(--ink)' }} />
                  <rect x="208" y="124" width="6" height="36" rx="2" style={{ fill: 'var(--ink)' }} />
                  <g transform="translate(240 112)">
                    <circle r="12" style={{ fill: 'var(--accent)' }} />
                    <path d="M-5 0.5l3.5 3.5L5.5-4" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: 'var(--on-accent)' }} />
                  </g>
                </svg>
              </figure>
              <Dots items={RAIL_RULES} />
            </section>
            <section aria-labelledby={`${uid}-floor`} className="card roomy spot-card">
              <div className="spot-head">
                <h2 id={`${uid}-floor`} className="screen-title">
                  On the floor
                </h2>
                <span className="badge">Also good</span>
              </div>
              <figure className="spot-figure">
                <svg viewBox="0 0 400 180" width="100%" role="img" aria-label="A front footwell from above: the device on the floor beside the tunnel, wedged against the mat, with a weight on it." style={{ display: 'block' }}>
                  <rect x="10" y="10" width="380" height="160" rx="20" strokeWidth="2" style={{ fill: 'var(--ground-soft)', stroke: 'var(--line-strong)' }} />
                  <path d="M10 30a20 20 0 0 1 20-20h52v160H30a20 20 0 0 1-20-20z" style={{ fill: 'var(--line-strong)' }} />
                  <rect x="134" y="28" width="230" height="124" rx="14" strokeWidth="2" style={{ fill: 'var(--line)', stroke: 'var(--line-strong)' }} />
                  <rect x="92" y="54" width="38" height="72" rx="6" style={{ fill: 'var(--accent)' }} />
                  <rect x="86" y="74" width="50" height="32" rx="9" style={{ fill: 'var(--ink-faint)' }} />
                  <g transform="translate(146 44)">
                    <circle r="12" style={{ fill: 'var(--accent)' }} />
                    <path d="M-5 0.5l3.5 3.5L5.5-4" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: 'var(--on-accent)' }} />
                  </g>
                </svg>
              </figure>
              <Dots items={FLOOR_RULES} />
            </section>
            <p className="alert never">
              <svg className="mark" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9.5" />
                <path d="M8.5 8.5l7 7M15.5 8.5l-7 7" />
              </svg>
              <span>{SPOT_NEVER}</span>
            </p>
          </>
        ) : (
          <>
            <section aria-label="The road test" className="card roomy">
              <p className="band">
                <svg className="mark" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11.5V4.5a1.5 1.5 0 0 1 3 0V11.5M14 11.5V5.5a1.5 1.5 0 0 1 3 0V13M17 11a1.5 1.5 0 0 1 3 0v4a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L4.3 15a1.6 1.6 0 0 1 2.6-1.8L8 14.5" />
                </svg>
                <span>Never touch the device while moving.</span>
              </p>
              <div className="tips">
                <Dots
                  items={DRIVE_TIPS.map(([lead, rest]) => (
                    <>
                      <strong>{lead}</strong> {rest}
                    </>
                  ))}
                />
              </div>
            </section>
            <section aria-labelledby={`${uid}-parked`} className="card roomy parked">
              <div className="parked-head">
                <span aria-hidden="true" className="ask-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
                    <path d="M9.5 17V7.5h3.2a3 3 0 0 1 0 6H9.5" />
                  </svg>
                </span>
                <h2 id={`${uid}-parked`} className="screen-title">
                  At the end, parked
                </h2>
              </div>
              <ol className="numbers">
                {PARKED_STEPS.map((s, i) => (
                  <Numbered key={s} n={i + 1}>
                    <span className="shrink">{s}</span>
                  </Numbered>
                ))}
              </ol>
            </section>
          </>
        )}
        <button
          type="button"
          className="big start"
          disabled={view.busy}
          onClick={() => act(!last ? { type: 'guideNext' } : guide.from === 'start' ? { type: 'guideStart' } : { type: 'closeGuide' })}
        >
          {!last ? 'Next' : guide.from === 'start' ? 'Start' : 'Done'}
        </button>
      </main>
    </>
  );
}

/** The recording whose results are open or being read. */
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
        <section aria-label="Meanwhile" className="card meanwhile">
          <p className="lead">{driveMeanwhile(now.state)}</p>
          <button type="button" className="second" onClick={() => act({ type: 'back' })}>
            Back to Recordings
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

/** The answers that apply to this drive, worst first (B34). */
function listed(view: View): AnswerReading[] {
  const r = view.results;
  return r && !('unreadable' in r) ? orderAnswers(r.answers) : [];
}

/** B34: a drive's results as answers, worst first, or why there are none. Nothing here hands out the recording (B47). */
function ResultsScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const uid = useId();
  const rd = view.results;
  const answers = listed(view);
  const layout = rd && !('unreadable' in rd) ? rd.layout : 'rear';
  return (
    <>
      <header className="bar back-bar">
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
        {allAtFive(answers) && (
          <section className="card all-five">
            <Stars stars={5} size={18} label="5 of 5 stars" />
            <h2 className="screen-title tall">All at five stars: nothing found to fix.</h2>
          </section>
        )}
        {answers.length > 0 && (
          <section aria-labelledby={`${uid}-ans`} className="card answers">
            <h2 id={`${uid}-ans`} className="card-title">
              Worst first
            </h2>
            {answers.map((a) => (
              <button key={a.key} type="button" className="answer-row" aria-label={`${answerName(a.key, layout)}, ${starsLabel(a.stars)}`} onClick={() => act({ type: 'openAnswer', key: a.key })}>
                <span className="answer-name">{answerName(a.key, layout)}</span>
                <span className="answer-end">
                  {a.stars != null ? <Stars stars={a.stars} size={18} /> : <span className="not-checked">Not checked</span>}
                  <Chevron />
                </span>
              </button>
            ))}
          </section>
        )}
        {rd && !('unreadable' in rd) && (
          <>
            <button type="button" className="how-link" onClick={() => act({ type: 'openHow' })}>
              How it was read
              <Chevron />
            </button>
            <p className="guide-line">{GUIDE_LINE}</p>
          </>
        )}
      </main>
    </>
  );
}

/** B34, B35: an answer opened, to its causes and its chart through the drive. */
function AnswerScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const uid = useId();
  const rd = view.results;
  const a = listed(view).find((x) => x.key === view.flow.answer);
  const layout = rd && !('unreadable' in rd) ? rd.layout : 'rear';
  const seconds = rd && !('unreadable' in rd) ? rd.seconds : 0;
  return (
    <>
      <header className="bar back-bar">
        <button type="button" className="round" aria-label="Back" onClick={() => act({ type: 'back' })}>
          <BackArrow />
        </button>
        <h1 className="screen-title grow">{a ? answerName(a.key, layout) : ''}</h1>
      </header>
      {a && (
        <main className="cards">
          <ExampleNote view={view} />
          <section aria-label="Likely causes" className="card causes">
            {a.stars != null ? <Stars stars={a.stars} size={22} label={starsLabel(a.stars)} /> : <span className="not-checked">Not checked</span>}
            <p className="causes-text">{answerCauses(a.key, layout)}</p>
            {a.stars == null && <p className="lead">{notCheckedText(a.why)}</p>}
          </section>
          {a.stars != null && a.chart && seconds > 0 && <ChartCard uid={uid} a={{ ...a, chart: a.chart }} view={view} act={act} seconds={seconds} />}
        </main>
      )}
    </>
  );
}

function ChartCard({ uid, a, view, act, seconds }: { uid: string; a: AnswerReading & { chart: Chart }; view: View; act: (t: Tap) => void; seconds: number }) {
  const c = chartModel(a, view.flow.chartView, view.flow.touchAt, seconds);
  const tap = (e: MouseEvent<HTMLDivElement>) => {
    if (!c.timeView) return;
    const box = e.currentTarget.getBoundingClientRect();
    act({ type: 'touch', at: seconds * Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) });
  };
  return (
    <section aria-labelledby={`${uid}-chart`} className="card chart">
      <h2 id={`${uid}-chart`} className="card-title">
        Through the drive
      </h2>
      {c.views.length > 1 && (
        <div role="radiogroup" aria-labelledby={`${uid}-chart`} className="tiles two">
          {c.views.map((k) => {
            const on = (k === 'time') === c.timeView;
            const label = k === 'time' ? 'Time' : 'Speed';
            return (
              <label key={k} className={on ? 'tile on' : 'tile'}>
                <input type="radio" name={`${uid}-view`} aria-label={label} checked={on} onChange={() => act({ type: 'chartView', view: k })} />
                <span>{label}</span>
              </label>
            );
          })}
        </div>
      )}
      {c.timeView && (
        <p aria-live="polite" className={c.touched ? 'readout touched' : 'readout'}>
          {c.touched ? <strong>{c.readout}</strong> : c.readout}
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
          <div className={c.timeView ? 'plot-area touchable' : 'plot-area'} onClick={tap}>
            {c.bands.map((b) => (
              <span key={b.stars} className="plot-band" style={{ bottom: b.bottom, height: b.height, background: b.bg }} />
            ))}
            {c.stops.map((p, i) => (
              <span key={i} className="plot-stop" style={{ left: p.left, width: p.width }} />
            ))}
            <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" className="plot-svg">
              <path d={c.path} fill="none" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="plot-line" />
            </svg>
            {c.dots.map((d, i) => (
              <span key={i} className="plot-dot" style={{ left: d.x, bottom: d.y }} />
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
          <span className="band-stars-gap" />
          <div className="ticks">
            {c.ticks.map((k) => (
              <span key={k.text} style={{ left: k.left, transform: k.shift }}>
                {k.text}
              </span>
            ))}
          </div>
        </div>
      </div>
      {c.gapNote && <p className="gap-note">{c.gapNote}</p>}
    </section>
  );
}

/** B20, B32: How it was read, with where the device rode. */
function HowScreen({ view, act }: { view: View; act: (t: Tap) => void }) {
  const uid = useId();
  const rd = view.results && !('unreadable' in view.results) ? view.results : null;
  return (
    <>
      <header className="bar back-bar">
        <button type="button" className="round" aria-label="Back" onClick={() => act({ type: 'back' })}>
          <BackArrow />
        </button>
        <h1 className="screen-title">How it was read</h1>
      </header>
      {rd && (
        <main className="cards">
          <ExampleNote view={view} />
          <section className="card">
            <dl className="how">
              <div>
                <dt>Tire</dt>
                <dd>{tireText(rd.tire)}</dd>
                <dd className="from">{tireFrom(rd.tire)}</dd>
              </div>
              {rd.axle && (
                <div className="ruled">
                  <dt>Axle ratio</dt>
                  <dd>{rd.axle.ratio}</dd>
                  <dd className="from">{axleFrom(rd.axle)}</dd>
                </div>
              )}
              <div className="ruled">
                <dt>The device</dt>
                <dd>{spotText(rd.spot)}</dd>
                {spotFrom(rd.spot) && <dd className="from">{spotFrom(rd.spot)}</dd>}
              </div>
            </dl>
          </section>
          <section aria-labelledby={`${uid}-found`} className="card">
            <div className="found-head">
              <h2 id={`${uid}-found`} className="card-title">
                Stages found
              </h2>
              <p className="from muted">Times from the start of the recording.</p>
            </div>
            {stagesFound(rd).map((st) => (
              <div key={st.name} className="found">
                <h3>{st.name}</h3>
                <ul>
                  {st.items.map((it) => (
                    <li key={it}>{it}</li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
          <section className="card close">
            <h2 className="card-title">Too close to tell apart on this vehicle</h2>
            <p className="lead">{tooCloseText(rd.tooClose)}</p>
          </section>
        </main>
      )}
    </>
  );
}
