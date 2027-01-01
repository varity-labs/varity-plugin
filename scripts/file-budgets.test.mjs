// File-size, doc-budget and entry-file check for this repository.
// Numbers, exemptions and the allowlist live in .github/file-budgets.json. CI runs:
//   node --test scripts/file-budgets.test.mjs
// `node scripts/file-budgets.test.mjs --report` prints every budgeted file over its limit.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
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
}
