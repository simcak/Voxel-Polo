// The automatic part of the review (docs/REVIEW_CHECKLIST.md):  npm run review
// 1. files no entry point reaches through imports, 2. exports nothing uses (the shared contract is exempt: it is an
// API), 3. the same one-line helper defined in several files, 4. files over the length limit.
// Exits with 1 when 1 or 2 found something; 3 and 4 are hints for the reviewer.
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, normalize } from 'node:path';

const MAX_LINES = 600;
const MIN_HELPER_LENGTH = 25; // characters of a one-line helper body worth comparing
const ENTRY = [/^src\/main\.js$/, /^(build|dev|review)\.mjs$/, /^eslint\.config\.js$/, /^server\/(lan|chain\/setup)\.mjs$/, /^shared\/src\/index\.js$/, /\.test\.js$/, /^src\/test\/e2e\//];
// Loaded by name at run time, not imported: server content (content/loader.js) and the JSON fixtures.
const LOADED_BY_NAME = [/^server\/content\/[^/]+\.json$/, /^shared\/fixtures\//, /^server\/db\/migrations\//];
const CONTRACT = /^shared\/src\//;

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  .split('\n').filter((f) => /\.(m?js|json)$/.test(f) && !/(^|\/)(dist|node_modules)\//.test(f) && !/package(-lock)?\.json$|[jt]sconfig\.json$/.test(f));
const code = files.filter((f) => /\.m?js$/.test(f));
const source = Object.fromEntries(code.map((f) => [f, readFileSync(f, 'utf8')]));

// ── 1. Unreachable files ──
const SPEC = /(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]|import\s*\(\s*['"](\.[^'"]+)['"]\s*\)|import\s+['"](\.[^'"]+)['"]/g;
const resolve = (from, spec) => {
  const p = normalize(join(dirname(from), spec));
  return existsSync(p) ? p : `${p}.js`;
};
const reached = new Set();
const stack = files.filter((f) => ENTRY.some((r) => r.test(f)));
while (stack.length) {
  const f = stack.pop();
  if (reached.has(f)) continue;
  reached.add(f);
  for (const m of (source[f] ?? '').matchAll(SPEC)) stack.push(resolve(f, m[1] ?? m[2] ?? m[3]));
}
const unreachable = files.filter((f) => !reached.has(f) && !LOADED_BY_NAME.some((r) => r.test(f)));

// ── 2. Dead exports ──
const DECL = /export\s+(?:async\s+)?(?:function\*?|class|const|let)\s+([A-Za-z_$][\w$]*)/g;
const dead = [];
for (const f of code.filter((x) => !CONTRACT.test(x))) {
  for (const [, name] of source[f].matchAll(DECL)) {
    const pattern = `\\b${name.replace(/\$/g, '\\$')}\\b`;
    const usedHere = (source[f].match(new RegExp(pattern, 'g')) ?? []).length > 1;
    const word = new RegExp(pattern);
    const usedElsewhere = code.some((g) => g !== f && word.test(source[g]));
    if (!usedHere && !usedElsewhere) dead.push(`${f}: ${name}`);
  }
}

// ── 3. Repeated one-line helpers ──
const HELPER = /^\s*(?:export\s+)?const\s+(\w+)\s*=\s*(\(?[\w\s,{}=.[\]]*\)?\s*=>.+?);?\s*$/;
const helpers = new Map();
for (const f of code) {
  source[f].split('\n').forEach((line, i) => {
    const m = line.match(HELPER);
    if (!m) return;
    const body = m[2].replace(/\s+/g, '');
    if (body.length < MIN_HELPER_LENGTH) return;
    helpers.set(body, [...(helpers.get(body) ?? []), `${f}:${i + 1} ${m[1]}`]);
  });
}
const repeated = [...helpers.values()].filter((at) => new Set(at.map((a) => a.split(':')[0])).size > 1);

// ── 4. Long files ──
const long = code.map((f) => [f, source[f].split('\n').length]).filter(([, n]) => n > MAX_LINES);

const report = (title, list, format = (x) => x) => {
  console.log(`\n${title}: ${list.length ? list.length : 'none'}`);
  for (const x of list) console.log(`  ${format(x)}`);
};
report('Files nothing imports', unreachable);
report('Exports nothing uses', dead);
report('One-line helpers defined in several files (move to a shared module?)', repeated, (at) => at.join('  ·  '));
report(`Files over ${MAX_LINES} lines (split by responsibility?)`, long, ([f, n]) => `${f} (${n})`);
process.exitCode = unreachable.length || dead.length ? 1 : 0;
