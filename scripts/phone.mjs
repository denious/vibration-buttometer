// The phone over USB, for checking the debug app on it: node scripts/phone.mjs <command>
//   ready         whether one phone is connected and lets this computer in; it fails when not, and changes nothing
//   install       install the debug APK built by `npm run apk`, keeping the app's recordings
//   open          open the app
//   screen        the text on screen: the app's own and the system permission dialog's, never another app's
//   tap <text>    tap the element with this text or label (an exact match first, then one that contains
//                 it), or #id a field by its element id; --last taps the last match, such as a popup's
//                 button over the screen's own
//   type <text>   type into the field in focus; --clear empties it first
//   pull          copy every recording on the phone into the folder BUTTOMETER_RECORDINGS names in the environment, or
//                 into recordings/pixel/ under the folder it is run from; debug builds only. After an update from a
//                 build that kept them in the shared storage, open the app once first
//   memory        the app's memory as Google Play counts it, its web view's with it, against Play's thresholds for the
//                 phone's size; it fails when one is over. --every <s> reads it again and again, until Ctrl+C or for
//                 --for <s>, and keeps the highest: start it with the app in front, then record, lock, send
//   log          the app's log since it was last cleared, then clear it
//   eval <js>     run JavaScript in the app's page and print what it resolves to, such as
//                 "Capacitor.Plugins.Recorder.start({ limitSeconds: 20 })"; debug builds only
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { bitmapsIn, commandFor, figuresIn, highestWith, lineOf, processesIn, sampleOf, verdict } from './memory.mjs';

const PACKAGE = 'com.ouspenski.buttometer.debug';
// In the storage only the app can reach: read as the app itself, which a debug build allows.
const FOLDER = 'files/recordings';
const APK = fileURLToPath(new URL('../app/android/app/build/outputs/apk/debug/app-debug.apk', import.meta.url));
// Screens read only from these: a dump of anything else would copy another app's screen.
const READABLE = [PACKAGE, 'com.google.android.permissioncontroller'];

const sdk = process.env.ANDROID_HOME;
const adbPath = sdk && existsSync(join(sdk, 'platform-tools', 'adb.exe')) ? join(sdk, 'platform-tools', 'adb.exe') : 'adb';

function adb(args, { quiet = false } = {}) {
  const r = spawnSync(adbPath, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`adb didn't run: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`adb ${args.join(' ')}: ${(r.stderr || r.stdout).trim()}`);
  if (!quiet && r.stdout.trim()) console.log(r.stdout.trim());
  return r.stdout;
}

function nodes() {
  adb(['shell', 'uiautomator', 'dump', '/sdcard/ui.xml'], { quiet: true });
  const xml = adb(['shell', 'cat', '/sdcard/ui.xml'], { quiet: true });
  adb(['shell', 'rm', '-f', '/sdcard/ui.xml'], { quiet: true });
  const attr = (s, name) => (s.match(new RegExp(` ${name}="([^"]*)"`)) ?? [])[1] ?? '';
  const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  return [...xml.matchAll(/<node [^>]*>/g)]
    .map((m) => ({ text: unescape(attr(m[0], 'text')), desc: unescape(attr(m[0], 'content-desc')), id: attr(m[0], 'resource-id'), pkg: attr(m[0], 'package'), bounds: attr(m[0], 'bounds') }))
    .filter((n) => READABLE.includes(n.pkg) && (n.text || n.desc || n.id));
}

