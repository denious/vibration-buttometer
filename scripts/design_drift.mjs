// The design system's check: every color, type size, weight, spacing and radius in the given files is a token
// of the newest design folder's tokens.css, or a value its drift.json already lists. docs/design/system.md owns the rules.
//
//   node scripts/design_drift.mjs                      the newest design folder's Phone.dc.html
//   node scripts/design_drift.mjs --save               the same, and write what is written out as the allowed list
//   node scripts/design_drift.mjs --allowed <json> <file>...   other files, such as the app's styles, against their own list
//   node scripts/design_drift.mjs --json               the report as JSON
//
// Exits 1 when a value is written out that the allowed list doesn't hold, or more often than it holds it,
// or when a var() names no token.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const CATEGORIES = ['color', 'size', 'weight', 'space', 'radius'];
/** Custom properties that are no tokens: set where they are used. */
const LOCAL_VARS = new Set(['ts']);

/** The newest design/package-v<N>/, by version number. */
export function newestPackage(root = ROOT) {
  const versions = readdirSync(join(root, 'design'))
    .map((name) => ({ name, v: /^package-v(\d+(?:\.\d+)*)$/.exec(name) }))
    .filter((x) => x.v)
    .map((x) => ({ name: x.name, parts: x.v[1].split('.').map(Number) }));
  versions.sort((a, b) => {
    for (let i = 0; i < Math.max(a.parts.length, b.parts.length); i++) {
      const d = (a.parts[i] || 0) - (b.parts[i] || 0);
      if (d) return d;
    }
    return 0;
  });
  return join(root, 'design', versions[versions.length - 1].name);
}

/** A token's category, from its name: text-, weight-, space-, radius-; anything else is a color. */
export function categoryOf(name) {
  if (name.startsWith('text-')) return 'size';
  if (name.startsWith('weight-')) return 'weight';
  if (name.startsWith('space-')) return 'space';
  if (name.startsWith('radius-')) return 'radius';
  return 'color';
}

/** tokens.css as { name: { value, category } }. */
export function parseTokens(css) {
  const tokens = {};
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
    tokens[m[1]] = { value: m[2].trim(), category: categoryOf(m[1]) };
  }
  return tokens;
}

/** The text with everything between a `system:off` and the next `system:on` blanked, line numbers kept. */
export function withoutOff(text) {
  let off = false;
  return text
    .split('\n')
    .map((line) => {
      if (line.includes('system:off')) { off = true; return ''; }
      if (line.includes('system:on')) { off = false; return ''; }
      return off ? '' : line;
    })
    .join('\n');
}

const SPACE_PROPS = '(?:gap|row-gap|column-gap|padding(?:-(?:top|right|bottom|left|inline|block))?|margin(?:-(?:top|right|bottom|left|inline|block))?)';

/**
 * What one file uses: per category, the tokens used and the values written out, each with its lines.
 * A value the page computes (`{{ }}` in a board) is left out; so are 0 and a 1px hairline in spacing.
 */
