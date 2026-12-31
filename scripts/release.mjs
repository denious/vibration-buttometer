// The app bundle for testers or a store, unsigned: node scripts/release.mjs [--try]
// It is made only from its version's tag, the commit that was tried on a phone, with nothing changed beside it, so that
// anyone can compare the app on their phone with its code (docs/architecture.md, "The version"). --try skips that, to try the store build on a
// phone; such a build goes to nobody. VITE_SERVER is the server's address, as for `npm run apk`.
// Signing is a step of its own, by hand, since the key and its password are no business of the build's.
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { dexIn, tooMuch } from './dex.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'app/android/app/build/outputs');
const trying = process.argv.includes('--try');

function run(command, args, { quiet = false } = {}) {
  // npm is a script on Windows, and only a shell runs those; nothing here comes from outside this file.
  const script = command === 'npm' || command === 'npx';
  const r = spawnSync(script ? [command, ...args].join(' ') : command, script ? [] : args, { cwd: ROOT, encoding: 'utf8', shell: script, stdio: quiet ? 'pipe' : 'inherit' });
  if (r.status !== 0) stop(`${command} ${args.join(' ')} failed${quiet ? `: ${r.stderr.trim()}` : ''}`);
  return (r.stdout ?? '').trim();
}
const git = (...args) => run('git', args, { quiet: true });
function stop(why) {
  console.error(`No release: ${why}`);
  process.exit(1);
}

const server = process.env.VITE_SERVER ?? '';
if (!/^https:\/\/[a-z0-9.-]+$/.test(server)) stop('VITE_SERVER has to be the server’s address, https:// and the name alone');
const { version } = JSON.parse(readFileSync(join(ROOT, 'app/package.json'), 'utf8'));
const tag = `v${version}`;

if (!trying) {
  if (git('status', '--porcelain')) stop('something here is changed and not committed');
  git('fetch', '--tags', 'origin');
  if (spawnSync('git', ['merge-base', '--is-ancestor', 'HEAD', 'origin/main'], { cwd: ROOT }).status !== 0) stop('this commit isn’t on GitHub yet');
  const tagged = spawnSync('git', ['rev-parse', '--verify', '--quiet', `${tag}^{commit}`], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  if (!tagged) stop(`${tag} has no tag. A version is tagged once it has been tried on a phone, and that very one goes out`);
  if (tagged !== git('rev-parse', 'HEAD')) stop(`${tag} is another commit. To release that one: git checkout ${tag}`);
  run('npm', ['run', 'verify', '--', '--all']);
}

// Nothing of an earlier build may be taken for this one.
for (const kind of ['bundle/release', 'apk/release']) rmSync(join(OUT, kind), { recursive: true, force: true });
run('npm', ['run', 'build']);
run('npx', ['-w', '@buttometer/app', 'cap', 'sync', 'android']);
run(process.execPath, ['scripts/gradlew.mjs', 'app/android', ':app:bundleRelease', ...(trying ? [':app:assembleRelease'] : [])]);

const bundle = join(OUT, 'bundle/release/app-release.aab');
const dex = dexIn(readFileSync(bundle));
const over = tooMuch(dex);
if (over) stop(over);
console.log(`
${trying ? 'A build to try, for nobody else' : `Version ${version}, from commit ${git('rev-parse', '--short', 'HEAD')}`}: ${(statSync(bundle).size / 1e6).toFixed(1)} MB, ${(dex / 1e6).toFixed(2)} MB of DEX unpacked, calling ${server}
${bundle}`);
if (!trying) {
  console.log(`
Next: sign it     jarsigner -keystore <the upload key's file> "${bundle}" upload`);
}
