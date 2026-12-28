// Copy checks for the plugin's own texts, driven by scripts/copy-policy.json: lines the skills must keep, and
// phrasings no plugin text may use. It first proves the rules against the policy's fixtures (every mustFlag line
// is flagged, every mustPass line passes), then checks the texts. It reports every problem, then exits 1.
// This rejects known phrasings only; the LLM-graded evals and review are the enforcement of record. CI runs this file.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const policy = JSON.parse(readFileSync(join(root, 'scripts/copy-policy.json'), 'utf8'));
const rules = policy.forbidden.map(({ test, allow, reason }) => ({
  test: new RegExp(test, 'i'),
  allow: allow ? new RegExp(allow, 'gi') : null,
  reason,
}));
const problems = [];
const read = (file) => {
  if (existsSync(join(root, file))) return readFileSync(join(root, file), 'utf8');
  problems.push(`${file} is missing`);
  return '';
};

const violation = (line) => {
  const text = line.replace(/\s+/g, ' ');
  // Remove only the allowed spans, then test what remains, so an allowed phrase cannot shield the rest of the line.
  return rules.find((rule) => rule.test.test(rule.allow ? text.replace(rule.allow, ' ') : text));
};

for (const line of policy.fixtures.mustFlag) {
  if (!violation(line)) problems.push(`policy fixture should be flagged but passes: ${line}`);
}
for (const line of policy.fixtures.mustPass) {
  const rule = violation(line);
  if (rule) problems.push(`policy fixture should pass but is flagged (${rule.reason}): ${line}`);
}

const texts = policy.texts.flatMap((pattern) => {
  if (!pattern.includes('*')) return [pattern];
  const [dir, file] = pattern.split('/*/');
  return readdirSync(join(root, dir), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(root, dir, entry.name, file)))
    .map((entry) => `${dir}/${entry.name}/${file}`);
});
for (const file of texts) {
  read(file).split('\n').forEach((line, i) => {
    const rule = violation(line);
    if (rule) problems.push(`${file}:${i + 1} ${rule.reason}: ${line.trim()}`);
  });
}

for (const [file, lines] of Object.entries(policy.required)) {
  const text = read(file);
  for (const line of lines) {
    if (!text.includes(line)) problems.push(`${file} is missing the required line: ${line}`);
  }
}

// The first request must work without reading the skill or setting up a key first.
const readme = read('README.md');
const onboarding = readme.split(/^## Install$/m)[0].replace(/\s+/g, ' ');
const steps = [
  ['plugin vs skill only', /full plugin[^.]*includes[^.]*server[^.]*skill\. \*\*skill only\*\*[^.]*needs[^.]*server/i],
  ['reuse existing setup', /enable or fix[^.]*instead of adding/i],
  ['reload', /reload your editor/i],
  ['read-only first request', /> Check my Varity setup[^.]*account[^.]*estimate[^.]*cost\. Don['’]t deploy anything\./i],
  ['conditional sign-in', /varity_doctor[^.]*if [^.]*not connected[^.]*varity_login/i],
  ['same-computer browser sign-in', /browser[^.]*link[^.]*same computer[^.]*Varity server/i],
  ['another device only with a code', /only if [^.]*short code[^.]*link on another device\. Confirm only a code you requested/i],
  ['pending retry', /pending[^.]*varity_login` again/i],
  ['unavailable fallback', /if [^.]*sign-in is unavailable[^.]*deploy key instructions\]\(#requirements\)/i],
  ['key safety', /never paste[^.]*key[^.]*chat/i],
  ['account estimate', /static site prices depend[^.]*account/i],
];
let remaining = onboarding;
for (const [step, pattern] of steps) {
  const match = pattern.exec(remaining);
  if (!match) problems.push(`README.md: missing or out of order before Install: ${step}`);
  else remaining = remaining.slice(match.index + match[0].length);
}

// An unqualified URL can select an older GitHub release. Don't let a second example hide it.
const install = 'gemini extensions install https://github.com/varity-labs/varity-plugin';
const main = `${install} --ref main`;
function selectsMain(text) {
  const section = text.split(/^## Install$/m)[1]?.split(/^## /m)[0];
  const gemini = section?.split(/^\*\*Gemini CLI\*\*$/m)[1]?.split(/^\*\*/m)[0];
  return gemini?.includes(`\n\`\`\`bash\n${main}\n\`\`\``) &&
    text.match(/\bgemini\s+extensions\s+install\b/g)?.length === 1;
}

const example = (command) => `## Install\n\n**Gemini CLI**\n\n\`\`\`bash\n${command}\n\`\`\`\n`;
if (!selectsMain(example(main))) problems.push('Gemini fixture rejected --ref main');
for (const stale of [install, `${install} --ref v1.0.1`]) {
  if (selectsMain(example(stale)) || selectsMain(example(main) + stale)) {
    problems.push(`Gemini fixture accepted a stale command: ${stale}`);
  }
}
if (!selectsMain(readme)) problems.push(`README.md: Gemini CLI must show one install command: ${main}`);

// Manifest support doesn't imply a shared install flow. Check each client's own instructions.
const routes = [
  ['VS Code', /Chat: Install Plugin from Source.*repository URL/],
  ['Kiro', /Powers.*Add Custom Power.*Import power from a repository URL.*repository root.*standalone skill/],
  ['GitHub Copilot CLI', /policy.*add.*marketplace.*install/i],
  ['Codex CLI', /marketplace.*\/plugins.*varity@varity-plugin.*new session/],
  ['Cursor', /server-only/i],
];
const shared = /plugin settings with the repository URL/i;
const blanket = "Add the plugin from the client's plugin settings with the repository URL";
const instructions = readme.split(/^## Install$/m)[1]?.split(/^## /m)[0] ?? '';
const lines = instructions.split('\n');
if (!instructions.includes('repository URL `https://github.com/varity-labs/varity-plugin`')) {
  problems.push('README.md: missing repository root URL for VS Code and Kiro');
}
if (!shared.test(blanket)) problems.push('Shared plugin settings fixture passed');
if (shared.test(instructions.replace(/\s+/g, ' '))) problems.push('README.md: remove shared plugin settings advice');
for (const [client, route] of routes) {
  const prefix = `- [${client}]`;
  const line = lines.find((line) => line.startsWith(prefix));
  if (!line || !route.test(line)) problems.push(`README.md: missing ${client} install route`);
  if (route.test(`${prefix}: ${blanket}`)) problems.push(`${client} fixture accepted shared settings`);
}

if (problems.length > 0) {
  console.error([...new Set(problems)].join('\n'));
  process.exit(1);
}
console.log(`Copy policy: ${policy.fixtures.mustFlag.length} must-flag and ${policy.fixtures.mustPass.length} must-pass fixtures hold; ${texts.length} texts clean; required lines present`);
