import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, normalize, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode)) {
  throw new Error('Usage: node catalog.mjs --check|--write [local vercel-labs/ui checkout]');
}
const dir = import.meta.dirname;
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const source = 'https://github.com/vercel-labs/ui/blob/' + pins.upstream + '/';

function walkContracts(baseDir, prefix = '') {
  const out = [];
  if (!existsSync(baseDir)) return out;
  for (const entry of readdirSync(baseDir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walkContracts(join(baseDir, entry.name), rel));
    else if (entry.name.endsWith('.contract')) out.push(rel);
  }
  return out.sort();
}
const sources = walkContracts(join(dir, 'src'), 'src');

// A field a person types into is edged in -exact-system-gray, which keeps 3:1 against the page in
// both schemes; the hairline -exact-separator is for dividers and the edges of panels.
const faintFields = sources.flatMap((file) =>
  readFileSync(join(dir, file), 'utf8').split('\n').flatMap((line, at) =>
    /^\s*(input|textarea)\s/.test(line) && /border[a-z-]*-color=/.test(line) && line.includes('"-exact-separator"') ? [`${file}:${at + 1}`] : []));
if (faintFields.length) throw new Error(`a text field is edged in -exact-separator, which is under 3:1 against the page; use -exact-system-gray: ${faintFields.join(', ')}`);
const docs = 'apps/docs/content/docs/';
const componentDir = docs + 'react/components';
const snapshot = join(dir, 'scripts/upstream-inventory.json');
const TEST_FILE = /^(tests\/specs\/.+\.spec\.tsx?|packages\/core\/test\/.+\.test\.tsx?)$/;
const SPEC = /^tests\/specs\//;
const DOCS_SPEC = /^tests\/docs\/([^/]+)\.spec\.ts$/;

function readEntry(upstream, read, path, file) {
  const text = read(file);
  const names = new Set();
  const from = new Map();
  for (const [, list, specifier] of text.matchAll(/export\s*\{([^}]*)\}(?:\s*from\s*["']([^"']+)["'])?/g)) {
    const source = specifier ? upstream.resolve(file, specifier) : file;
    if (!source) continue;
    for (const item of list.split(',').map((part) => part.trim()).filter((part) => part && !part.startsWith('type '))) {
      const [original, exported = original] = item.split(/\s+as\s+/);
      names.add(exported);
      if (!from.has(source)) from.set(source, new Set());
      from.get(source).add(source === file ? exported : original);
    }
  }
  for (const [, name] of text.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+(\w+)/gm)) {
    if (!from.has(file)) from.set(file, new Set());
    from.get(file).add(name);
  }
  if (/^export\s*\*/m.test(text)) throw new Error(`${file} re-exports with *; teach the entry reader in catalog.mjs to follow it`);
  upstream.entries.push([path, { file, names: new Set([...names, ...(from.get(file) ?? [])]), from }]);
}

