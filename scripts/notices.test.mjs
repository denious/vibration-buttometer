import { describe, expect, it } from 'vitest';

import { faultsIn, licenseNamed, listOf, lockedIn, shipping, split } from './notices.mjs';

const MIT = (who) => `MIT License\n\n${who}\n\nPermission is hereby granted,\nfree of charge.\n`;
const found = (name, more = {}) => ({ name, version: '1.0.0', license: 'MIT License', notice: 'Copyright (c) A', text: 'Permission is hereby granted.', ...more });

describe('a license file', () => {
  it('is its copyright line and the text alone, whichever stands first', () => {
    const text = 'Permission is hereby granted,\nfree of charge.';
    expect(split(MIT('Copyright (c) Sample, Inc.'))).toEqual({ notice: 'Copyright (c) Sample, Inc.', text });
    expect(split('Copyright 2020-present Sample\r\nhttps://sample.example\r\n\r\nMIT License\r\n\r\nPermission is hereby granted,\r\nfree of charge.\r\n')).toEqual({ notice: 'Copyright 2020-present Sample\nhttps://sample.example', text });
  });
  it('names a font’s authors once', () => {
    expect(split('Copyright 2016 The Authors (https://font.example) Font-Italic[wght].ttf: Copyright 2016 The Authors (https://font.example)\n\nThis Font Software').notice).toBe('Copyright 2016 The Authors (https://font.example)');
  });
  it('keeps a license’s own talk of copyright in its text', () => {
    expect(split('2. Grant of Copyright License.\n   Copyright [yyyy] [name of copyright owner]').notice).toBe('');
  });
});

describe('a license’s name', () => {
  it('is one for all the ways it is written', () => {
    for (const name of ['Apache-2.0', 'The Apache Software License, Version 2.0', 'The Apache License, Version 2.0', 'Apache License 2.0']) expect(licenseNamed(name, 'x')).toBe('Apache License 2.0');
  });
  it('stops the list when nobody has read it', () => {
    expect(() => licenseNamed('GPL-3.0', 'a-library')).toThrow(/a-library is under "GPL-3.0"/);
  });
});

describe('the lock file', () => {
  const LOCK = '# a comment\na.b:core-android:1.2=releaseRuntimeClasspath\na.b:core:1.2=releaseRuntimeClasspath\na.b:all-bom:3.0=releaseRuntimeClasspath\na.b:test:9=debugUnitTestRuntimeClasspath\nc:plain:1.0=releaseRuntimeClasspath\nempty=\n';
  it('gives the release’s libraries that hold something', () => {
    expect(shipping(lockedIn(LOCK)).map((l) => `${l.group}:${l.artifact} ${l.version}`)).toEqual(['a.b:core-android 1.2', 'c:plain 1.0']);
  });
});

describe('the list', () => {
  it('holds each license’s text once, by name', () => {
    expect(listOf([found('b'), found('@a/a', { text: undefined })])).toEqual({
      libraries: [{ name: '@a/a', version: '1.0.0', license: 'MIT License', notice: 'Copyright (c) A' }, { name: 'b', version: '1.0.0', license: 'MIT License', notice: 'Copyright (c) A' }],
      licenses: { 'MIT License': 'Permission is hereby granted.' },
    });
  });
  it('stops on other words under one name, on a missing text and on a missing copyright line', () => {
    expect(() => listOf([found('a'), found('b', { text: 'Permission is hereby denied.' })])).toThrow(/b's MIT License has other words/);
    expect(() => listOf([found('a', { text: undefined })])).toThrow(/No library here ships the text/);
    expect(() => listOf([found('a', { notice: undefined })])).toThrow(/no copyright line/);
  });

  const packages = [found('a')];
  const locked = [{ group: 'g', artifact: 'x', version: '2.0' }];
  const list = listOf([found('a'), found('g:x', { version: '2.0' })]);
  it('has no fault when it is what ships', () => expect(faultsIn(list, packages, locked)).toEqual([]));
  it('is out of date when a library came, went, or changed its version or its license', () => {
    expect(faultsIn(list, [...packages, found('new')], locked)).toEqual(['new 1.0.0 ships, and isn\'t in the list']);
    expect(faultsIn(list, [], locked)).toEqual(['a is in the list and doesn\'t ship']);
    expect(faultsIn(list, packages, [{ ...locked[0], version: '2.1' }])).toEqual(['g:x ships as 2.1, and the list has 2.0']);
    expect(faultsIn(list, [found('a', { notice: 'Copyright (c) B' })], locked)).toEqual(['a\'s license isn\'t as its package has it']);
    expect(faultsIn(list, [found('a', { text: 'Other words.' })], locked)).toEqual(['a\'s license isn\'t as its package has it']);
  });
});
