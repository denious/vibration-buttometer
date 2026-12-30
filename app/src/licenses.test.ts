import { describe, expect, it } from 'vitest';

import { ERRORS } from './errors.ts';
import { breakAfterMarks, libraryLine, licenseParagraphs, NOTICES, opensScrolledTo, withAddress } from './licenses.ts';
import { PRIVACY_URL } from './sending.ts';

describe('the libraries in the app (B73)', () => {
  it('each has all its page shows, and its license’s text', () => {
    expect(NOTICES.libraries.length).toBeGreaterThan(0);
    for (const x of NOTICES.libraries) {
      expect([x.name, x.version, x.license, x.notice].every((said) => said.trim()), x.name).toBe(true);
      expect(licenseParagraphs(NOTICES.licenses[x.license] ?? '').length, x.name).toBeGreaterThan(1);
    }
    // A library is opened by its name.
    expect(new Set(NOTICES.libraries.map((x) => x.name)).size).toBe(NOTICES.libraries.length);
  });

  it('says a library’s version and its license under its name', () => {
    expect(libraryLine({ name: 'react', version: '19.2.0', license: 'MIT License', notice: '' })).toBe('Version 19.2.0, MIT License');
  });

  it('opens at its top, and where it was left on the way back from a library', () => {
    expect(opensScrolledTo('settings', 'licenses', 640)).toBe(0);
    expect(opensScrolledTo('licenses', 'license', 640)).toBe(0);
    expect(opensScrolledTo('license', 'licenses', 640)).toBe(640);
    expect(opensScrolledTo('licenses', 'settings', 640)).toBe(0);
  });
});

describe('a license’s text', () => {
  it('fills the screen’s own width: a full line runs on, a short one keeps its end, an empty one starts a paragraph', () => {
    const text = [
      '                                 A License',
      '                           Version 2.0, January 2004',
      '                        http://www.example.org/licenses/',
      '',
      '   Permission is hereby granted, free of charge, to any person obtaining',
      '   a copy.',
      'Copyright 2026',
      'The authors',
    ].join('\n');
    expect(licenseParagraphs(text)).toEqual([
      'A License\nVersion 2.0, January 2004\nhttp://www.example.org/licenses/',
      'Permission is hereby granted, free of charge, to any person obtaining a copy.\nCopyright 2026\nThe authors',
    ]);
  });

  it('starts a paragraph at a bullet or a number, and draws no line of dashes', () => {
    const text = ['Conditions are met, each of them, wherever the software is copied to:', '1) The first.', '(b) The second.', '* The third.', '-----------', 'The end.'].join('\n');
    expect(licenseParagraphs(text)).toEqual(['Conditions are met, each of them, wherever the software is copied to:', '1) The first.', '(b) The second.', '* The third.', 'The end.']);
  });

  it('loses no word of the texts the app shows', () => {
    const words = (text: string) => text.match(/[\p{L}\p{N}]+/gu);
    for (const [name, text] of Object.entries(NOTICES.licenses)) expect(words(licenseParagraphs(text).join('\n')), name).toEqual(words(text));
  });
});

describe('where an address or a name breaks (B73, B76)', () => {
  it('only after a dot, a slash or a colon, with nothing lost', () => {
    expect(breakAfterMarks('androidx.core:core-ktx')).toEqual(['androidx.', 'core:', 'core-ktx']);
    expect(breakAfterMarks('@capacitor/app')).toEqual(['@capacitor/', 'app']);
    expect(breakAfterMarks('react')).toEqual(['react']);
  });

  it('the policy’s address stands apart from the sentence it ends', () => {
    const { words, address } = withAddress(ERRORS.browser.text);
    expect(words + address.join('')).toBe(ERRORS.browser.text);
    expect(words).toMatch(/ $/);
    expect(PRIVACY_URL).toContain(address.join('').replace(/\.$/, ''));
    expect(address.length).toBeGreaterThan(1);
  });
});