async function readUpstream() {
  const { Upstream, fixtureComponentsOf } = await import('./scripts/upstream-cases.mjs');
  const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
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
  const all = git('ls-tree', '-r', '--name-only', pins.upstream).trim().split('\n');
  const present = new Set(all);
  const texts = new Map();
  const wanted = all.filter((path) => /^(tests\/|packages\/core\/|apps\/playground\/src\/)/.test(path) && !/\.(png|jpe?g|gif|webp|woff2?|ico|mp4|webm)$/.test(path));
  const batch = execFileSync('git', ['-C', checkout, 'cat-file', '--batch'], { input: wanted.map((path) => `${pins.upstream}:${path}`).join('\n') + '\n', maxBuffer: 1 << 30 });
  let offset = 0;
  for (const path of wanted) {
    const header = batch.subarray(offset, batch.indexOf(10, offset)).toString();
    const size = Number(header.split(' ')[2]);
    const start = batch.indexOf(10, offset) + 1;
    texts.set(path, batch.subarray(start, start + size).toString('utf8'));
    offset = start + size + 1;
  }
  const read = (path) => {
    if (!present.has(path)) throw new Error(`no upstream file ${path}`);
    if (!texts.has(path)) texts.set(path, file(path));
    return texts.get(path);
  };
  const upstream = new Upstream({ read, exists: (path) => present.has(path), list: () => all, components, helpers: Object.keys(helpers) });
  for (const [path, target] of Object.entries(otherExports)) {
    const file = 'packages/core/' + target.replace(/^\.\//, '');
    if (path === '.' || file.includes('*') || !file.endsWith('.ts')) continue;
    readEntry(upstream, read, path, file);
  }
  const fixtureComponents = fixtureComponentsOf({ read, list: () => all, components });
  const byFile = {};
  const units = {};
  const fixtures = {};
  const frameworksMatch = /^const frameworks = (\[[^\]]*\])/m.exec(read('tests/docs/docs-helpers.ts'))?.[1];
  const frameworks = frameworksMatch ? JSON.parse(frameworksMatch.replace(/,\s*\]$/, ']')) : null;
  if (!Array.isArray(frameworks) || !frameworks.length) throw new Error('Check how tests/docs/docs-helpers.ts lists its frameworks before refreshing.');
  const docsExamples = (path) => [...read(path).matchAll(/\btestExamples\(\s*"([^"]+)"/g)].flatMap(([, name]) => frameworks.map((framework) => ({ title: `every ${name} example works in ${framework}`, uses: [], units: [] })));
  for (const path of all.filter((candidate) => TEST_FILE.test(candidate) || components.includes(DOCS_SPEC.exec(candidate)?.[1]))) {
    const found = [...upstream.scan(path, fixtureComponents), ...(DOCS_SPEC.test(path) ? docsExamples(path) : [])];
    if (!found.length) throw new Error(`${path} yielded no test cases; check the reader in upstream-cases.mjs`);
    byFile[path] = Object.fromEntries(found.map(({ title, uses }) => [title, uses]));
    const reaching = found.filter((found) => found.units.length);
    if (reaching.length) units[path] = Object.fromEntries(reaching.map(({ title, units: used }) => [title, used]));
    if (SPEC.test(path)) for (const { uses } of found) for (const fixture of uses.fixtures) fixtures[fixture] = fixtureComponents(fixture);
  }
  return { revision: pins.upstream, name, version, components, helpers, otherExports, fixtures: Object.fromEntries(Object.entries(fixtures).sort()), files: byFile, units };
}

const inventory = checkout ? await readUpstream() : JSON.parse(readFileSync(snapshot, 'utf8'));
const inventoryText = JSON.stringify(inventory, null, 2) + '\n';
if (checkout && mode === '--write') writeFileSync(snapshot, inventoryText);
if (checkout && mode === '--check' && readFileSync(snapshot, 'utf8') !== inventoryText) throw new Error(`${snapshot} differs from upstream. Run catalog:update with the checkout to regenerate it.`);
if (inventory.revision !== pins.upstream) throw new Error('Refresh the inventory from the newly pinned upstream checkout.');
const { components, helpers, otherExports, fixtures, files, units } = inventory;
const cases = Object.entries(files).flatMap(([path, titles]) => Object.keys(titles).map((title) => `${path}: ${title}`));
const helperNames = Object.keys(helpers);

const spoken = (component) => component.replaceAll('-', ' ');
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ownFile = (component, path) => path === `packages/core/test/${component}.test.ts`
  || new RegExp(`^tests/specs/${escape(component)}(\\.[^/]+)?\\.spec\\.ts$`).test(path);
const topicFile = (component, path) => new RegExp(`^tests/specs/[^/]+\\.${escape(component)}(\\.[^/]+)?\\.spec\\.ts$`).test(path);
const owner = (path) => components.find((component) => ownFile(component, path));
const normal = (text) => text.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().replaceAll('-', ' ');

function mentions(component, title) {
  const name = spoken(component);
  let text = normal(title);
  for (const other of components.map(spoken)) {
    if (other !== name && new RegExp(`(?<!\\w)${escape(name)}(?!\\w)`).test(other)) text = text.replace(new RegExp(`(?<!\\w)${escape(other)}(?!\\w)`, 'g'), '#');
  }
  return new RegExp(`(?<!\\w)${escape(name)}(?!\\w)`).test(text);
}

function usedBy(path, title, listed) {
  if (!SPEC.test(path)) return listed;
  const uses = [...new Set(listed.fixtures.flatMap((fixture) => fixtures[fixture]?.components ?? []))];
  if (uses.length <= 1) return [...new Set([...uses, ...listed.names])];
  if (listed.fixtures.some((fixture) => fixture.endsWith('-kitchen-sink'))) {
    const variants = listed.fixtures.flatMap((fixture) => fixtures[fixture]?.variants ?? []);
    const owners = uses.filter((component) => ownFile(component, path) || topicFile(component, path));
    const kept = new Set([...owners, ...variants.filter((component) => uses.includes(component)), ...listed.names]);
    return kept.size ? [...kept] : uses;
  }
  const kept = new Set([
    ...uses.filter((component) => ownFile(component, path) || topicFile(component, path) || mentions(component, title)),
    ...listed.names,
  ]);
  if (kept.size) return [...kept];
  const fixtureNamed = listed.fixtures.filter((fixture) => uses.includes(fixture));
  return fixtureNamed.length ? fixtureNamed : uses;
}

