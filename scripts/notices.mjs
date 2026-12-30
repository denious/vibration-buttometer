// The libraries that ship in the app, each with its version, its license and its copyright line: app/src/notices.json,
// which the licenses screen draws. It is made from what really ships, never from a list kept by hand:
//
//   the web build        the packages whose code or files are in it, the font among them, asked of the build itself
//   Capacitor's native   the projects of app/android/capacitor.settings.gradle that come from a package
//   the Android build    the libraries of the release's runtime class path, as app/android/app/gradle.lockfile has them
//
//   node scripts/notices.mjs            writes the lock file and the list, and says whose license came from elsewhere.
//                                       It runs Gradle, and reads the libraries where Gradle keeps them
//   node scripts/notices.mjs --check    fails when the list isn't what ships: no Gradle, no network, a few seconds.
//                                       The release build holds the lock file itself to what it resolves
//
// The libraries that build and test the app aren't in it. A license this file doesn't know stops it, since somebody has
// to read whether it may ship.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LIST = join(ROOT, 'app/src/notices.json');
const LOCK = join(ROOT, 'app/android/app/gradle.lockfile');
const SETTINGS = join(ROOT, 'app/android/capacitor.settings.gradle');

/** The licenses that may ship, by the names packages give them, and the name the screen shows. */
const LICENSES = [
  [/^MIT( License)?$|^The MIT License$/i, 'MIT License'],
  [/^0BSD$/, 'BSD Zero Clause License'],
  [/^OFL-1\.1$/, 'SIL Open Font License 1.1'],
  [/^(The )?Apache(-2\.0$| (Software )?License,? (Version )?2\.0$)/i, 'Apache License 2.0'],
];

/**
 * The copyright lines of libraries whose own files hold none, and whose description doesn't say since when either: each
 * read by hand in the library's source, at the version that ships. Another version stops the list until its own is read.
 */
const RAW = 'https://raw.githubusercontent.com';
const COPYRIGHT = {
  'org.jetbrains.kotlin:kotlin-stdlib': ['2.2.10', 'Copyright 2010-2024 JetBrains s.r.o. and Kotlin Programming Language contributors.', `${RAW}/JetBrains/kotlin/v2.2.10/license/COPYRIGHT_HEADER.txt`],
  'org.jetbrains.kotlinx:kotlinx-coroutines-android': ['1.9.0', 'Copyright 2016-2024 JetBrains s.r.o and contributors', `${RAW}/Kotlin/kotlinx.coroutines/1.9.0/license/NOTICE.txt`],
  'org.jetbrains.kotlinx:kotlinx-coroutines-core-jvm': ['1.9.0', 'Copyright 2016-2024 JetBrains s.r.o and contributors', `${RAW}/Kotlin/kotlinx.coroutines/1.9.0/license/NOTICE.txt`],
  'org.jetbrains.kotlinx:kotlinx-serialization-core-jvm': ['1.7.3', 'Copyright 2017-2019 JetBrains s.r.o and respective authors and developers', `${RAW}/Kotlin/kotlinx.serialization/v1.7.3/license/NOTICE.txt`],
  'org.jetbrains:annotations': ['23.0.0', 'Copyright 2000-2021 JetBrains s.r.o.', `${RAW}/JetBrains/java-annotations/23.0.0/common/src/main/java/org/jetbrains/annotations/Contract.java`],
  'org.jspecify:jspecify': ['1.0.0', 'Copyright 2018-2020 The JSpecify Authors.', `${RAW}/jspecify/jspecify/v1.0.0/src/main/java/org/jspecify/annotations/Nullable.java`],
  'com.google.guava:listenablefuture': ['1.0', 'Copyright (C) 2007 The Guava Authors', `${RAW}/google/guava/v33.0.0/futures/listenablefuture1/src/com/google/common/util/concurrent/ListenableFuture.java`],
};
function readByHand(name, version) {
  if (!COPYRIGHT[name]) return undefined;
  const [at, line, source] = COPYRIGHT[name];
  if (at !== version) throw new Error(`${name} is ${version} now, and its copyright line was read at ${at}, in ${source}. Read it again there, then put both in COPYRIGHT in scripts/notices.mjs.`);
  return line;
}

