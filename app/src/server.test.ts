import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { ANSWER_KEYS } from './results.ts';
import { answerFrom, refusalFrom } from './server.ts';

const example = (name: string) => JSON.parse(readFileSync(new URL(`../../fixtures/answers/${name}.json`, import.meta.url), 'utf8')) as Record<string, unknown>;

describe('what the server says, as the app reads it', () => {
  it.each(['pickup', 'sound', 'two-sizes', 'no-ratio', 'short', 'gps', 'vehicle', 'reading', 'failed'])('the example answer %s, whole', (name) => {
    expect(answerFrom(example(name), ANSWER_KEYS)).toEqual(example(name));
  });

  it('a newer server’s answer: the parts this app doesn’t know are passed by', () => {
    const newer = structuredClone(example('pickup')) as { shape: number; next?: string; results: { answers: { key: string }[] } };
    newer.shape = 99;
    newer.next = 'something new';
    const known = newer.results.answers.length;
    newer.results.answers.push({ ...newer.results.answers[0], key: 'wheel-bearing' });
    const a = answerFrom(newer, ANSWER_KEYS);
    expect(a.state === 'read' && 'answers' in a.results && a.results.answers).toHaveLength(known);
    expect(answerFrom({ state: 'paused' }, ANSWER_KEYS)).toEqual({ state: 'failed' });
    expect(answerFrom({ state: 'read', shape: 9, readBy: 'x', results: { unreadable: 'too hot' } }, ANSWER_KEYS)).toEqual({ state: 'failed' });
    expect(answerFrom('<html>', ANSWER_KEYS)).toEqual({ state: 'failed' });
  });

  it('a refusal by its own word, or by its status where the body isn’t the server’s', () => {
    expect(refusalFrom(429, '{"error":"later"}', '3600')).toMatchObject({ error: 'later', after: 3600 });
    expect(refusalFrom(410, '', null)).toMatchObject({ error: 'app-too-old', after: null });
    expect(refusalFrom(502, '<html>Bad gateway</html>', null)).toMatchObject({ error: 'ours' });
    expect(refusalFrom(400, '{"error":"a new word"}', null)).toMatchObject({ error: 'not-a-recording' });
  });
});