function upstreamCasesOf(component, include = [], unit = false) {
  const selected = [];
  for (const [path, titles] of Object.entries(files)) {
    for (const [title, listed] of Object.entries(titles)) {
      const picked = unit ? (units[path]?.[title] ?? []).includes(component) : ownFile(component, path) || topicFile(component, path) || usedBy(path, title, listed).includes(component);
      if (picked) selected.push(`${path}: ${title}`);
    }
  }
  const problems = [];
  const known = new Set(cases);
  for (const id of include) {
    if (!known.has(id)) problems.push(`include names a case the inventory lacks: ${id}`);
    else if (selected.includes(id)) problems.push(`include names a case usage already selects: ${id}`);
    else selected.push(id);
  }
  return { selected, problems };
}

const groups = readdirSync(join(dir, 'test'), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
for (const group of groups) if (!existsSync(join(dir, 'test', group, 'app.contract'))) throw new Error(`test/${group} holds no app.contract.`);
const testFiles = new Map();
const testNames = [];
for (const group of groups) {
  for (const file of readdirSync(join(dir, 'test', group)).filter((entry) => entry.endsWith('.test.contract')).sort()) {
    for (const line of readFileSync(join(dir, 'test', group, file), 'utf8').split('\n')) {
      if (!/^test\s/.test(line)) continue;
      const declared = /^test\s+("(?:[^"\\]|\\.)*")/.exec(line);
      if (!declared) throw new Error(`test/${group}/${file}: a test declaration whose name cannot be read: ${line}`);
      const name = JSON.parse(declared[1]);
      testNames.push(name);
      testFiles.set(name, `test/${group}/${file}`);
    }
  }
  const ax = join(dir, 'test', group, 'app.ax.mjs');
  if (existsSync(ax)) {
    for (const { name } of (await import(pathToFileURL(ax).href)).default) {
      testNames.push(name);
      testFiles.set(name, `test/${group}/app.ax.mjs`);
    }
  }
}
for (const name of new Set(testNames)) {
  if (testNames.filter((other) => other === name).length > 1) throw new Error(`Test name used twice: ${name}`);
}
const testFile = (name) => testFiles.get(name) ?? null;

const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
const sourceSet = new Set(sources);
const exportsWanted = Object.fromEntries([
  ['.', './src/index.contract'],
  ...sources
    .filter((file) => file !== 'src/index.contract')
    .map((file) => ['./' + basename(file, '.contract'), './' + file])
    .sort((a, b) => a[0].localeCompare(b[0])),
]);
if (JSON.stringify(manifest.exports) !== JSON.stringify(exportsWanted)) throw new Error(`package.json exports must be ${JSON.stringify(exportsWanted)}: "." for src/index.contract and one subpath for each other src/**/*.contract file, in name order.`);
const usesOf = (path) => [...readFileSync(path, 'utf8').matchAll(/^use\s.+\sfrom\s+"([^"]+)"/gm)].map((match) => match[1]);
const closure = (files) => {
  const found = new Set();
  const visit = (file) => {
    if (found.has(file)) return;
    found.add(file);
    for (const used of usesOf(join(dir, file))) {
      const resolved = normalize(join(dirname(file), used)).replace(/\\/g, '/');
      if (!used.startsWith('.') || !resolved.endsWith('.contract') || !sourceSet.has(resolved)) {
        throw new Error(`${file} uses ${used}, which is not a .contract file of this package.`);
      }
      visit(resolved);
    }
  };
  files.forEach(visit);
  return [...found].sort();
};
const groupContracts = groups.map((group) => {
  const entries = readdirSync(join(dir, 'test', group)).filter((file) => file.endsWith('.contract')).flatMap((file) => usesOf(join(dir, 'test', group, file))).map((used) => {
    const subpath = used === manifest.name ? '.' : used.startsWith(manifest.name + '/') ? './' + used.slice(manifest.name.length + 1) : null;
    if (subpath === null || !(subpath in manifest.exports)) throw new Error(`test/${group} uses ${used}, which is not ${manifest.name} or one of its package.json exports.`);
    return manifest.exports[subpath].slice(2);
  });
  return [group, closure(entries)];
});
const bzlList = (items) => ['[', ...items.map((item) => `        ${JSON.stringify(item)},`), '    ]'].join('\n');
const webTestInputs = [
  '"""Generated by catalog.mjs --write from compatibility.json and the imports of each test/<group>/app.contract."""',
  '',
  `EXACT_COMMIT = ${JSON.stringify(pins.exact)}`,
  '',
  'WEB_TEST_CONTRACTS = {',
  ...groupContracts.map(([group, files]) => `    ${JSON.stringify(group)}: ${bzlList(files)},`),
  '}',
  '',
].join('\n');