export function licenseNamed(name, of) {
  const known = LICENSES.find(([pattern]) => pattern.test(name.trim()));
  if (!known) throw new Error(`${of} is under "${name}", which scripts/notices.mjs doesn't know. Read whether it may ship, then add it there.`);
  return known[1];
}

/** A license file in two: its copyright lines, with what stands right under one, and the text they leave, without the license's bare name on top. */
export function split(file) {
  const notice = [], text = [];
  let copyright = false;
  for (const line of file.replace(/\r/g, '').split('\n').map((l) => l.trimEnd())) {
    copyright = line !== '' && (copyright || /^\s*Copyright (\(c\)|©|\d{4})/i.test(line));
    (copyright ? notice : text).push(line);
  }
  return {
    // A font's file names each of its parts on one line: the same authors once are enough.
    notice: [...new Set(notice.flatMap((l) => l.trim().split(/\s+\S+\.(?:ttf|otf): /)))].join('\n'),
    text: text.join('\n').replace(/^\s*(The )?MIT License( \(MIT\))?\n/i, '').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\s+$/g, ''),
  };
}

/** The words of a license alone, to tell whether two files hold the same one: Apache's ends before its appendix. */
export const wordsOf = (text) => text.split('END OF TERMS AND CONDITIONS')[0].replace(/["'“”‘’]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** The libraries a lock file holds for the release, as { group, artifact, version }. */
export function lockedIn(lock) {
  return lock.split('\n').map((l) => /^([^:#=]+):([^:]+):([^=]+)=(.*)$/.exec(l.trim())).filter((m) => m && m[4].split(',').includes('releaseRuntimeClasspath'))
    .map(([, group, artifact, version]) => ({ group, artifact, version }));
}
/** Those of them with something in them: a -bom only lists versions, and a library made for several platforms only points at its -jvm or -android one. */
export function shipping(locked) {
  const names = new Set(locked.map((l) => `${l.group}:${l.artifact}`));
  return locked.filter((l) => !l.artifact.endsWith('-bom') && !['-jvm', '-android'].some((p) => names.has(`${l.group}:${l.artifact}${p}`)));
}

/** The files in a zip, such as an .aar or a .jar, whose names fit, as { name: text }. */
export function unzipped(zip, fits) {
  const out = {};
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip');
  let at = zip.readUInt32LE(end + 16);
  for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
    const [method, size, name, extra, comment, start] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
    const path = zip.toString('utf8', at + 46, at + 46 + name);
    if (fits(path)) {
      const from = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28);
      const packed = zip.subarray(from, from + size);
      out[path] = (method === 8 ? inflateRawSync(packed) : packed).toString('utf8');
    }
    at += 46 + name + extra + comment;
  }
  return out;
}

/** A package of npm's, from its folder. */
function fromPackage(folder) {
  const { name, version, license } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
  const files = readdirSync(folder);
  const read = (pattern) => files.filter((f) => pattern.test(f)).map((f) => split(readFileSync(join(folder, f), 'utf8')));
  const [own] = read(/^(LICENSE|LICENCE|COPYING)(\.(txt|md))?$/i);
  // Where the license has no copyright line of its own, a file beside it does.
  const notice = own?.notice || read(/^(NOTICE|CopyrightNotice)(\.(txt|md))?$/i).map((f) => f.notice).find(Boolean) || readByHand(name, version);
  return { name, version, license: licenseNamed(String(license), name), notice, text: own?.text, noticeFrom: own?.notice ? 'its own' : 'another file of it' };
}

/** The folder of the package a file belongs to; nothing for a file of ours. */
function packageOf(file) {
  const path = file.replaceAll('\\', '/').replace(/^\0/, '').split('?')[0];
  const at = path.lastIndexOf('/node_modules/');
  if (at < 0) return null;
  const [a, b] = path.slice(at + 14).split('/');
  return join(path.slice(0, at), 'node_modules', a.startsWith('@') ? `${a}/${b}` : a);
}

/** The packages in the web build: whatever has code left in it, or a file beside it. Nothing is written. */
async function inWebBuild() {
  const { build } = await import('vite');
  const app = join(ROOT, 'app');
  const { output } = await build({ root: app, configFile: join(app, 'vite.config.ts'), logLevel: 'error', build: { write: false } });
  const files = output.flatMap((o) => (o.type === 'chunk' ? Object.entries(o.modules).filter(([, m]) => m.renderedLength > 0).map(([id]) => id) : (o.originalFileNames ?? []).map((f) => resolve(app, f))));
  return files.map(packageOf).filter(Boolean);
}

/** Capacitor's own native projects, which come with their packages and aren't in the lock file. */
function nativeProjects() {
  return [...readFileSync(SETTINGS, 'utf8').matchAll(/new File\('([^']+)'\)/g)].map((m) => packageOf(resolve(ROOT, 'app/android', m[1]))).filter(Boolean);
}

/** What Gradle keeps of a library, by its path on this machine. */
function keptByGradle(group, artifact, version) {
  const folder = join(process.env.GRADLE_USER_HOME ?? join(homedir(), '.gradle'), 'caches/modules-2/files-2.1', group, artifact, version);
  return readdirSync(folder).flatMap((d) => readdirSync(join(folder, d)).map((f) => join(folder, d, f)));
}
const inside = (xml, t) => new RegExp(`<${t}>\\s*([\\s\\S]*?)\\s*</${t}>`).exec(xml)?.[1];
/** A library's description of itself; what it leaves out stands in its parent's. */
function describedBy(group, artifact, version) {
  const pom = readFileSync(keptByGradle(group, artifact, version).find((f) => f.endsWith('.pom')), 'utf8').replace(/<dependencies>[\s\S]*?<\/dependencies>/g, '');
  const parent = inside(pom, 'parent');
  const above = parent ? describedBy(inside(parent, 'groupId'), inside(parent, 'artifactId'), inside(parent, 'version')) : {};
  return {
    license: inside(inside(pom, 'licenses') ?? '', 'name') ?? above.license,
    year: inside(pom, 'inceptionYear') ?? above.year,
    who: inside(inside(pom, 'organization') ?? '', 'name') ?? inside(inside(pom, 'developers') ?? '', 'name') ?? above.who,
  };
}

/** A library of the Android build, from where Gradle keeps it. */
function fromGradle({ group, artifact, version }) {
  const name = `${group}:${artifact}`;
  const library = keptByGradle(group, artifact, version).find((f) => /\.(aar|jar)$/.test(f) && !/-(sources|javadoc)\.jar$/.test(f));
  if (!library) throw new Error(`${name} ${version} isn't where Gradle keeps libraries: build the release once, then try again.`);
  const files = Object.entries(unzipped(readFileSync(library), (p) => /(^|\/)(LICENSE|LICENCE|NOTICE|COPYING)(\.(txt|md))?$/i.test(p)));
  const own = files.filter(([p]) => !/NOTICE/i.test(p)).map(([, t]) => split(t))[0];
  const noted = files.filter(([p]) => /NOTICE/i.test(p)).map(([, t]) => t.replace(/\r/g, '').trim())[0];
  const { license, year, who } = describedBy(group, artifact, version);
  if (!license) throw new Error(`${name} ${version} names no license.`);
  const [notice, noticeFrom] = noted || own?.notice ? [noted || own.notice, 'its own']
    : COPYRIGHT[name] ? [readByHand(name, version), 'its source, read by hand']
    : [year && who && `Copyright ${year} ${who}`, 'its description, which says since when and whose it is'];
  return { name, version, license: licenseNamed(license, name), notice, text: own?.text, noticeFrom };
}

/** The list as the app reads it. One text a license: a file whose words differ from the others' stops it. */
export function listOf(found) {
  const libraries = [...found].sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));
  const licenses = {};
  for (const l of libraries) {
    if (!l.notice) throw new Error(`${l.name} has no copyright line: add its source's to COPYRIGHT in scripts/notices.mjs.`);
    if (!l.text) continue;
    if (!licenses[l.license]) licenses[l.license] = l.text;
    else if (wordsOf(licenses[l.license]) !== wordsOf(l.text)) throw new Error(`${l.name}'s ${l.license} has other words than the one before it: it needs a name of its own.`);
  }
  for (const l of libraries) if (!licenses[l.license]) throw new Error(`No library here ships the text of the ${l.license}, and ${l.name} needs it.`);
  return { libraries: libraries.map(({ name, version, license, notice }) => ({ name, version, license, notice })), licenses };
}

/** What is wrong with the list: against the packages here, and against the lock file for the Android build's. */
export function faultsIn(list, packages, locked) {
  const faults = [];
  const wanted = new Map([...packages.map((p) => [p.name, p]), ...locked.map((l) => [`${l.group}:${l.artifact}`, { version: l.version }])]);
  for (const l of list.libraries) {
    const w = wanted.get(l.name);
    if (!w) faults.push(`${l.name} is in the list and doesn't ship`);
    else if (w.version !== l.version) faults.push(`${l.name} ships as ${w.version}, and the list has ${l.version}`);
    else if (w.license && (w.license !== l.license || w.notice !== l.notice || (w.text && wordsOf(w.text) !== wordsOf(list.licenses[l.license] ?? '')))) faults.push(`${l.name}'s license isn't as its package has it`);
    if (!l.notice || !list.licenses[l.license]) faults.push(`${l.name} has no copyright line or no license text`);
    wanted.delete(l.name);
  }
  for (const [name, w] of wanted) faults.push(`${name} ${w.version} ships, and isn't in the list`);
  return faults;
}

async function main(checking) {
  if (!checking) {
    const r = spawnSync(process.execPath, ['scripts/gradlew.mjs', 'app/android', ':app:dependencies', '--configuration', 'releaseRuntimeClasspath', '--write-locks', '--quiet'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
    if (r.status !== 0) throw new Error(`Gradle didn't write ${LOCK}`);
  }
  const packages = [...new Set([...(await inWebBuild()), ...nativeProjects()])].map(fromPackage);
  const locked = shipping(lockedIn(readFileSync(LOCK, 'utf8')));
  if (checking) {
    const faults = existsSync(LIST) ? faultsIn(JSON.parse(readFileSync(LIST, 'utf8')), packages, locked) : ['it isn’t there'];
    if (faults.length) throw new Error(`app/src/notices.json is out of date: npm run notices writes it.\n  ${faults.join('\n  ')}`);
    console.log(`The licenses list is what ships: ${packages.length + locked.length} libraries.`);
    return;
  }
  const found = [...packages, ...locked.map(fromGradle)];
  const list = listOf(found);
  writeFileSync(LIST, `${JSON.stringify(list, null, 2)}\n`);
  console.log(`${list.libraries.length} libraries in app/src/notices.json, under ${Object.keys(list.licenses).join(', ')}.`);
  const none = found.filter((f) => !f.text);
  if (none.length) console.log(`\nThey ship no license text, so they show the same license's from another library:\n  ${none.map((f) => `${f.name} (${f.license})`).join('\n  ')}`);
  for (const from of new Set(found.map((f) => f.noticeFrom))) if (from !== 'its own') console.log(`\nTheir copyright line is from ${from}:\n  ${found.filter((f) => f.noticeFrom === from).map((f) => `${f.name}: ${f.notice}`).join('\n  ')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv.includes('--check')).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
