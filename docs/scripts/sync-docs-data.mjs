#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const mode = process.argv.includes('--check') ? '--check' : '--write';
const docsDir = dirname(dirname(fileURLToPath(import.meta.url)));
const repoDir = resolve(docsDir, '..');
const outDir = join(docsDir, 'src', 'data', 'generated');

const pkg = JSON.parse(readFileSync(join(repoDir, 'package.json'), 'utf8'));
const compat = JSON.parse(readFileSync(join(repoDir, 'compatibility.json'), 'utf8'));
const inventory = JSON.parse(readFileSync(join(repoDir, 'scripts', 'upstream-inventory.json'), 'utf8'));
const readme = readFileSync(join(repoDir, 'docs', 'REFERENCE.md'), 'utf8');
const exactRequestsMd = readFileSync(join(repoDir, 'exact-requests.md'), 'utf8');
const indexRel = (pkg.exports?.['.'] ?? './src/index.contract').replace(/^\.\//, '');
const indexContract = readFileSync(join(repoDir, indexRel), 'utf8');
const indexDir = dirname(indexRel);

// 1. Parse src/index.contract for authoritative public exports per module
const publicExportsByFile = new Map();
for (const line of indexContract.split('\n')) {
  const m = /^use\s+(.+?)\s+from\s+"(\.[^"]+\.contract)"/.exec(line.trim());
  if (!m) continue;
  const names = m[1].split(',').map((s) => s.trim()).filter(Boolean);
  const resolved = join(indexDir, m[2]).replace(/\\/g, '/');
  publicExportsByFile.set(resolved, new Set(names));
}

// 2. Collect verified test names -> files (same rules as catalog.mjs)
const testFiles = new Map();
const testDir = join(repoDir, 'test');
const testGroups = readdirSync(testDir, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .sort();

for (const group of testGroups) {
  const groupDir = join(testDir, group);
  for (const file of readdirSync(groupDir).filter((f) => f.endsWith('.test.contract')).sort()) {
    for (const line of readFileSync(join(groupDir, file), 'utf8').split('\n')) {
      const m = /^test\s+("(?:[^"\\]|\\.)*")/.exec(line);
      if (m) testFiles.set(JSON.parse(m[1]), `test/${group}/${file}`);
    }
  }
  const axPath = join(groupDir, 'app.ax.mjs');
  if (existsSync(axPath)) {
    const checks = (await import(pathToFileURL(axPath).href)).default;
    for (const check of checks) {
      testFiles.set(check.name, `test/${group}/app.ax.mjs`);
    }
  }
}