const readme = readFileSync(join(dir, 'docs/REFERENCE.md'), 'utf8');
function readmeGaps(componentName) {
  const lines = readme.split('\n');
  const start = lines.indexOf(`Not implemented in \`${componentName}\`:`);
  const shared = lines.find((line) => line.startsWith(`Not implemented in \`${componentName}\`: the lists of `));
  if (start === -1 && shared) return [...shared.matchAll(/`([^`]+)`/g)].slice(1).flatMap(([, name]) => readmeGaps(name) ?? []);
  if (start === -1) return null;
  const items = [];
  for (let k = start + 1; k < lines.length; k += 1) {
    if (lines[k] === '' && !items.length) continue;
    if (!lines[k].startsWith('- ')) break;
    items.push(lines[k].slice(2));
  }
  return items;
}

const REASON = /^(gap|inapplicable|unrelated): \S/;
function mappedCases(component, entry, listName = null) {
  const componentName = listName ?? readFileSync(join(dir, entry.implementation), 'utf8').match(/^component (\w+)/m)?.[1];
  const gaps = readmeGaps(componentName);
  const mapping = Object.entries(entry.upstream ?? {}).flatMap(([path, titles]) =>
    Object.entries(titles).map(([title, target]) => [`${path}: ${title}`, target]));
  const { selected, problems } = upstreamCasesOf(component, entry.include, listName !== null);
  const known = new Set(selected);
  const mapped = new Set(mapping.map(([id]) => id));
  for (const id of known) if (!mapped.has(id)) problems.push(`unmapped upstream case: ${id}`);
  const counts = { covered: 0, partial: 0, gap: 0, inapplicable: 0, unrelated: 0 };
  const checkTests = (id, names) => {
    for (const name of names) {
      if (!(entry.tests ?? []).includes(name)) problems.push(`${id} names ${name}, which tests does not list`);
    }
  };
  const checkReason = (id, reason) => {
    if (typeof reason !== 'string' || !REASON.test(reason)) {
      problems.push(`${id} must map to test names, a partial { tests, gap | inapplicable }, or a reason starting "gap: ", "inapplicable: " or "unrelated: "`);
      return null;
    }
    const kind = reason.slice(0, reason.indexOf(':'));
    if (kind === 'gap') {
      const what = reason.slice(5);
      if (!gaps) problems.push(`${id}: the README has no "Not implemented in \`${componentName}\`:" list`);
      else if (!gaps.includes(what)) problems.push(`${id}: the README's list for ${componentName} does not name the gap "${what}"`);
    }
    return kind;
  };
  for (const [id, target] of mapping) {
    if (!known.has(id)) problems.push(`mapping names a case the rule does not select: ${id}`);
    if (Array.isArray(target) && target.length) {
      counts.covered += 1;
      checkTests(id, target);
    } else if (target && typeof target === 'object' && !Array.isArray(target)) {
      const keys = Object.keys(target);
      const supplied = ['gap', 'inapplicable'].filter((kind) => kind in target);
      const badShape = supplied.filter((kind) => {
        const value = target[kind];
        const list = Array.isArray(value) ? value : [value];
        return !list.length || list.some((reason) => typeof reason !== 'string' || !reason.trim());
      });
      if (badShape.length) {
        problems.push(`${id}: a partial "${badShape.join('" and "')}" must be a non-empty reason string or a non-empty list of them`);
        continue;
      }
      const reasons = supplied.flatMap((kind) => [target[kind]].flat().map((reason) => [kind, reason]));
      if (!keys.every((key) => ['tests', 'gap', 'inapplicable'].includes(key)) || !Array.isArray(target.tests) || !target.tests.length || !reasons.length) {
        problems.push(`${id}: a partial mapping is { "tests": [...] } with a "gap", an "inapplicable" or both, each a reason or a list of reasons`);
        continue;
      }
      checkTests(id, target.tests);
      const empty = ['gap', 'inapplicable'].filter((kind) => Array.isArray(target[kind]) && !target[kind].length);
      if (empty.length) {
        problems.push(`${id}: a partial "${empty.join('" and "')}" list must not be empty`);
        continue;
      }
      const malformed = reasons.filter(([, reason]) => typeof reason !== 'string' || !reason.trim());
      if (malformed.length) {
        problems.push(`${id}: every partial reason must be a non-empty string, not ${JSON.stringify(malformed.map(([, reason]) => reason))}`);
        continue;
      }
      if (reasons.map(([kind, reason]) => checkReason(id, `${kind}: ${reason}`)).every(Boolean)) counts.partial += 1;
    } else {
      const kind = checkReason(id, target);
      if (kind) counts[kind] += 1;
    }
  }
  if (problems.length) throw new Error(`${component}:\n  ${problems.join('\n  ')}`);
  return counts;
}

