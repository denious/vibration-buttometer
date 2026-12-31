// Every check and test of this repository, before a push. The long ones are skipped where nothing they read has changed
// since they last passed on this computer (checks.mjs); GitHub's machine is always a clean one, so there all of them run.
//
//   npm run verify             what has to run
//   npm run verify -- --all    every one, whatever passed before
//   npm run verify -- --dry    only says which would run
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { verify } from './checks.mjs';

const ROUNDS = [
  // Quick, so every time. The type check also builds the recorder's side in TypeScript, and a clean copy has none until
  // then: whatever builds or imports the app comes after this round.
  [
    { name: 'stands alone', run: 'npm run alone' },
    { name: 'design system', run: 'npm run design' },
    { name: 'types', run: 'npm run typecheck' },
  ],
  [
    { name: 'licenses', run: 'npm run notices -- --check' },
    { name: 'web build', run: 'npm run build -w @buttometer/app' },
    { name: 'TypeScript tests', run: 'npm test', reads: { '.': ['.', 'docs/navigation.md', ':!recorder/android', ':!.github'] } },
  ],
  [{ name: 'Kotlin tests', run: 'npm run test:android', reads: { '.': ['.', ':!app/src', ':!app/public', ':!format', ':!fixtures/answers', ':!design', ':!logo', ':!.github', ':!*.test.mjs'] } }],
];

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const passed = await verify(root, ROUNDS, { all: process.argv.includes('--all'), dry: process.argv.includes('--dry') });
process.exit(passed ? 0 : 1);
