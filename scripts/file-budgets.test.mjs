// File-size, doc-budget and entry-file check for this repository, with its own fixture cases.
// Numbers, exemptions and the allowlist live in .github/file-budgets.json. CI runs:
//   node --test scripts/file-budgets.test.mjs
// `node scripts/file-budgets.test.mjs --report` prints every budgeted file over its limit.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const CODE = /\.(mjs|cjs|js|ts|tsx|py|sh)$/;

function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      re += glob[i + 2] === '/' ? '(?:.*/)?' : '.*';
      i += glob[i + 2] === '/' ? 2 : 1;
    } else if (c === '*') re += '[^/]*';
    else re += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

function walk(root, dir = '') {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.name === '.git' || entry.name === 'node_modules') return [];
    return entry.isDirectory() ? walk(root, rel) : [rel];
  });
}

const trackedFiles = (root) => execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);

// The budget that applies to a file: [unit, limit], or null when it is not budgeted.
function budgetFor(file, limits) {
  const base = posix.basename(file);
  if (base === 'AGENTS.md') return ['lines', limits.agents_lines];
  if (base === 'SKILL.md') return ['lines', limits.skill_lines];
  if (file.endsWith('.md')) return ['bytes', limits.doc_bytes];
  if (/\.test\.[^/]+$/.test(base)) return ['lines', limits.test_lines];
  if (CODE.test(file)) return ['lines', limits.src_lines];
  return null;
}

function measure(text, unit) {
  if (unit === 'bytes') return Buffer.byteLength(text);
  return (text.match(/\n/g) ?? []).length; // same count as `wc -l`
}

