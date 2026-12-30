import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { ERRORS, reportLink } from './errors.ts';

const TOKENS = readFileSync(new URL('../../design/tokens.css', import.meta.url), 'utf8');

describe('every error (B48)', () => {
  it('Report it holds the failure’s name and the version, and nothing else', () => {
    const link = new URL(reportLink('start', '0.9.1'));
    expect(link.protocol + link.pathname).toBe('mailto:apps@ouspenski.com');
    expect([...link.searchParams]).toEqual([['body', 'start\r\nVibration Buttometer 0.9.1']]);
  });

  it('the page for a web view too old says its sentence, and is drawn in the tokens’ own values', () => {
    const page = readFileSync(new URL('../public/too-old.html', import.meta.url), 'utf8');
    expect(page).toContain(`<h1>${ERRORS['too-old-device'].text}</h1>`);
    /** A token's value as the file has it: the first is the light theme's, and the dark's is under its own selector. */
    const token = (name: string, css = TOKENS) => new RegExp(`--${name}: ([^;]+);`).exec(css)![1];
    const dark = TOKENS.slice(TOKENS.indexOf('[data-theme="dark"]'));
    const style = /<style>([\s\S]*)<\/style>/.exec(page)![1];
    const [light, darkStyle] = style.split('@media (prefers-color-scheme: dark)');
    for (const name of ['ground', 'ink', 'accent-ink']) {
      const property = name === 'ground' ? 'background' : 'color';
      expect(light).toContain(`${property}: ${token(name)};`);
      expect(darkStyle).toContain(`${property}: ${token(name, dark)};`);
    }
    for (const line of [
      `padding: ${token('space-4xl')} ${token('space-3xl')};`,
      `font-weight: ${token('weight-semibold')};`,
      `margin: ${token('space-2xl')} 0 0;`,
    ])
      expect(style).toContain(line);
    // One size, its heading's too (B77), which a browser would draw larger by itself.
    expect(style.match(/font-size: [^;]+/g)).toEqual(Array(2).fill(`font-size: ${token('text-body')}`));
    // Nothing a web view from before the app's own would trip over.
    expect(page).not.toMatch(/<script|var\(--|display:|@import/);
  });
});