const [command, ...rest] = process.argv.slice(2);
switch (command) {
  case 'ready':
    adb(['get-state']);
    break;
  case 'install':
    if (!existsSync(APK)) throw new Error(`No APK at ${APK}: run npm run apk first.`);
    adb(['install', '-r', APK]);
    break;
  case 'open':
    adb(['shell', 'monkey', '-p', PACKAGE, '-c', 'android.intent.category.LAUNCHER', '1'], { quiet: true });
    break;
  case 'screen':
    for (const n of nodes()) if (n.text || n.desc) console.log(n.text || `[${n.desc}]`);
    break;
  case 'tap': {
    const last = rest[0] === '--last';
    const text = (last ? rest.slice(1) : rest).join(' ');
    const find = () => {
      const all = nodes();
      const pick = (match) => (last ? all.findLast(match) : all.find(match));
      // #name: a field by its element id, which the WebView gives Android whole, as …-name for React's ids
      const n = text.startsWith('#')
        ? pick((x) => x.id === text.slice(1) || x.id.endsWith(`-${text.slice(1)}`))
        : (pick((x) => x.text === text || x.desc === text) ?? pick((x) => x.text.includes(text) || x.desc.includes(text)));
      if (!n) throw new Error(`Nothing with "${text}" on the app's screen or the permission dialog.`);
      return n;
    };
    // The WebView reports what's scrolled out of sight too: scroll it into view first.
    const [w, h] = adb(['shell', 'wm', 'size'], { quiet: true }).match(/(\d+)x(\d+)/).slice(1).map(Number);
    let n = find();
    for (let i = 0; i < 6; i++) {
      const [, y1, , y2] = n.bounds.match(/\d+/g).map(Number);
      const y = (y1 + y2) / 2;
      if (y > h * 0.08 && y < h * 0.95) break;
      const by = Math.max(-h / 2, Math.min(h / 2, y - h / 2));
      adb(['shell', 'input', 'swipe', String(w / 2), String(h / 2 + by / 2), String(w / 2), String(h / 2 - by / 2), '300']);
      spawnSync(process.execPath, ['-e', 'setTimeout(() => {}, 1200)']); // until the fling ends, or the tap only stops it
      n = find();
    }
    const [x1, y1, x2, y2] = n.bounds.match(/\d+/g).map(Number);
    adb(['shell', 'input', 'tap', String(Math.round((x1 + x2) / 2)), String(Math.round((y1 + y2) / 2))]);
    console.log(`tapped "${n.text || n.desc}"`);
    break;
  }
  case 'type': {
    const clear = rest[0] === '--clear';
    const text = (clear ? rest.slice(1) : rest).join(' ');
    if (clear) adb(['shell', 'input', 'keyevent', 'KEYCODE_MOVE_END', ...Array(40).fill('KEYCODE_DEL')]);
    // input text takes %s for a space; the device's shell reads the rest, so quote it there.
    if (text) adb(['shell', `input text '${text.replace(/'/g, '').replace(/ /g, '%s')}'`]);
    // The keyboard covers the screen's lower half: put it away, with Back only while it's up.
    if (/mInputShown=true/.test(adb(['shell', 'dumpsys', 'input_method'], { quiet: true }))) adb(['shell', 'input', 'keyevent', 'KEYCODE_BACK']);
    break;
  }
  case 'pull': {
    const out = resolve(process.env.BUTTOMETER_RECORDINGS || 'recordings/pixel');
    mkdirSync(out, { recursive: true });
    const files = adb(['shell', 'run-as', PACKAGE, 'ls', FOLDER], { quiet: true }).split(/\s+/).filter((f) => f.endsWith('.csv'));
    for (const f of files) {
      const size = Number(adb(['shell', 'run-as', PACKAGE, 'stat', '-c', '%s', `${FOLDER}/${f}`], { quiet: true }));
      const r = spawnSync(adbPath, ['exec-out', 'run-as', PACKAGE, 'cat', `${FOLDER}/${f}`], { maxBuffer: 256 * 1024 * 1024 });
      if (r.error || r.status !== 0 || r.stdout.length !== size) throw new Error(`${f} came over as ${r.stdout?.length ?? 0} bytes of ${size}.`);
      writeFileSync(join(out, f), r.stdout);
    }
    console.log(`${files.length} recording(s) in ${out}`);
    break;
  }
  case 'memory': {
    const seconds = (name) => {
      if (!rest.includes(name)) return null;
      const s = Number(rest[rest.indexOf(name) + 1]);
      if (!(s > 0)) throw new Error(`${name} takes a number of seconds.`);
      return s;
    };
    const every = seconds('--every');
    const end = Date.now() + (seconds('--for') ?? Infinity) * 1000;
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    let processes = [];
    let highest = {};
    let total = null;
    const sample = () => {
      const now = processesIn(adb(['shell', 'dumpsys', 'activity', 'oom'], { quiet: true }), PACKAGE);
      const app = now.find((p) => p.part === 'app');
      if (!app) return null;
      // Out of sight, the web view's process may no longer be tied to the app: it stays the app's once it was seen to be.
      processes = [...now, ...processes.filter((p) => p.part !== 'app' && !now.some((n) => n.pid === p.pid))];
      const figures = figuresIn(adb(['shell', commandFor(processes.map((p) => p.pid))], { quiet: true }));
      total = figures.total;
      return sampleOf(processes, figures, bitmapsIn(adb(['shell', 'dumpsys', 'meminfo', String(app.pid)], { quiet: true })));
    };
    const finish = () => {
      if (total == null) return;
      const { lines, over } = verdict(highest, total);
      console.log(`\n${lines.join('\n')}`);
      if (over) process.exitCode = 1;
    };
    process.on('SIGINT', () => {
      finish();
      process.exit();
    });
    try {
      for (;;) {
        const s = sample();
        if (!s && !every) throw new Error("The app isn't running: npm run phone -- open");
        if (s) highest = highestWith(highest, s);
        console.log(`${new Date().toTimeString().slice(0, 8)}  ${s ? lineOf(s) : "the app isn't running"}`);
        if (!every || Date.now() + every * 1000 > end) break;
        await wait(every * 1000);
      }
    } catch (e) {
      await wait(200); // Ctrl+C stops adb too, and is heard only after it
      finish(); // a cable pulled out loses nothing of what was read
      throw e;
    }
    finish();
    break;
  }
  case 'log':
    adb(['logcat', '-d', '-s', 'Capacitor:V', 'Capacitor/Console:V', 'AndroidRuntime:E']);
    adb(['logcat', '-c'], { quiet: true });
    break;
  case 'eval': {
    // A debug build's WebView answers Chrome's DevTools protocol on a socket named for the app's process.
    const pid = adb(['shell', 'pidof', PACKAGE], { quiet: true }).trim();
    const port = '9223';
    adb(['forward', `tcp:${port}`, `localabstract:webview_devtools_remote_${pid}`], { quiet: true });
    try {
      const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = pages.find((p) => p.type === 'page');
      if (!page) throw new Error("The app's page isn't open.");
      const ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((ok, fail) => {
        ws.onopen = ok;
        ws.onerror = () => fail(new Error("Couldn't reach the app's page."));
      });
      const reply = new Promise((ok) => {
        ws.onmessage = (m) => {
          const d = JSON.parse(m.data);
          if (d.id === 1) ok(d.result);
        };
      });
      const expression = rest.join(' ');
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
      const r = await reply;
      ws.close();
      if (r.exceptionDetails) {
        console.error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        process.exitCode = 1;
      } else {
        console.log(JSON.stringify(r.result.value ?? null, null, 1));
      }
    } finally {
      adb(['forward', '--remove', `tcp:${port}`], { quiet: true });
    }
    break;
  }
  default:
    console.error('usage: node scripts/phone.mjs ready | install | open | screen | tap [--last] <text> | type [--clear] <text> | pull | memory [--every <s>] [--for <s>] | log | eval <js>');
    process.exit(2);
}