const coverage = [];
const unitCoverage = [];
const readmeAnchors = new Set(readme.split('\n').filter((line) => /^#{1,6} /.test(line)).map((line) => line.replace(/^#+ /, '').trim().toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').replaceAll(' ', '-')));
function gapCells(entry, component, unit) {
  if (!unit || 'implementation' in entry || 'recipe' in entry) throw new Error(`${component}: a gap stands for a helper or an entry point without an implementation or a recipe`);
  if (!readmeAnchors.has(entry.gap)) throw new Error(`${component}: its gap names ${entry.gap}, which is no section of the README`);
  const tests = entry.tests ?? [];
  for (const name of tests) {
    if (!testFile(name)) throw new Error(`Missing named test ${name}`);
  }
  unitCoverage.push([unit, mappedCases(component, entry, unit)]);
  const named = tests.map((name) => `[${name}](${testFile(name)})`).join('<br>');
  return `[Gap](docs/REFERENCE.md#${entry.gap}) | ${named || '—'}`;
}
const anchorOf = (line) => line.replace(/^#+ /, '').trim().toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').replaceAll(' ', '-');
function sectionText(anchor) {
  const lines = readme.split('\n');
  const start = lines.findIndex((line) => /^#{1,6} /.test(line) && anchorOf(line) === anchor);
  const end = lines.findIndex((line, at) => at > start && /^#{1,6} /.test(line));
  return start < 0 ? '' : lines.slice(start, end < 0 ? undefined : end).join('\n');
}
function inapplicableCells(entry, component, unit) {
  if (!unit || ['implementation', 'recipe', 'gap', 'tests'].some((key) => key in entry)) throw new Error(`${component}: inapplicable stands alone, for an entry point with no implementation, recipe, gap or tests`);
  if (!sectionText(entry.inapplicable).includes('`' + unit + '`')) throw new Error(`${component}: its inapplicable names ${entry.inapplicable}, which is no section of the README that names \`${unit}\``);
  unitCoverage.push([unit, mappedCases(component, entry, unit)]);
  return `[Inapplicable](docs/REFERENCE.md#${entry.inapplicable}) | —`;
}
function evidenceCells(entry, component, unit = null) {
  if (!entry) return '— | —';
  if ('inapplicable' in entry) return inapplicableCells(entry, component, unit);
  if ('recipe' in entry && (!unit || 'implementation' in entry)) {
    throw new Error(`${component}: a recipe stands for a helper or an entry point without an implementation`);
  }
  if ('gap' in entry) return gapCells(entry, component, unit);
  const home = entry.recipe === undefined ? entry.implementation : `docs/REFERENCE.md#${entry.recipe}`;
  const found = entry.recipe === undefined ? existsSync(join(dir, entry.implementation ?? '')) : readmeAnchors.has(entry.recipe);
  if (!found || !entry.tests?.length) {
    throw new Error(`Missing implementation, recipe section or named tests for ${home}`);
  }
  for (const name of entry.tests) {
    if (!testFile(name)) throw new Error(`Missing named test ${name}`);
  }
  if (component && unit) unitCoverage.push([unit, mappedCases(component, entry, unit)]);
  else if (component) coverage.push([component, mappedCases(component, entry)]);
  const links = entry.tests.map((name) => `[${name}](${testFile(name)})`).join('<br>');
  return `[${entry.recipe === undefined ? 'Contract' : 'Recipe'}](${home}) | ${links}`;
}
for (const name of Object.keys(pins.components)) {
  if (!components.includes(name)) throw new Error(`Upstream component missing: ${name}`);
}
for (const name of Object.keys(pins.helpers)) {
  if (!helperNames.includes(name)) throw new Error(`Upstream helper missing: ${name}`);
}
const entryName = (path) => (path === '.' ? inventory.name : inventory.name + '/' + path.slice(2));
for (const path of Object.keys(pins.entries ?? {})) {
  if (!(path in otherExports)) throw new Error(`Upstream entry point missing: ${path}`);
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
  lines.push(`| ${definition} | ${evidenceCells(pins.components[name], name)} |`);
}
lines.push('', '## Upstream test cases of implemented components', '', 'The README section "Check compatibility" states which upstream cases belong to a component. Each maps to Exact tests or a reason in compatibility.json.', '', '| Component | Cases | Covered | Partly covered | Gap | Inapplicable | Unrelated |', '| --- | --- | --- | --- | --- | --- | --- |');
for (const [component, counts] of coverage) {
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  lines.push(`| ${component} | ${total} | ${counts.covered} | ${counts.partial} | ${counts.gap} | ${counts.inapplicable} | ${counts.unrelated} |`);
}
const helperRows = [];
for (const [name, target] of Object.entries(helpers)) {
  const page = new URL(target, 'https://ui-sdk.dev/docs/core/behaviors/');
  const definition = `[${name}](${source}apps/docs/content${page.pathname}.mdx${page.hash})`;
  helperRows.push(`| ${definition} | ${evidenceCells(pins.helpers[name], pins.helpers[name] && name, pins.helpers[name] && name)} |`);
}
const entryRows = [];
for (const [path, target] of Object.entries(otherExports)) {
  if (typeof target !== 'string') throw new Error(`Review upstream export targets for ${path}`);
  const sourcePath = target.includes('*') ? 'packages/core/package.json' : 'packages/core/' + target.replace(/^\.\//, '');
  const pinned = pins.entries?.[path];
  entryRows.push(`| [${entryName(path)}](${source}${sourcePath}) | ${evidenceCells(pinned, pinned && path, pinned && entryName(path))} |`);
}
lines.push('', '## Upstream test cases of implemented helpers and entry points', '', 'A helper or entry point owns the core test cases that reach it, as the README section "Check compatibility" states. Each maps to Exact tests or a reason in compatibility.json.', '', '| Helper or entry point | Cases | Covered | Partly covered | Gap | Inapplicable | Unrelated |', '| --- | --- | --- | --- | --- | --- | --- |');
for (const [unit, counts] of unitCoverage) {
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  lines.push(`| ${unit} | ${total} | ${counts.covered} | ${counts.partial} | ${counts.gap} | ${counts.inapplicable} | ${counts.unrelated} |`);
}
lines.push('', `## Named helpers (${helperNames.length})`, '', '| Helper | Exact implementation or recipe | Web evidence |', '| --- | --- | --- |', ...helperRows);
lines.push('', '## Other core package entry points', '', 'These exports also belong to the pinned release. An em dash means the entry point has no recorded compatibility test.', '', '| Entry point | Exact implementation or recipe | Web evidence |', '| --- | --- | --- |', ...entryRows);
const { presetVariantsMatch } = await import(pathToFileURL(join(dir, 'scripts/date-picker-presets.mjs')).href);
const stalePresets = presetVariantsMatch(readFileSync(join(dir, 'src/components/date-picker.contract'), 'utf8'));
if (stalePresets.length) throw new Error(`${stalePresets.join(' and ')} in src/components/date-picker.contract differ from what scripts/date-picker-presets.mjs makes of DatePicker and DateRangePicker. Run node scripts/date-picker-presets.mjs --write.`);
const { snippetDrift } = await import(pathToFileURL(join(dir, 'scripts/readme-snippets.mjs')).href);
const drifted = snippetDrift(dir, readme);
if (drifted.length) throw new Error(`README examples differ from the apps that check them:\n${drifted.join('\n')}`);
const rendered = lines.join('\n') + '\n';
const catalog = join(dir, 'CATALOG.md');
const outputs = [[catalog, rendered]];
for (const [path, content] of outputs) {
  if (mode === '--write') writeFileSync(path, content);
  else if (readFileSync(path, 'utf8') !== content) throw new Error(`${path} differs. Run catalog:update to regenerate it.`);
}
console.log(components.length + ' components, ' + helperNames.length + ' named helpers, ' + cases.length + ' upstream cases');
