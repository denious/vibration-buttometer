/**
 * Runs checks, each only when something it reads has changed since it last passed on this computer. The list of them is
 * verify.mjs's, in rounds: a round's checks run at the same time, and the next round starts once all of them passed. One is
 *
 *   { name, run, reads, data }
 *
 *   run    the command, from the repository's folder
 *   reads  what it reads, by folder, as git's own paths: { '.': ['.', ':!logo'] } is everything here but logo. Leaving out
 *          what it surely doesn't read is safer than naming what it does: what is forgotten then runs it too often, and
 *          never too seldom. With no `reads` it runs every time, as the quick ones do
 *   data   folders git ignores that it reads, compared by their files' names, sizes and times
 *
 * Two changes run nothing: a page's (.md), unless `reads` names that page, and a package's own version number. What passed
 * is kept in node_modules/.cache, so a fresh clone runs everything.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** The files git knows or would add, or null where there is no git to ask. */
function filesIn(folder, paths) {
  const gone = paths.find((path) => !path.startsWith(':') && !existsSync(join(folder, path)));
  if (gone) throw new Error(`${join(folder, gone)} isn't there, and a check says it reads it`);
  const git = spawnSync('git', ['ls-files', '-co', '--exclude-standard', '-z', '--', ...paths], { cwd: folder, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (git.status !== 0) return null;
  return [...new Set(git.stdout.split('\0'))].filter((f) => f && (!f.endsWith('.md') || paths.includes(f)) && existsSync(join(folder, f))).sort();
}

function contentsOf(path) {
  const bytes = readFileSync(path);
  if (!/[\\/]package(-lock)?\.json$/.test(path)) return bytes;
  const held = JSON.parse(bytes.toString('utf8'));
  delete held.version;
  for (const [at, one] of Object.entries(held.packages ?? {})) if (!at.includes('node_modules/')) delete one.version;
  return JSON.stringify(held);
}

/** What a check reads, as one short text that changes with any of it. Null where it has to run whatever changed. */
export function printOf(root, { run, reads, data = [] }) {
  if (!reads) return null;
  const hash = createHash('sha256').update(`${process.platform} ${process.version} ${run}`);
  for (const [folder, paths] of Object.entries(reads)) {
    const files = filesIn(join(root, folder), paths);
    if (!files) return null;
    for (const file of files) hash.update(`\0${folder}/${file}\0`).update(contentsOf(join(root, folder, file)));
  }
  for (const folder of data.map((name) => join(root, name)).filter((path) => existsSync(path))) {
    for (const name of readdirSync(folder, { recursive: true }).sort()) {
      const file = statSync(join(folder, name));
      if (file.isFile()) hash.update(`\0${name} ${file.size} ${file.mtimeMs}`);
    }
  }
  return hash.digest('hex');
}

function runOne(root, command) {
  return new Promise((done) => {
    const child = spawn(command, { cwd: root, shell: true });
    let out = '';
    for (const from of [child.stdout, child.stderr]) from.setEncoding('utf8').on('data', (text) => (out += text));
    child.on('close', (code) => done({ passed: code === 0, out: out.replace(/\x1b\[[\d;]*m/g, '') }));
  });
}

/** Whether every check passed, now or before. `all` runs each one whatever passed, and `dry` only says which would run. */
export async function verify(root, rounds, { all = false, dry = false, say = console.log } = {}) {
  const kept = join(root, 'node_modules/.cache/checks.json');
  let before = {};
  try {
    before = JSON.parse(readFileSync(kept, 'utf8'));
  } catch {
    // The first run here, or a file cut short: every check runs.
  }
  for (const round of rounds) {
    const due = [];
    for (const check of round) {
      const print = printOf(root, check);
      const last = before[check.name];
      if (!all && print && last?.print === print) say(`skipped        ${check.name}: nothing it reads has changed since it passed on ${last.on}`);
      else due.push({ ...check, print });
    }
    if (dry) {
      for (const check of due) say(`would run      ${check.name}: ${check.run}`);
      continue;
    }
    const failed = [];
    await Promise.all(due.map(async (check) => {
      const began = performance.now();
      const { passed, out } = await runOne(root, check.run);
      const took = `${Math.round((performance.now() - began) / 1000)} s`.padStart(6);
      const counted = /^\s*Tests\s+(.+)$/m.exec(out);
      say(`${passed ? 'passed' : 'FAILED'} ${took}  ${check.name}${counted ? `: ${counted[1].trim()}` : ''}`);
      if (!passed) failed.push(`\n--- ${check.name}: ${check.run}\n${out.trim()}`);
      // Something it reads may have changed while it ran, and then this pass says nothing about what is there now.
      else if (check.print && printOf(root, check) === check.print) {
        before[check.name] = { print: check.print, on: new Date().toLocaleDateString('en-CA') };
        mkdirSync(dirname(kept), { recursive: true });
        writeFileSync(kept, JSON.stringify(before, null, 2));
      }
    }));
    if (failed.length) {
      say(failed.join('\n'));
      return false;
    }
  }
  return true;
}
