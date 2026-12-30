/**
 * What the recorder's own refusals mean on the screens. It refuses with a code (recorder/src/definitions.ts); the
 * words are the screens' (errors.ts, opening.ts, screen.ts), so its own sentence is only for the log. Anything
 * without a code is a failure, and the real error goes to the console, where the web view's log keeps it.
 */
import type { StartRefusal } from './errors.ts';
import type { LocationRefusal } from './opening.ts';
import type { ListNote } from './screen.ts';

/** The recorder's own name for a refusal; empty for anything else that fails. */
export function codeOf(e: unknown): string {
  return typeof e === 'object' && e !== null && 'code' in e ? String((e as { code: unknown }).code) : '';
}

/** Why a recording didn't start: a refusal to put right, or the failure. */
export function startRefusal(e: unknown): StartRefusal {
  const known: Record<string, StartRefusal> = { LOCATION_OFF: 'off', NO_SPACE: 'space', NO_SENSOR: 'sensor' };
  const why = known[codeOf(e)] ?? 'start';
  if (why === 'start') console.error(e);
  return why;
}

/** Whether it didn't start for want of precise location, and which way: that is said on the page on location. */
export function locationRefusal(e: unknown): LocationRefusal | null {
  const known: Record<string, LocationRefusal> = { LOCATION_DENIED: 'denied', LOCATION_APPROXIMATE: 'approximate' };
  return known[codeOf(e)] ?? null;
}

/** Why a recording wasn't deleted, or wasn't there to be read. */
export function listNote(e: unknown): ListNote {
  if (codeOf(e) === 'NO_RECORDING') return 'gone';
  console.error(e);
  return 'fails';
}
