import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode)) {
  throw new Error('Usage: node catalog.mjs --check|--write [local vercel-labs/ui checkout]');
}
const dir = import.meta.dirname;
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const source = 'https://github.com/vercel-labs/ui/blob/' + pins.upstream + '/';
const docs = 'apps/docs/content/docs/';
const componentDir = docs + 'react/components';
const snapshot = join(dir, 'upstream-inventory.json');

function readUpstream() {
  const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' });
  const file = (path) => git('show', pins.upstream + ':' + path);
  const files = git('ls-tree', '--name-only', pins.upstream + ':' + componentDir);
  const components = files.trim().split('\n')
    .filter((name) => name.endsWith('.mdx') && name !== 'index.mdx')
    .map((name) => name.slice(0, -4));
  const index = file(docs + 'core/behaviors/index.mdx');
  const rows = [...index.matchAll(/^\| \[`([^`]+)`\]\(([^)]+)\)/gm)];
  const helpers = Object.fromEntries(rows.map(([, name, target]) => [name, target]));
  if (!components.length || !rows.length || Object.keys(helpers).length !== rows.length) {
    throw new Error('Check the upstream component and behavior index formats before refreshing.');
  }
  const { name, version, exports } = JSON.parse(file('packages/core/package.json'));
  const otherExports = Object.fromEntries(Object.entries(exports).filter(([path]) => !components.includes(path.slice(2))));
  return { revision: pins.upstream, name, version, components, helpers, otherExports };
}

const inventory = checkout ? readUpstream() : JSON.parse(readFileSync(snapshot, 'utf8'));
if (inventory.revision !== pins.upstream) throw new Error('Refresh the inventory from the newly pinned upstream checkout.');
const { components, helpers, otherExports } = inventory;
const helperNames = Object.keys(helpers);
const tests = readFileSync(join(dir, 'test/app.test.contract'), 'utf8').split('\n');
function evidenceCells(entry) {
  if (!entry) return '— | —';
  const declaration = 'test ' + JSON.stringify(entry.webTest);
  if (!existsSync(join(dir, entry.implementation)) || !tests.includes(declaration)) {
    throw new Error(`Missing implementation or named test for ${entry.webTest}`);
  }
  return `[Contract](${entry.implementation}) | [${entry.webTest}](test/app.test.contract)`;
}
for (const name of Object.keys(pins.components)) {
  if (!components.includes(name)) throw new Error(`Upstream component missing: ${name}`);
}
for (const name of Object.keys(pins.helpers)) {
  if (!helperNames.includes(name)) throw new Error(`Upstream helper missing: ${name}`);
}
const lines = [
  '# Compatibility catalog', '',
  'UI SDK ' + inventory.version + ' at [the pinned revision](' + source + 'README.md). Exact [runtime revision](https://github.com/expo/exact/tree/' + pins.exact + ').', '',
  'Web evidence covers only the named interaction. An em dash means the entry is tracked and has no recorded compatibility test. Native hosts are unassessed.', '',
  '## Components (' + components.length + ')', '',
  '| Component | Exact implementation or recipe | Web evidence |', '| --- | --- | --- |',
];
for (const name of components) {
  const title = name.split('-').map((part) => part === 'otp' ? 'OTP' : part[0].toUpperCase() + part.slice(1)).join(' ');
  const definition = `[${title}](${source}${componentDir}/${name}.mdx)`;
  lines.push(`| ${definition} | ${evidenceCells(pins.components[name])} |`);
}
lines.push('', `## Named helpers (${helperNames.length})`, '', '| Helper | Exact implementation or recipe | Web evidence |', '| --- | --- | --- |');
for (const [name, target] of Object.entries(helpers)) {
  const page = new URL(target, 'https://ui-sdk.dev/docs/core/behaviors/');
  const definition = `[${name}](${source}apps/docs/content${page.pathname}.mdx${page.hash})`;
  lines.push(`| ${definition} | ${evidenceCells(pins.helpers[name])} |`);
}
lines.push('', '## Other core package entry points', '', 'These exports also belong to the pinned release. Their individual functions have no recorded compatibility tests here.', '');
for (const [path, target] of Object.entries(otherExports)) {
  if (typeof target !== 'string') throw new Error(`Review upstream export targets for ${path}`);
  const entry = path === '.' ? inventory.name : inventory.name + '/' + path.slice(2);
  const sourcePath = target.includes('*') ? 'packages/core/package.json' : 'packages/core/' + target.replace(/^\.\//, '');
  lines.push(`- [${entry}](${source}${sourcePath})`);
}
const rendered = lines.join('\n') + '\n';
const catalog = join(dir, 'CATALOG.md');
const outputs = [[catalog, rendered]];
if (checkout) outputs.push([snapshot, JSON.stringify(inventory, null, 2) + '\n']);
for (const [path, content] of outputs) {
  if (mode === '--write') writeFileSync(path, content);
  else if (readFileSync(path, 'utf8') !== content) throw new Error(`${path} differs. Run catalog:update to regenerate it.`);
}
console.log(components.length + ' components, ' + helperNames.length + ' named helpers');