export function scan(text, tokens) {
  const use = Object.fromEntries(CATEGORIES.map((c) => [c, { tokens: new Map(), written: new Map() }]));
  const unknown = new Map();
  const add = (map, key, line) => { if (!map.has(key)) map.set(key, []); map.get(key).push(line); };
  withoutOff(text).split('\n').forEach((line, i) => {
    const n = i + 1;
    for (const m of line.matchAll(/var\(--([\w-]+)/g)) {
      if (LOCAL_VARS.has(m[1])) continue;
      const token = tokens[m[1]];
      if (token) add(use[token.category].tokens, m[1], n);
      else add(unknown, m[1], n);
    }
    // color: a hex or a color function anywhere, in a style or in a script's string
    for (const m of line.matchAll(/#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![\w-])/g)) add(use.color.written, m[0].toUpperCase(), n);
    for (const m of line.matchAll(/\b(?:rgba?|hsla?|oklch|oklab|color-mix)\([^)]*\)/g)) add(use.color.written, m[0].replace(/\s+/g, ' '), n);
    const declarations = (props) => [...line.matchAll(new RegExp('(?<![\\w-])' + props + '\\s*:\\s*([^;"}]+)', 'g'))].map((m) => m[1]).filter((v) => !v.includes('{{'));
    for (const value of declarations('font-size')) {
      const literal = value.replace(/var\([^)]*\)/g, '').match(/-?\d*\.?\d+(?:px|rem|em|pt)/);
      if (literal) add(use.size.written, literal[0], n);
    }
    for (const value of declarations('font-weight')) {
      const literal = value.replace(/var\([^)]*\)/g, '').match(/\b(?:\d{3}|bold|bolder|lighter)\b/);
      if (literal) add(use.weight.written, literal[0], n);
    }
    for (const value of declarations(SPACE_PROPS)) {
      for (const m of value.replace(/var\([^)]*\)/g, '').matchAll(/-?\d*\.?\d+(?:px|rem|em)/g)) {
        if (m[0] !== '1px' && m[0] !== '-1px' && parseFloat(m[0]) !== 0) add(use.space.written, m[0], n);
      }
    }
    for (const value of declarations('border(?:-(?:top|bottom)-(?:left|right))?-radius')) {
      for (const m of value.replace(/var\([^)]*\)/g, '').matchAll(/\d*\.?\d+(?:px|rem|em|%)/g)) {
        if (parseFloat(m[0]) !== 0) add(use.radius.written, m[0], n);
      }
    }
  });
  return { use, unknown };
}

/** The scans of several files as one report: per category the uses on a token, the uses written out, and each written value. */
export function report(files, tokens, root = ROOT) {
  const categories = Object.fromEntries(CATEGORIES.map((c) => [c, { tokensDefined: 0, tokensUsed: new Set(), onToken: 0, written: 0, values: {} }]));
  for (const t of Object.values(tokens)) categories[t.category].tokensDefined++;
  const unknown = {};
  for (const file of files) {
    const name = relative(root, file).replace(/\\/g, '/');
    const { use, unknown: bad } = scan(readFileSync(file, 'utf8'), tokens);
    for (const c of CATEGORIES) {
      for (const [token, lines] of use[c].tokens) { categories[c].tokensUsed.add(token); categories[c].onToken += lines.length; }
      for (const [value, lines] of use[c].written) {
        categories[c].written += lines.length;
        const v = (categories[c].values[value] ||= { count: 0, at: [] });
        v.count += lines.length;
        v.at.push(...lines.map((l) => name + ':' + l));
      }
    }
    for (const [token, lines] of bad) (unknown[token] ||= []).push(...lines.map((l) => name + ':' + l));
  }
  let on = 0, all = 0;
  for (const c of CATEGORIES) {
    const k = categories[c];
    k.unused = Object.keys(tokens).filter((t) => tokens[t].category === c && !k.tokensUsed.has(t));
    k.tokensUsed = k.tokensUsed.size;
    k.share = k.onToken + k.written ? k.onToken / (k.onToken + k.written) : 1;
    on += k.onToken; all += k.onToken + k.written;
  }
  return { categories, unknown, score: all ? Math.round((100 * on) / all) : 100 };
}

/** How near two values of a category must be to be listed as a pair to look at: a color by its distance in RGB, a length in px. */
const CLOSE = { color: 30, size: 1, radius: 2 };
function rgbOf(value) {
  const m = /^#([0-9a-f]{6})$/i.exec(value);
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null;
}
/**
 * Pairs of values close enough that they may be one role or one step: tokens by name, written values as written.
 * It judges nothing: two close values can be two roles, as a ground and the surface on it are.
 */
export function closePairs(tokens, rep) {
  const out = {};
  for (const c of Object.keys(CLOSE)) {
    const items = Object.entries(tokens).filter(([, t]) => t.category === c).map(([name, t]) => ({ label: '--' + name, value: t.value }))
      .concat(Object.keys(rep.categories[c].values).map((v) => ({ label: v, value: v })));
    const at = (x) => (c === 'color' ? rgbOf(x.value) : /px$/.test(x.value) ? [parseFloat(x.value)] : null);
    out[c] = [];
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = at(items[i]), b = at(items[j]);
        if (!a || !b) continue;
        const d = Math.hypot(...a.map((x, k) => x - b[k]));
        if (d <= CLOSE[c]) out[c].push([items[i].label, items[j].label]);
      }
    }
  }
  return out;
}

