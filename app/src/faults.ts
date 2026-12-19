/**
 * What the screen says when something fails: never a raw exception. The recorder's own refusals carry a code and a
 * sentence written for the screen; anything else gets the failure's words from errors.ts, and the real error goes to
 * the console, where the web view's log keeps it.
 */
import { ERRORS } from './errors.ts';

/**
 * The recorder's refusals whose sentence the screen shows (recorder/src/definitions.ts). Its other codes need none:
 * a recording already running is shown, one that ended by itself goes on as after Stop, and the rest are failures.
 */
const OWN_CODES = new Set([
  'LOCATION_DENIED',
  'LOCATION_APPROXIMATE',
  'LOCATION_OFF',
  'NO_SPACE',
  'NO_SENSOR',
  'NO_RECORDING',
  'RECORDING',
  'DELETE_FAILED',
  // The browser's stand-in, which refuses in its own words.
  'UNAVAILABLE',
]);

/** The recorder's own name for a refusal; empty for anything else that fails. */
export function codeOf(e: unknown): string {
  return typeof e === 'object' && e !== null && 'code' in e ? String((e as { code: unknown }).code) : '';
}

/** A refusal's own sentence; null for a failure, which goes to the console. */
export function ownWords(e: unknown): string | null {
  if (OWN_CODES.has(codeOf(e)) && e instanceof Error && e.message) return e.message;
  console.error(e);
  return null;
}

/** A refusal's own sentence, or, for a failure nothing else names, that something went wrong. */
export function friendly(e: unknown): string {
  return ownWords(e) ?? ERRORS.screen.text;
}
