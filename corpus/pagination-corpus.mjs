import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node pagination-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/pagination/pagination-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'pagination-corpus-'));
execFileSync('sh', ['-c', 'git -C "$1" archive "$2" packages/core | tar -x -C "$3"', 'archive', checkout, pins.upstream, tree]);

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (!context.parentURL?.startsWith('file:') || !specifier.startsWith('.')) throw error;
      const base = fileURLToPath(new URL(specifier, context.parentURL));
      for (const candidate of [`${base}.ts`, join(base, 'index.ts')]) {
        if (existsSync(candidate)) return { url: pathToFileURL(candidate).href, shortCircuit: true };
      }
      throw error;
    }
  },
  load(url, context, nextLoad) {
    if (!url.endsWith('.ts')) return nextLoad(url, context);
    const source = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: false } }).outputText;
    return { format: 'module', source, shortCircuit: true };
  },
});

const { paginationRange, clampPage, pageCountOf } = await import(pathToFileURL(join(tree, 'packages/core/src/components/pagination/pagination-range.ts')).href);

let seed = 20261126;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (items) => items[Math.floor(random() * items.length)];
const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
const odd = () => pick([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1, -3, 0, 0.5, 1.5, 2.7, -0.4]);
const tenths = (n) => Math.round(n * 10) / 10;

const rows = [];
const add = (page, count, siblings, boundaries, total, size) => {
  const shown = paginationRange({ page, pageCount: count, siblings, boundaries }).map((item) => (typeof item === 'number' ? String(item) : '…')).join(' ');
  rows.push([page, count, siblings, boundaries, total, size].map(String).concat([shown, String(clampPage(page, count)), String(pageCountOf(total, size))]));
};
for (let count = 0; count <= 10; count += 1) for (let page = 1; page <= Math.max(1, count); page += 1) add(page, count, 1, 1, count * 10, 10);
for (const siblings of [0, 1, 2, 3]) for (const boundaries of [0, 1, 2]) {
  for (const count of [16, 37]) {
    for (let page = 1; page <= count; page += 3) add(page, count, siblings, boundaries, whole(0, 500), whole(1, 50));
    add(count, count, siblings, boundaries, count, 1);
  }
}
const fixed = rows.length;
while (rows.length < fixed + 400) {
  const kind = random();
  const count = kind < 0.6 ? whole(0, 60) : kind < 0.8 ? whole(60, 2000) : kind < 0.9 ? tenths(random() * 40) : odd();
  const page = random() < 0.8 ? whole(-2, (Number.isFinite(count) ? Math.max(1, count) : 20) + 2) : random() < 0.5 ? tenths(random() * 30) : odd();
  const siblings = random() < 0.85 ? whole(0, 4) : random() < 0.5 ? tenths(random() * 4) : odd();
  const boundaries = random() < 0.85 ? whole(0, 3) : random() < 0.5 ? tenths(random() * 3) : odd();
  const total = random() < 0.85 ? whole(0, 1000) : random() < 0.5 ? tenths(random() * 300) : odd();
  const size = random() < 0.85 ? whole(1, 50) : random() < 0.5 ? tenths(random() * 20) : odd();
  add(page, count, siblings, boundaries, total, size);
}
add(500000, 1000000, 1, 1, 1000000, 10);
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({
  upstream: pins.upstream,
  columns: ['page', 'pageCount', 'siblings', 'boundaries', 'total', 'pageSize', 'range', 'clampPage', 'pageCountOf'],
  cases: rows,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run pagination:update with the checkout to regenerate it.`);
console.log(`${rows.length} cases of paginationRange, clampPage and pageCountOf, answered by upstream's functions`);
