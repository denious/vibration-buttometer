// This repository stands alone: it builds, runs and passes its tests from a fresh clone, and nothing in it comes
// from anywhere else. Fails on an import that leaves the folder, a package that isn't here or on npm, a link to a
// page that isn't here, and a path on somebody's own machine. Publishing can't be undone, so this runs in `npm run verify`.
//
//   node scripts/alone.mjs
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.gradle', '.kotlin', 'recordings', 'capacitor-cordova-android-plugins', 'local', 'worktrees']);
const TEXT = /\.(ts|tsx|mjs|js|json|css|html|md|kt|java|xml|gradle|properties|py|svg|csv)$|(^|[\\/])(LICENSE|\.gitignore|\.gitattributes)$/;
const OWN_PATH = /[A-Za-z]:[\\/]+Users[\\/]|\/(?:home|Users)\/[a-z]|OneDrive|AppData[\\/]/;
const OURS = new Set(['@buttometer/format', '@buttometer/recorder', '@buttometer/app']);

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      // The web build Capacitor copies into the Android project.
      if (!SKIP.has(name) && !path.endsWith(join('main', 'assets'))) yield* files(path);
    } else if (TEXT.test(path) && !/(package-lock|settings\.local)\.json$|CLAUDE\.local\.md$/.test(path)) yield path;
  }
}

const faults = [];
for (const path of files(ROOT)) {
  const name = relative(ROOT, path).split(sep).join('/');
  if (name === 'scripts/alone.mjs') continue;
  readFileSync(path, 'utf8').split('\n').forEach((line, i) => {
    const at = `${name}:${i + 1}`;
    if (OWN_PATH.test(line)) faults.push(`${at}: a path on somebody's own machine`);
    for (const m of line.matchAll(/(?:from\s+|import\s*\(?\s*|new URL\(\s*|require\(\s*)(['"`])([^'"`]+)\1/g)) {
      const to = m[2];
      if (to.startsWith('.') && !resolve(dirname(path), to).startsWith(ROOT + sep)) faults.push(`${at}: ${to} is outside this repository`);
      if (to.startsWith('@buttometer/') && !OURS.has(to.split('/').slice(0, 2).join('/'))) faults.push(`${at}: ${to} isn't in this repository`);
    }
    if (name.endsWith('.md')) {
      for (const m of line.matchAll(/\]\((?!https?:|#|mailto:)([^)#]+)(?:#[^)]*)?\)/g)) if (!existsSync(resolve(dirname(path), m[1]))) faults.push(`${at}: ${m[1]} isn't here`);
    }
    if (/"file:\.\.\/\.\.|"file:\.\.\/(?!format|recorder|app)/.test(line)) faults.push(`${at}: a package from outside this repository`);
  });
}
if (faults.length) {
  console.error(faults.join('\n'));
  process.exit(1);
}
console.log('Nothing here comes from outside this repository.');