// 3. Parse every .contract file
function parseContractFile(filePath, publicSet) {
  const text = readFileSync(filePath, 'utf8');
  const lines = text.split('\n');
  const components = [];
  const shapes = [];
  const functions = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    // shape Name (legacy) or type Name = { ... } (Contract Slate v1)
    const shapeMatch = /^shape\s+(\w+)\b/.exec(line);
    if (shapeMatch) {
      const name = shapeMatch[1];
      const fields = [];
      let j = i + 1;
      while (j < lines.length && (/^\s+/.test(lines[j]) || lines[j].trim() === '')) {
        const trimmed = lines[j].trim();
        if (trimmed && !trimmed.startsWith('//') && !trimmed.startsWith('#')) {
          const fm = /^(\w+)(\??):\s*(.+)$/.exec(trimmed);
          if (fm) fields.push({ name: fm[1], optional: fm[2] === '?', type: fm[3].trim() });
        }
        j += 1;
      }
      if (!publicSet || publicSet.has(name)) {
        shapes.push({ name, fields });
      }
      continue;
    }

    const typeMatch = /^type\s+(\w+)\s*=\s*\{(.*)$/.exec(line);
    if (typeMatch) {
      const name = typeMatch[1];
      const fields = [];
      let body = typeMatch[2];
      let j = i;
      while (!body.includes('}') && j + 1 < lines.length) {
        j += 1;
        body += '\n' + lines[j];
      }
      const inner = body.slice(0, body.indexOf('}') === -1 ? body.length : body.indexOf('}'));
      for (const rawPart of inner.split(/[\n,]/)) {
        const trimmed = rawPart.replace(/\/\/.*$/, '').trim();
        if (!trimmed) continue;
        const fm = /^(\w+)(\??):\s*(.+)$/.exec(trimmed);
        if (fm) fields.push({ name: fm[1], optional: fm[2] === '?', type: fm[3].trim() });
      }
      if (!publicSet || publicSet.has(name)) {
        shapes.push({ name, fields });
      }
      i = j;
      continue;
    }

    // component Name
    const compMatch = /^component\s+(\w+)\b/.exec(line);
    if (compMatch) {
      const name = compMatch[1];
      const props = [];
      let hasSlot = false;
      let inProps = false;
      let propsIndent = 0;
      let j = i + 1;
      while (j < lines.length && (/^\s+/.test(lines[j]) || lines[j].trim() === '')) {
        const raw = lines[j];
        const trimmed = raw.trim();
        const indent = raw.length - raw.trimStart().length;
        if (trimmed === '') {
          j += 1;
          continue;
        }
        if (/^slot\b/.test(trimmed) && indent <= 2) {
          hasSlot = true;
          inProps = false;
        } else if (/^props\b/.test(trimmed) && indent <= 2) {
          inProps = true;
          propsIndent = indent;
        } else if (indent <= propsIndent && inProps) {
          inProps = false;
        } else if (inProps) {
          const pm = /^(\w+)(\??):\s*(.+)$/.exec(trimmed);
          if (pm) {
            const rawType = pm[3].trim();
            const eqIdx = rawType.indexOf(' = ');
            const type = eqIdx !== -1 ? rawType.slice(0, eqIdx).trim() : rawType;
            const defaultValue = eqIdx !== -1 ? rawType.slice(eqIdx + 3).trim() : null;
            props.push({
              name: pm[1],
              optional: pm[2] === '?' || defaultValue !== null,
              type,
              ...(defaultValue !== null ? { defaultValue } : {}),
            });
          }
        }
        j += 1;
      }
      if (!publicSet || publicSet.has(name)) {
        components.push({ name, hasSlot, props });
      }
      continue;
    }

    // fn name(params) -> retType = ... (Slate v1) or fn name(params): retType = ... (legacy)
    const fnMatch = /^fn\s+(\w+)\s*\(([^)]*)\)\s*(?:->|:)\s*([^=]+?)(?:\s*=|$)/.exec(line);
    if (fnMatch) {
      const name = fnMatch[1];
      if (!publicSet || publicSet.has(name)) {
        functions.push({
          name,
          params: fnMatch[2].trim(),
          returnType: fnMatch[3].trim(),
        });
      }
    }
  }

  const roles = [...new Set([...text.matchAll(/\brole="([^"]+)"/g)].map((m) => m[1]))].sort();
  const ariaAttrs = [...new Set([...text.matchAll(/\b(aria-[a-z-]+)=/g)].map((m) => m[1]))].sort();

  return {
    components,
    shapes,
    functions,
    roles,
    ariaAttrs,
    lineCount: lines.length,
  };
}

const upstreamComponentSet = new Set(inventory.components);
const exportedModules = Object.entries(pkg.exports ?? {})
  .filter(([subpath, target]) => subpath !== '.' && typeof target === 'string' && target.endsWith('.contract'))
  .map(([subpath, target]) => ({
    slug: subpath.replace(/^\.\//, ''),
    file: target.replace(/^\.\//, ''),
  }))
  .sort((a, b) => a.slug.localeCompare(b.slug));

const api = {};
let totalPublicComponents = 0;
let totalPublicShapes = 0;
let totalPublicFns = 0;

for (const { slug, file } of exportedModules) {
  const publicSet = publicExportsByFile.get(file) ?? null;
  const parsed = parseContractFile(join(repoDir, file), publicSet);
  const isComponentModule =
    upstreamComponentSet.has(slug) || slug === 'nested-navigation-menu';
  const kind = isComponentModule && slug !== 'preferences' ? 'component' : 'core';

  totalPublicComponents += parsed.components.length;
  totalPublicShapes += parsed.shapes.length;
  totalPublicFns += parsed.functions.length;

  api[slug] = {
    slug,
    file,
    importPath: `${pkg.name}/${slug}`,
    kind,
    exports: publicSet ? [...publicSet] : [],
    ...parsed,
  };
}

// 4. Summarize compatibility.json (components, helpers, entries)
function summarizeMapping(upstreamObj) {
  const counts = {
    total: 0,
    covered: 0,
    partial: 0,
    gap: 0,
    inapplicable: 0,
    unrelated: 0,
  };
  const testSet = new Set();

  for (const titles of Object.values(upstreamObj ?? {})) {
    for (const target of Object.values(titles)) {
      counts.total += 1;
      if (Array.isArray(target)) {
        counts.covered += 1;
        for (const t of target) testSet.add(t);
      } else if (typeof target === 'string') {
        if (target.startsWith('gap:')) counts.gap += 1;
        else if (target.startsWith('inapplicable:')) counts.inapplicable += 1;
        else if (target.startsWith('unrelated:')) counts.unrelated += 1;
      } else if (target && typeof target === 'object') {
        if (Array.isArray(target.tests)) {
          for (const t of target.tests) testSet.add(t);
        }
        if (target.gap) counts.partial += 1;
        else if (target.inapplicable && target.tests?.length) counts.covered += 1;
        else counts.partial += 1;
      }
    }
  }

  const tests = [...testSet]
    .sort()
    .map((name) => ({ name, file: testFiles.get(name) ?? null }));

  return { counts, tests };
}

function classifyStatus(entry, counts) {
  if (entry.implementation) return 'contract';
  if (entry.recipe) return 'recipe';
  if (entry.gap) return 'gap';
  if (entry.inapplicable) return 'inapplicable';
  if (counts.gap > 0 && counts.covered === 0) return 'gap';
  return 'contract';
}

const compatSummary = {
  components: {},
  helpers: {},
  entries: {},
  totals: {
    components: { total: 0, contract: 0, recipe: 0, gap: 0, inapplicable: 0 },
    helpers: { total: 0, contract: 0, recipe: 0, gap: 0, inapplicable: 0 },
    entries: { total: 0, contract: 0, recipe: 0, gap: 0, inapplicable: 0 },
    uniqueVerifiedTests: testFiles.size,
    upstreamCases: Object.values(inventory.files).reduce(
      (sum, titles) => sum + Object.keys(titles).length,
      0,
    ),
  },
};

for (const slug of inventory.components) {
  const entry = compat.components?.[slug] ?? {};
  const { counts, tests } = summarizeMapping(entry.upstream);
  const status = classifyStatus(entry, counts);
  compatSummary.totals.components.total += 1;
  compatSummary.totals.components[status] += 1;
  compatSummary.components[slug] = {
    slug,
    implementation: entry.implementation ?? null,
    recipe: entry.recipe ?? null,
    gap: entry.gap ?? null,
    inapplicable: entry.inapplicable ?? null,
    status,
    upstreamUrl: `https://ui-sdk.dev/docs/react/components/${slug}`,
    counts,
    tests,
  };
}

for (const [name, targetPath] of Object.entries(inventory.helpers ?? {})) {
  const entry = compat.helpers?.[name] ?? {};
  const { counts, tests } = summarizeMapping(entry.upstream);
  const status = classifyStatus(entry, counts);
  compatSummary.totals.helpers.total += 1;
  compatSummary.totals.helpers[status] += 1;
  compatSummary.helpers[name] = {
    name,
    implementation: entry.implementation ?? null,
    recipe: entry.recipe ?? null,
    gap: entry.gap ?? null,
    inapplicable: entry.inapplicable ?? null,
    status,
    upstreamUrl: `https://ui-sdk.dev/docs/core/behaviors/${targetPath.replace(/^\.\//, '')}`,
    counts,
    tests,
  };
}

for (const [entryPath] of Object.entries(inventory.otherExports ?? {})) {
  if (entryPath === '.') continue;
  const entry = compat.entries?.[entryPath] ?? {};
  const { counts, tests } = summarizeMapping(entry.upstream);
  const status = classifyStatus(entry, counts);
  compatSummary.totals.entries.total += 1;
  compatSummary.totals.entries[status] += 1;
  compatSummary.entries[entryPath] = {
    path: entryPath,
    implementation: entry.implementation ?? null,
    recipe: entry.recipe ?? null,
    gap: entry.gap ?? null,
    inapplicable: entry.inapplicable ?? null,
    status,
    counts,
    tests,
  };
}

// 5. Parse "Not implemented in `X`:" parity gaps from README.md (same logic as catalog.mjs)
const readmeLines = readme.split('\n');
function readReadmeGaps(componentName, seen = new Set()) {
  if (seen.has(componentName)) return [];
  seen.add(componentName);
  const start = readmeLines.indexOf(`Not implemented in \`${componentName}\`:`);
  const shared = readmeLines.find((line) =>
    line.startsWith(`Not implemented in \`${componentName}\`: the lists of `),
  );
  if (start === -1 && shared) {
    return [...shared.matchAll(/`([^`]+)`/g)]
      .slice(1)
      .flatMap(([, name]) => readReadmeGaps(name, seen));
  }
  if (start === -1) return [];
  const items = [];
  for (let k = start + 1; k < readmeLines.length; k += 1) {
    if (readmeLines[k] === '' && !items.length) continue;
    if (!readmeLines[k].startsWith('- ')) break;
    items.push(readmeLines[k].slice(2));
  }
  return items;
}

const gapNames = new Set();
for (const line of readmeLines) {
  const m = /^Not implemented in `([^`]+)`:/.exec(line);
  if (m) gapNames.add(m[1]);
}
const gaps = {};
for (const name of [...gapNames].sort()) {
  gaps[name] = readReadmeGaps(name);
}

// Map module slug -> gaps via its primary component name or camel/pascal match
const gapsBySlug = {};
for (const [slug, mod] of Object.entries(api)) {
  const primaryComp = mod.components[0]?.name;
  const found = [];
  const seenItems = new Set();
  for (const candidate of [primaryComp, ...mod.components.map((c) => c.name)]) {
    if (!candidate || !gaps[candidate]) continue;
    for (const item of gaps[candidate]) {
      if (!seenItems.has(item)) {
        seenItems.add(item);
        found.push(item);
      }
    }
  }
  if (found.length) gapsBySlug[slug] = found;
}

// 6. Parse README.md sections for verified Contract snippets & lead sentences
const snippets = {};
let currentHeading = null;
let currentLines = [];
function flushSection() {
  if (!currentHeading) return;
  const slug = currentHeading
    .toLowerCase()
    .replace(/[`'"()]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const body = currentLines.join('\n').trim();
  const codeBlocks = [...body.matchAll(/```contract\n([\s\S]*?)```/g)].map((m) => m[1].trim());
  const firstPara =
    body
      .split(/\n\n+/)
      .find((p) => p.trim() && !p.trim().startsWith('```') && !p.trim().startsWith('#'))
      ?.replace(/\n/g, ' ')
      .trim() ?? '';
  snippets[slug] = {
    heading: currentHeading,
    summary: firstPara,
    contractSnippets: codeBlocks,
  };
}
for (const line of readmeLines) {
  const hm = /^##\s+(.+)$/.exec(line);
  if (hm) {
    flushSection();
    currentHeading = hm[1].trim();
    currentLines = [];
  } else if (currentHeading) {
    currentLines.push(line);
  }
}
flushSection();

// 7. Parse exact-requests.md
function parseMarkdownTable(sectionText) {
  const rows = [];
  for (const line of sectionText.split('\n')) {
    if (!line.startsWith('|')) continue;
    const cols = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cols.length < 3) continue;
    if (cols[0] === 'Request' || cols[0].startsWith('---')) continue;
    rows.push(cols);
  }
  return rows;
}
const resolvedPart = exactRequestsMd.split('## Resolved upstream')[1]?.split('## Filed')[0] ?? '';
const filedPart = exactRequestsMd.split('## Filed')[1] ?? '';
const exactRequests = {
  pin: compat.exact,
  resolved: parseMarkdownTable(resolvedPart).map(([request, impact, resolvedBy]) => ({
    request,
    impact,
    resolvedBy,
  })),
  filed: parseMarkdownTable(filedPart).map(([request, link, nextStep]) => ({
    request,
    link,
    nextStep,
  })),
};

// 8. Collect live component previews (docs/previews/*.contract + docs/public/previews/*.html)
const previewsSrcDir = join(docsDir, 'previews');
const previewsOutDir = join(docsDir, 'public', 'previews');
const previewHeightsPath = join(previewsSrcDir, 'heights.json');
const previewHeights = existsSync(previewHeightsPath)
  ? JSON.parse(readFileSync(previewHeightsPath, 'utf8'))
  : {};
const previews = {};
if (existsSync(previewsSrcDir)) {
  for (const file of readdirSync(previewsSrcDir).filter((f) => f.endsWith('.contract')).sort()) {
    const slug = file.slice(0, -'.contract'.length);
    const source = readFileSync(join(previewsSrcDir, file), 'utf8').trim();
    const htmlPath = join(previewsOutDir, `${slug}.html`);
    const built = existsSync(htmlPath);
    previews[slug] = {
      slug,
      built,
      height: Number(previewHeights[slug] ?? 320),
      source,
    };
  }
}

// 9. Aggregate meta.json
const componentModules = Object.values(api).filter((m) => m.kind === 'component');
const coreModules = Object.values(api).filter((m) => m.kind === 'core');

const meta = {
  packageName: pkg.name,
  version: pkg.version,
  description: pkg.description,
  repositoryUrl: 'https://github.com/K3TH3R/exact-ui-sdk',
  upstreamVersion: inventory.version,
  upstreamCommit: compat.upstream,
  exactCommit: compat.exact,
  stats: {
    componentModules: componentModules.length,
    upstreamComponents: inventory.components.length,
    coreModules: coreModules.length,
    totalModules: exportedModules.length,
    publicComponents: totalPublicComponents,
    publicShapes: totalPublicShapes,
    publicFunctions: totalPublicFns,
    verifiedTests: testFiles.size,
    upstreamCases: compatSummary.totals.upstreamCases,
    upstreamHelpers: compatSummary.totals.helpers.total,
    upstreamEntries: compatSummary.totals.entries.total,
    livePreviews: Object.values(previews).filter((p) => p.built).length,
  },
};

const outputs = {
  'meta.json': meta,
  'api.json': api,
  'compatibility.json': compatSummary,
  'gaps.json': { byName: gaps, bySlug: gapsBySlug },
  'snippets.json': snippets,
  'exact-requests.json': exactRequests,
  'previews.json': previews,
};

mkdirSync(outDir, { recursive: true });
let drifted = [];
for (const [filename, value] of Object.entries(outputs)) {
  const target = join(outDir, filename);
  const content = JSON.stringify(value, null, 2) + '\n';
  if (mode === '--write') {
    writeFileSync(target, content);
  } else {
    const existing = existsSync(target) ? readFileSync(target, 'utf8') : null;
    if (existing !== content) drifted.push(filename);
  }
}

if (mode === '--check' && drifted.length) {
  console.error(`Docs generated data out of date: ${drifted.join(', ')}. Run: npm --prefix docs run sync`);
  process.exit(1);
}

console.log(
  `docs data ${mode === '--check' ? 'verified' : 'synced'}: ${meta.stats.componentModules} component modules, ${meta.stats.coreModules} core modules, ${meta.stats.publicComponents} components, ${meta.stats.publicShapes} shapes, ${meta.stats.publicFunctions} fns, ${meta.stats.verifiedTests} verified tests`,
);
