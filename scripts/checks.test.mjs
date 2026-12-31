import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { verify } from './checks.mjs';

const SLOW = { timeout: 60_000 };
const top = mkdtempSync(join(tmpdir(), 'checks-'));
afterAll(() => rmSync(top, { recursive: true, force: true }));

let root;
let said;
let made = 0;
const put = (path, text) => writeFileSync(join(root, path), text);
/** Leaves a mark each time it runs, in a file no check here reads. */
const MARK = `node -e "require('fs').appendFileSync('ran.log', 'x')"`;
const TESTS = { name: 'tests', run: MARK, reads: { '.': ['.', 'docs/read.md', ':!other'] }, data: ['drives'] };
const go = (checks = [[TESTS]], how = {}) => verify(root, checks, { say: (line) => said.push(line), ...how });
const runs = () => readFileSync(join(root, 'ran.log'), 'utf8').length;

beforeEach(() => {
  root = join(top, String((made += 1)));
  said = [];
  for (const folder of ['', 'src', 'docs', 'other', 'drives']) mkdirSync(join(root, folder), { recursive: true });
  spawnSync('git', ['init', '-q'], { cwd: root });
  put('.gitignore', 'node_modules/\ndrives/\nran.log\n');
  put('src/a.js', 'one');
  put('docs/read.md', 'read by the tests');
  put('docs/other.md', 'read by people');
  put('other/b.js', 'one');
  put('drives/d.csv', 'one');
  put('package.json', '{ "version": "1.0.0", "scripts": {} }');
  put('package-lock.json', '{ "packages": { "app": { "version": "1.0.0" }, "node_modules/x": { "version": "1.0.0" } } }');
});

describe('a check runs only when something it reads has changed since it passed', SLOW, () => {
  it('is skipped the second time, says since when, and runs again when told to', async () => {
    expect(await go()).toBe(true);
    expect(await go()).toBe(true);
    expect(runs()).toBe(1);
    expect(said.at(-1)).toMatch(/^skipped +tests: nothing it reads has changed since it passed on \d{4}-\d\d-\d\d$/);
    await go(undefined, { all: true });
    expect(runs()).toBe(2);
  });

  it.each([
    ['a file changed', 'src/a.js', 'two'],
    ['a new file, not committed', 'src/c.js', 'new'],
    ['a page it names', 'docs/read.md', 'changed'],
    ['a file git ignores, in its data', 'drives/d.csv', 'longer'],
    ['a library’s version', 'package-lock.json', '{ "packages": { "app": { "version": "1.0.0" }, "node_modules/x": { "version": "1.0.1" } } }'],
  ])('%s: runs again', async (_, path, text) => {
    await go();
    put(path, text);
    await go();
    expect(runs()).toBe(2);
  });

  it.each([
    ['a page it doesn’t name', 'docs/other.md', 'changed'],
    ['a folder it leaves out', 'other/b.js', 'two'],
    ['the package’s own version', 'package.json', '{ "version": "1.0.1", "scripts": {} }'],
    ['its version in the lock file', 'package-lock.json', '{ "packages": { "app": { "version": "1.0.1" }, "node_modules/x": { "version": "1.0.0" } } }'],
  ])('%s: skipped', async (_, path, text) => {
    await go();
    put(path, text);
    await go();
    expect(runs()).toBe(1);
  });

  it('one with nothing named runs every time', async () => {
    const quick = [[{ name: 'quick', run: MARK }]];
    await go(quick);
    await go(quick);
    expect(runs()).toBe(2);
  });
});

describe('what counts as passed', SLOW, () => {
  it('a failure says what it printed, stops the next round, and runs again', async () => {
    const bad = { ...TESTS, run: `node -e "console.log('it broke'); process.exit(1)"` };
    const rounds = [[bad], [{ name: 'after', run: MARK }]];
    expect(await go(rounds)).toBe(false);
    expect(said.join('\n')).toContain('it broke');
    said = [];
    expect(await go(rounds)).toBe(false);
    expect(said[0]).toMatch(/^FAILED/);
    expect(() => runs()).toThrow();
  });

  it('a pass over something that changed meanwhile isn’t kept', async () => {
    const meddled = { ...TESTS, run: `node -e "require('fs').appendFileSync('src/a.js', 'x'); require('fs').appendFileSync('ran.log', 'x')"` };
    await go([[meddled]]);
    await go([[meddled]]);
    expect(runs()).toBe(2);
  });

  it('a folder a check says it reads and that is gone stops everything', async () => {
    await expect(go([[{ ...TESTS, reads: { '.': ['moved'] } }]])).rejects.toThrow('moved');
  });

  it('a dry run runs nothing', async () => {
    await go(undefined, { dry: true });
    expect(said).toEqual([`would run      tests: ${MARK}`]);
    expect(() => runs()).toThrow();
  });
});
