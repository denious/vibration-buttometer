import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { ERRORS, reportLink, reportText, SUPPORT_ADDRESS } from './errors.ts';
import { driveLine, rowState, unreadableText, unreadableTitle } from './way.ts';

const DESIGN = new URL('../../design/', import.meta.url);
const newest = readdirSync(DESIGN)
  .filter((name) => /^package-v\d+(\.\d+)*$/.test(name))
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  .at(-1);
const drawn = (file: string) => readFileSync(new URL(`${newest}/${file}`, DESIGN), 'utf8');

/** The design's own words, from the script of its Phone file, run as its runtime runs it. */
const phone = new Function(
  'DCLogic',
  `${/<script type="text\/x-dc" data-dc-script[^>]*>([\s\S]*?)<\/script>/.exec(drawn('Phone.dc.html'))![1]}
   return { ERRORS, SUPPORT_ADDRESS, reportText, driveLine, rowState, unreadableTitle, unreadableText };`,
)(class {}) as {
  ERRORS: typeof ERRORS;
  SUPPORT_ADDRESS: string;
  reportText: typeof reportText;
  driveLine: typeof driveLine;
  rowState: (drive: object) => unknown;
  unreadableTitle: typeof unreadableTitle;
  unreadableText: typeof unreadableText;
};

describe('every error, in the design’s words (B48)', () => {
  it('has the same list as the design, sentence for sentence', () => {
    expect(ERRORS).toEqual(phone.ERRORS);
    expect(SUPPORT_ADDRESS).toBe(phone.SUPPORT_ADDRESS);
    expect(reportText('start', '1.0')).toBe(phone.reportText('start', '1.0'));
  });

  it('a drive that couldn’t be opened, or that waits for the server, says so as drawn', () => {
    expect(rowState({ state: 'open' })).toEqual(phone.rowState({ state: 'open' }));
    expect(unreadableTitle('open')).toBe(phone.unreadableTitle('open'));
    expect(unreadableText('open')).toBe(phone.unreadableText('open'));
    for (const busy of [true, false]) expect(driveLine('waiting', busy)).toBe(phone.driveLine('waiting', busy));
  });

  it('Report it holds the failure’s name and the version, and nothing else', () => {
    const link = new URL(reportLink('start', '0.9.1'));
    expect(link.protocol + link.pathname).toBe('mailto:apps@ouspenski.com');
    expect([...link.searchParams]).toEqual([['body', 'start\r\nVibration Buttometer 0.9.1']]);
  });

  it('the page for a web view too old says its sentence, and is drawn in the tokens’ own values', () => {
    const page = readFileSync(new URL('../public/too-old.html', import.meta.url), 'utf8');
    expect(page).toContain(`<h1>${ERRORS['too-old-device'].text}</h1>`);
    const token = (name: string) => new RegExp(`--${name}: ([^;]+);`).exec(drawn('tokens.css'))![1];
    const style = /<style>([\s\S]*)<\/style>/.exec(page)![1];
    for (const line of [
      `padding: ${token('space-4xl')} ${token('space-3xl')};`,
      `background: ${token('ground')};`,
      `color: ${token('ink')};`,
      `color: ${token('accent-ink')};`,
      `font-size: ${token('text-body')};`,
      `font-size: ${token('text-title')};`,
      `font-weight: ${token('weight-semibold')};`,
      `margin: ${token('space-2xl')} 0 0;`,
    ])
      expect(style).toContain(line);
    // Nothing a web view from before the app's own would trip over.
    expect(page).not.toMatch(/<script|var\(--|display:|@import/);
  });
});
