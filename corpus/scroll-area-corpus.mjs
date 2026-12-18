import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node scroll-area-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/scroll-area/scroll-area-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'scroll-area-corpus-'));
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

const model = await import(pathToFileURL(join(tree, 'packages/core/src/components/scroll-area/scroll-area-model.ts')).href);
const { draggedPosition, edgesOf, followsEnd, mainAxis, overflows, pageDirection, pageLength, positionAt, scrollbarShown, scrollsTowardStart, thumbGeometry, wheelPixels } = model;

let seed = 20261126;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (items) => items[Math.floor(random() * items.length)];
const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
const fraction = (low, high) => Math.round((low + random() * (high - low)) * 100) / 100;
const r6 = (n) => String(Math.round(n * 1000000) / 1000000);
const bit = (b) => (b ? '1' : '0');

const rows = [];
const add = (inputs, answer) => rows.push([inputs.map(String).join(';'), answer]);
const length = () => (random() < 0.15 ? pick([0, 1, 15, 16, 17]) : random() < 0.7 ? whole(20, 900) : fraction(20, 900));
const extent = (client) => (random() < 0.1 ? pick([0, client, client + 0.5, client + 1, client - 1]) : random() < 0.6 ? client + whole(0, 20000) : client + fraction(0, 3000));
const metrics = () => {
  const client = length();
  const scroll = extent(client);
  const max = Math.max(0, scroll - client);
  const position = random() < 0.1 ? pick([0, max, -whole(1, 80), max + whole(1, 80), max - 0.5, 0.5]) : random() < 0.5 ? whole(0, Math.floor(max)) : fraction(0, max);
  return { position, client, scroll };
};
const track = () => (random() < 0.08 ? pick([0, -1, 1, 16, 15]) : random() < 0.7 ? whole(16, 900) : fraction(16, 900));

for (let k = 0; k < 900; k += 1) {
  const m = metrics();
  const t = track();
  const g = thumbGeometry(m, t);
  add(['thumb', m.position, m.client, m.scroll, t], `${r6(g.size)},${r6(g.offset)}`);
}
for (let k = 0; k < 500; k += 1) {
  const m = metrics();
  const e = edgesOf(m);
  add(['edges', m.position, m.client, m.scroll], `${r6(e.before)},${r6(e.after)},${bit(e.atStart)},${bit(e.atEnd)},${r6(e.progress)}`);
}
for (let k = 0; k < 600; k += 1) {
  const m = metrics();
  const t = track();
  const start = random() < 0.8 ? m.position : fraction(-50, m.scroll + 50);
  const delta = random() < 0.1 ? pick([0, 1, -1, 2000, -2000]) : random() < 0.6 ? whole(-600, 600) : fraction(-600, 600);
  add(['dragged', start, delta, m.client, m.scroll, t], r6(draggedPosition(start, delta, m, t)));
}
for (let k = 0; k < 400; k += 1) {
  const m = metrics();
  const t = track();
  const point = random() < 0.1 ? pick([0, -10, t, t + 10, t / 2]) : random() < 0.6 ? whole(0, Math.max(0, Math.floor(t))) : fraction(-20, t + 20);
  add(['at', point, m.client, m.scroll, t], r6(positionAt(point, m, t)));
}
for (let k = 0; k < 400; k += 1) {
  const m = metrics();
  const t = track();
  const g = thumbGeometry(m, t);
  const point = random() < 0.25 ? pick([g.offset, g.offset + g.size, g.offset - 0.01, g.offset + g.size + 0.01]) : fraction(-10, t + 10);
  add(['page', point, g.size, g.offset], String(pageDirection(point, g)));
}
for (let client = 0; client <= 64; client += 1) add(['length', client], String(pageLength(client)));
for (let k = 0; k < 200; k += 1) {
  const client = random() < 0.5 ? whole(0, 2000) : fraction(0, 2000);
  add(['length', client], String(pageLength(client)));
}
for (let k = 0; k < 200; k += 1) {
  const delta = random() < 0.2 ? pick([0, 1, -1, 3, -3, 100, -100, 120, -120]) : fraction(-500, 500);
  const wheelMode = pick([0, 1, 2]);
  const line = pick([16, 20, 1]);
  const page = whole(0, 900);
  add(['wheel', delta, wheelMode, line, page], r6(wheelPixels(delta, wheelMode, line, page)));
}
for (const type of ['auto', 'always', 'scroll', 'hover']) {
  for (let flags = 0; flags < 16; flags += 1) {
    const [overflow, hovering, scrolling, dragging] = [1, 2, 4, 8].map((b) => Boolean(flags & b));
    add(['shown', type, bit(overflow), bit(hovering), bit(scrolling), bit(dragging)], bit(scrollbarShown(type, { overflow, hovering, scrolling, dragging })));
  }
}
for (const following of [true, false]) {
  for (const delta of [-100, -1, -0.5, 0, 0.5, 1, 100]) {
    for (const after of [0, 0.5, 0.99, 1, 1.01, 50]) add(['follows', bit(following), delta, after], bit(followsEnd(following, { delta, after })));
  }
}
for (let k = 0; k < 100; k += 1) {
  const following = random() < 0.5;
  const delta = fraction(-300, 300);
  const after = random() < 0.3 ? fraction(0, 2) : fraction(0, 3000);
  add(['follows', bit(following), delta, after], bit(followsEnd(following, { delta, after })));
}
for (const key of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'a', 'Enter', 'Tab', 'ArrowLeft', 'ArrowRight']) {
  for (const shift of [false, true]) for (const editing of [false, true]) add(['start', key, bit(shift), bit(editing)], bit(scrollsTowardStart(key, shift, editing)));
}
for (const overflowX of [false, true]) for (const overflowY of [false, true]) add(['axis', bit(overflowX), bit(overflowY)], mainAxis({ overflowX, overflowY }));
for (let k = 0; k < 200; k += 1) {
  const m = metrics();
  add(['overflows', m.client, m.scroll], bit(overflows(m)));
}
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({
  upstream: pins.upstream,
  columns: ['inputs', 'answer'],
  cases: rows,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run scroll-area:update with the checkout to regenerate it.`);
console.log(`${rows.length} cases of thumbGeometry, edgesOf, draggedPosition, positionAt, pageDirection, pageLength, wheelPixels, scrollbarShown, followsEnd, scrollsTowardStart, mainAxis and overflows, answered by upstream's functions`);
