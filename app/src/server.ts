/**
 * The server as the app sees it: ask for a drive's answer, say the answer is in. The recorder sends the drives
 * (recorder/src/definitions.ts). The screens know only `Server`; the one over the network, the browser's stand-in and
 * a phone with no address to ask fit the same place. What is said is the shared contract (`@buttometer/format`,
 * server.ts; docs/server-calls.md).
 */
import { type DriveAnswer, DRIVES_PATH, type Refusal, type Results } from '@buttometer/format';

export interface Server {
  /** A drive's answer. `hold`: the server holds the request until there is one, up to its own limit; without it, it answers as things stand. */
  ask(id: string, hold: boolean): Promise<DriveAnswer>;
  /** The phone has what it came for, so the server can let go of the drive's ID, and of the drive where it isn't kept. */
  forget(id: string): Promise<void>;
}

/** The server said no, and why; anything else that fails, such as no signal, is the network's own error. */
export class Refused extends Error {
  readonly error: Refusal['error'];
  /** When to try again, s; null where it didn't say. */
  readonly after: number | null;
  constructor(error: Refusal['error'], after: number | null = null) {
    super(`The server refused: ${error}`);
    this.error = error;
    this.after = after;
  }
}

/** A refusal from a status and its body. A reason this app doesn't know, from a newer server, is taken as the server's own fault. */
export function refusalFrom(status: number, body: string, retryAfter: string | null): Refused {
  const known: Record<number, Refusal['error']> = { 400: 'not-a-recording', 404: 'not-here', 405: 'no-such-call', 410: 'app-too-old', 411: 'no-length', 413: 'too-large', 429: 'later' };
  let error = known[status] ?? 'ours';
  try {
    const said = (JSON.parse(body) as Partial<Refusal>).error;
    if (said && Object.values(known).includes(said)) error = said;
  } catch {
    // no body, or one that isn't ours: the status says it
  }
  const after = Number(retryAfter);
  return new Refused(error, retryAfter !== null && Number.isFinite(after) ? after : null);
}

/**
 * An answer as this app reads it. Parts it doesn't know are passed by, since the server goes on changing while an
 * old app stays on a phone: an answer key it has no words for is left out, and a state or a reason it doesn't
 * know is taken as not read.
 */
export function answerFrom(json: unknown, knownKeys: readonly string[]): DriveAnswer {
  const a = json as Partial<Extract<DriveAnswer, { state: 'read' }>> | null;
  if (a?.state === ('reading' as string)) return { state: 'reading' };
  if (a?.state !== 'read' || !a.results || typeof a.results !== 'object') return { state: 'failed' };
  const read = { state: 'read' as const, shape: Number(a.shape) || 0, readBy: String(a.readBy ?? '') };
  if ('unreadable' in a.results) {
    const why = a.results.unreadable;
    return why === 'gps' || why === 'short' || why === 'vehicle' ? { ...read, results: { unreadable: why } } : { state: 'failed' };
  }
  if (!Array.isArray(a.results.answers)) return { state: 'failed' };
  return { ...read, results: { ...a.results, answers: a.results.answers.filter((x) => knownKeys.includes(x.key)) } };
}

/** The server over the network, at the address the app was built with. */
export function serverAt(address: string, knownKeys: readonly string[]): Server {
  const url = (id: string, query = '') => `${address.replace(/\/$/, '')}${DRIVES_PATH}${id}${query}`;
  return {
    async ask(id, hold) {
      const r = await fetch(url(id, hold ? '' : '?hold=no'), { cache: 'no-store' });
      if (!r.ok) throw refusalFrom(r.status, await r.text(), r.headers.get('retry-after'));
      return answerFrom(await r.json(), knownKeys);
    },
    async forget(id) {
      const r = await fetch(url(id), { method: 'DELETE' });
      if (!r.ok && r.status !== 404) throw refusalFrom(r.status, await r.text(), r.headers.get('retry-after'));
    },
  };
}

/** A build with no server's address: every drive waits, as it does with no signal. */
export const NO_SERVER: Server = {
  ask: () => Promise.reject(new TypeError('This build has no server’s address.')),
  forget: () => Promise.reject(new TypeError('This build has no server’s address.')),
};

/** The browser's stand-in: every drive asked about is read in a moment, and answered with the example given for it. */
export function standIn(exampleFor: (id: string) => Promise<{ shape: number; readBy: string; results: Results }>, readsIn = 2500): Server {
  /** When each was first asked about. */
  const at = new Map<string, number>();
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
  return {
    async ask(id, hold) {
      if (!at.has(id)) at.set(id, Date.now());
      const left = at.get(id)! + readsIn - Date.now();
      if (left > 0 && !hold) return { state: 'reading' };
      if (left > 0) await wait(left);
      return { state: 'read', ...(await exampleFor(id)) };
    },
    async forget(id) {
      at.delete(id);
    },
  };
}
