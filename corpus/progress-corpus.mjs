import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node progress-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/progress/progress-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'progress-corpus-'));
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

const { progress } = await import(pathToFileURL(join(tree, 'packages/core/src/components/progress/progress.ts')).href);
const { attrs, partState } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/kernel/part.ts')).href);

let seed = 20261122;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (items) => items[Math.floor(random() * items.length)];
const thousandths = (n) => Math.round(n * 1000) / 1000;
const texts = ['', '', '', '128 GB', '$40.00', '3 of 12 files'];
const labels = ['', '', '', 'Waiting for files', '3 of 12 files'];
const absent = (value) => (value === undefined ? '-' : String(value));

const cases = [];
while (cases.length < 300) {
  const min = pick([0, 0, 0, 0, 1, 10, -50, 50, 0.5]);
  const max = pick([100, 100, 12, 5, 150, 200, 1, min, min - 5, min + 1]);
  const low = Math.min(min, max) - 30;
  const high = Math.max(min, max) + 30;
  const kind = random();
  const value = kind < 0.15 ? null
    : kind < 0.3 ? pick([min, max, (min + max) / 2])
    : kind < 0.65 ? Math.round(low + random() * (high - low))
    : thousandths(low + random() * (high - low));
  const text = pick(texts);
  const label = pick(labels);
  const bar = progress({ id: 'p', value, min, max, ...(text ? { format: () => text } : {}), ...(label ? { getValueLabel: () => label } : {}) });
  const root = attrs(bar.part('root'));
  const style = attrs(bar.part('indicator')).style;
  const width = style === undefined ? '-' : /(?:^|;)width:([^;]+)/.exec(style)[1];
  cases.push([
    value === null ? 'null' : String(value), String(min), String(max), text, label,
    absent(root['aria-valuenow']), absent(root['aria-valuemin']), absent(root['aria-valuemax']), absent(root['aria-valuetext']),
    width, partState(bar.part('value')).text, partState(bar.part('root')).status,
  ]);
}
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({
  upstream: pins.upstream,
  columns: ['value', 'min', 'max', 'text', 'valueLabel', 'aria-valuenow', 'aria-valuemin', 'aria-valuemax', 'aria-valuetext', 'width', 'shown', 'status'],
  cases,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run progress:update with the checkout to regenerate it.`);
console.log(`${cases.length} readings of generated progress bars, answered by upstream's progress`);