/** What a report writes out, as the allowed list keeps it: { category: { value: count } }. */
export function allowedFrom(rep) {
  return Object.fromEntries(CATEGORIES.map((c) => [c, Object.fromEntries(Object.entries(rep.categories[c].values).sort().map(([v, x]) => [v, x.count]))]));
}

/** Each way the report breaks the allowed list: a new value, a value used more often, a var() that names no token. */
export function failures(rep, allowed) {
  const out = [];
  for (const c of CATEGORIES) {
    for (const [value, x] of Object.entries(rep.categories[c].values)) {
      const was = (allowed[c] || {})[value] || 0;
      if (x.count > was) out.push(`${c}: ${value} is written out ${x.count} times, the allowed list holds ${was}: ${x.at.join(', ')}`);
    }
  }
  for (const [token, at] of Object.entries(rep.unknown)) out.push(`var(--${token}) names no token: ${at.join(', ')}`);
  return out;
}

function print(rep, files, tokensFile, close) {
  const pct = (x) => Math.round(100 * x) + '%';
  console.log(`Tokens: ${relative(ROOT, tokensFile).replace(/\\/g, '/')}`);
  console.log(`Files: ${files.map((f) => relative(ROOT, f).replace(/\\/g, '/')).join(', ')}\n`);
  console.log('category  tokens  on a token  written out  share');
  for (const c of CATEGORIES) {
    const k = rep.categories[c];
    console.log(`${c.padEnd(9)} ${String(k.tokensDefined).padStart(6)}  ${String(k.onToken).padStart(10)}  ${String(k.written).padStart(11)}  ${pct(k.share).padStart(5)}`);
  }
  console.log(`\nScore: ${rep.score} of 100, the share of all uses that are on a token.\n`);
  for (const c of CATEGORIES) {
    const k = rep.categories[c];
    const values = Object.entries(k.values).sort((a, b) => b[1].count - a[1].count);
    if (values.length) console.log(`${c}, written out: ${values.map(([v, x]) => `${v} ×${x.count}`).join(', ')}`);
    if (k.unused.length) console.log(`${c}, tokens no file uses: ${k.unused.map((t) => '--' + t).join(', ')}`);
    if (close[c] && close[c].length) console.log(`${c}, close pairs: ${close[c].map((p) => p.join(' and ')).join('; ')}`);
  }
}

function main(argv) {
  const args = argv.slice();
  const flag = (name) => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
  const option = (name) => { const i = args.indexOf(name); if (i < 0) return null; return args.splice(i, 2)[1]; };
  const save = flag('--save');
  const json = flag('--json');
  const pkg = newestPackage();
  const tokensFile = join(pkg, 'tokens.css');
  const allowedFile = resolve(option('--allowed') || join(pkg, 'drift.json'));
  const files = (args.length ? args : [join(pkg, 'Phone.dc.html')]).map((f) => resolve(f));
  const tokens = parseTokens(readFileSync(tokensFile, 'utf8'));
  const rep = report(files, tokens);
  if (save) writeFileSync(allowedFile, JSON.stringify(allowedFrom(rep), null, 2) + '\n');
  const allowed = existsSync(allowedFile) ? JSON.parse(readFileSync(allowedFile, 'utf8')) : {};
  const failed = failures(rep, allowed);
  const close = closePairs(tokens, rep);
  if (json) console.log(JSON.stringify({ score: rep.score, categories: rep.categories, close: close, unknown: rep.unknown, failures: failed }, null, 2));
  else {
    print(rep, files, tokensFile, close);
    if (failed.length) console.log('\nNot allowed:\n' + failed.map((f) => '  ' + f).join('\n'));
    else console.log(`\nNothing written out beyond ${relative(ROOT, allowedFile).replace(/\\/g, '/')}.`);
  }
  process.exitCode = failed.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