function brokenLinks(root, file) {
  const text = readFileSync(join(root, file), 'utf8');
  const broken = [];
  for (const [, target] of text.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    if (/^([a-z][a-z0-9+.-]*:|#)/i.test(target)) continue;
    const path = decodeURIComponent(target.split('#')[0]);
    if (!existsSync(join(root, dirname(file), path))) broken.push(`${file}: link to ${target} does not resolve`);
  }
  return broken;
}

const REQUIRED_LIMITS = ['src_lines', 'test_lines', 'doc_bytes', 'skill_lines', 'agents_lines'];

// Fails closed: a missing or non-numeric limit, or an allowlist entry without a numeric size, throws.
export function readConfig(root) {
  const config = JSON.parse(readFileSync(join(root, '.github/file-budgets.json'), 'utf8'));
  for (const key of REQUIRED_LIMITS) {
    if (typeof config.limits?.[key] !== 'number') throw new Error(`file-budgets.json: limits.${key} must be a number`);
  }
  for (const [path, entry] of Object.entries(config.allowlist ?? {})) {
    if (typeof entry?.size !== 'number') throw new Error(`file-budgets.json: allowlist["${path}"].size must be a number`);
  }
  return config;
}

export function checkBudgets(root, files) {
  const config = readConfig(root);
  const exempt = (config.exempt ?? []).map(globToRegExp);
  const allowlist = config.allowlist ?? {};
  const failures = [];
  const over = [];
  for (const file of files) {
    if (exempt.some((re) => re.test(file))) continue;
    const budget = budgetFor(file, config.limits);
    if (!budget) continue;
    const [unit, limit] = budget;
    const size = measure(readFileSync(join(root, file), 'utf8'), unit);
    const entry = allowlist[file];
    if (size > limit) over.push(`${file}: ${size} ${unit} (limit ${limit})`);
    if (entry) {
      const recorded = entry.size;
      if (size > recorded) failures.push(`${file}: grew to ${size} ${unit}, allowlisted at ${recorded} (${entry.reason})`);
    } else if (size > limit) {
      failures.push(`${file}: ${size} ${unit} is over the ${limit} limit and not allowlisted`);
    }
  }
  if (!existsSync(join(root, 'AGENTS.md'))) failures.push('AGENTS.md is missing');
  // No root CLAUDE.md here: `plugin validate --strict` rejects one at the plugin root. Any that appears must only import AGENTS.md.
  if (existsSync(join(root, 'CLAUDE.md')) && readFileSync(join(root, 'CLAUDE.md'), 'utf8') !== '@AGENTS.md\n') {
    failures.push('CLAUDE.md must be exactly "@AGENTS.md"');
  }
  for (const file of ['AGENTS.md', 'ARCHITECTURE.md']) {
    if (existsSync(join(root, file))) failures.push(...brokenLinks(root, file));
  }
  for (const path of config.keep ?? []) if (!existsSync(join(root, path))) failures.push(`keep path is missing: ${path}`);
  for (const path of config.forbid ?? []) if (existsSync(join(root, path))) failures.push(`retired path exists: ${path}`);
  return { failures, over };
}

if (process.argv.includes('--report')) {
  const { failures, over } = checkBudgets(repoRoot, trackedFiles(repoRoot));
  console.log(`over limit: ${over.length}\n${over.join('\n')}\nfailures: ${failures.length}\n${failures.join('\n')}`);
} else {
  test('repository files are within their budgets', () => {
    assert.deepEqual(checkBudgets(repoRoot, trackedFiles(repoRoot)).failures, []);
  });

  function fixture(files, config = {}) {
    const root = mkdtempSync(join(tmpdir(), 'file-budgets-'));
    const all = {
      'AGENTS.md': '# Agents\n\nSee [architecture](ARCHITECTURE.md).\n',
      'ARCHITECTURE.md': '# Architecture\n',
      ...files,
      '.github/file-budgets.json': JSON.stringify({
        limits: { src_lines: 500, test_lines: 600, doc_bytes: 30000, skill_lines: 500, agents_lines: 150 },
        exempt: [],
        allowlist: {},
        keep: [],
        forbid: [],
        ...config,
      }),
    };
    for (const [path, text] of Object.entries(all)) {
      if (text === null) continue;
      mkdirSync(join(root, dirname(path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    try {
      return checkBudgets(root, walk(root)).failures;
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
  const lines = (n) => 'x\n'.repeat(n);

  test('fixture: a clean tree passes, with or without a pointer CLAUDE.md', () => {
    assert.deepEqual(fixture({ 'scripts/a.mjs': lines(500) }), []);
    assert.deepEqual(fixture({ 'CLAUDE.md': '@AGENTS.md\n' }), []);
  });
  test('fixture: a 501-line source file fails', () => assert.equal(fixture({ 'scripts/a.mjs': lines(501) }).length, 1));
  test('fixture: a 601-line test fails and a 600-line test passes', () => {
    assert.equal(fixture({ 'scripts/a.test.mjs': lines(601) }).length, 1);
    assert.deepEqual(fixture({ 'scripts/a.test.mjs': lines(600) }), []);
  });
  test('fixture: an exempt file is not budgeted', () => {
    assert.deepEqual(fixture({ 'gen/a.mjs': lines(900) }, { exempt: ['gen/**'] }), []);
  });
  test('fixture: a grown allowlisted file fails and a shrunk one passes', () => {
    const allowlist = { 'scripts/a.mjs': { size: 700, reason: 'wave-3' } };
    assert.equal(fixture({ 'scripts/a.mjs': lines(701) }, { allowlist }).length, 1);
    assert.deepEqual(fixture({ 'scripts/a.mjs': lines(650) }, { allowlist }), []);
  });
  test('fixture: a doc over its byte budget fails', () => {
    assert.equal(fixture({ 'docs/a.md': 'x'.repeat(30001) }).length, 1);
  });
  test('fixture: a missing or misspelled limit key throws', () => {
    const limits = { src: 500, test_lines: 600, doc_bytes: 30000, skill_lines: 500, agents_lines: 150 };
    assert.throws(() => fixture({}, { limits }), /limits\.src_lines must be a number/);
  });
  test('fixture: an allowlist entry without a numeric size throws', () => {
    const allowlist = { 'scripts/a.mjs': { lines: 700, reason: 'wave-3' } };
    assert.throws(() => fixture({ 'scripts/a.mjs': lines(600) }, { allowlist }), /size must be a number/);
  });
  test('fixture: CLAUDE.md drift fails', () => {
    assert.equal(fixture({ 'CLAUDE.md': '# Rules\n@AGENTS.md\n' }).length, 1);
  });
  test('fixture: a missing AGENTS.md fails', () => {
    assert.equal(fixture({ 'AGENTS.md': null }).length, 1);
  });
  test('fixture: AGENTS.md over 150 lines fails', () => {
    assert.equal(fixture({ 'AGENTS.md': lines(151) }).length, 1);
  });
  test('fixture: a broken relative link in AGENTS.md fails', () => {
    assert.equal(fixture({ 'AGENTS.md': 'See [gone](docs/gone.md) and [web](https://example.com).\n' }).length, 1);
  });
  test('fixture: a missing keep path and a present forbid path fail', () => {
    assert.equal(fixture({ 'old.mjs': 'x\n' }, { keep: ['planned.mjs'], forbid: ['old.mjs'] }).length, 2);
  });
}
