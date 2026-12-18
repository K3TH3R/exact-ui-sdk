import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node hover-card-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/hover-card/hover-card-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'hover-card-corpus-'));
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

let now = 0;
let nextTimer = 1;
const timers = [];
globalThis.setTimeout = (fn, ms = 0) => { const id = nextTimer++; timers.push({ at: now + Math.max(0, Number(ms) || 0), fn, id }); return id; };
globalThis.clearTimeout = (id) => { const at = timers.findIndex((timer) => timer.id === id); if (at >= 0) timers.splice(at, 1); };
performance.now = () => now;
const advance = (to) => {
  for (;;) {
    timers.sort((a, b) => a.at - b.at || a.id - b.id);
    if (!timers.length || timers[0].at > to) break;
    const timer = timers.shift();
    now = timer.at;
    timer.fn();
  }
  now = to;
};

const { hoverCard } = await import(pathToFileURL(join(tree, 'packages/core/src/components/hover-card/hover-card.ts')).href);
const pointer = (type) => ({ type, pointerType: 'mouse', clientX: 0, clientY: 0, relatedTarget: null });

const ids = ['a', 'b', 'c'];
const delays = [0, 100, 300, 600];
const closeDelays = [0, 100, 300];
const gaps = [0, 1, 50, 99, 100, 101, 299, 300, 301, 599, 600, 601, 1000];
let seed = 20261125;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (items) => items[Math.floor(random() * items.length)];

const cases = [];
for (let n = 0; n < 240; n += 1) {
  advance(now + 10000);
  const start = now;
  const delay = Object.fromEntries(ids.map((id) => [id, pick(delays)]));
  const closeDelay = Object.fromEntries(ids.map((id) => [id, pick(closeDelays)]));
  const made = Object.fromEntries(ids.map((id) => [id, hoverCard({ id, delay: delay[id], closeDelay: closeDelay[id] })]));
  const steps = [];
  let over = null;
  let at = 0;
  const length = 6 + Math.floor(random() * 10);
  while (steps.length < length) {
    at += pick(gaps);
    const roll = random();
    let step;
    if (over === null && roll < 0.65) step = ['enter', pick(ids)];
    else if (over !== null && roll < 0.35) step = ['leave', over];
    else if (over !== null && made[over].api.isOpen() && roll < 0.5) step = ['cross', over];
    else if (roll < 0.85) step = ['wait', ''];
    else step = ['escape', ''];
    advance(start + at);
    const [kind, id] = step;
    if (kind === 'enter') { made[id].api.internal.hover.enter(pointer('pointerenter'), id, undefined); over = id; }
    if (kind === 'leave') { made[id].api.internal.hover.leave(pointer('pointerleave')); over = null; }
    if (kind === 'cross') { made[id].api.internal.hover.leave(pointer('pointerleave')); made[id].api.internal.hover.enter(pointer('pointerenter')); }
    if (kind === 'escape') for (const open of ids.filter((other) => made[other].api.isOpen())) made[open].api.close();
    advance(start + at);
    const open = ids.filter((other) => made[other].api.isOpen());
    if (open.length > 1) throw new Error(`upstream left ${open.join(' and ')} open at once`);
    steps.push([at, kind, id, open.length ? open[0] : '-']);
  }
  for (const id of ids) made[id].api.close();
  advance(now + 1000);
  for (const id of ids) made[id].destroy?.();
  cases.push({ delay, closeDelay, steps });
}
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({ upstream: pins.upstream, cases }) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run hover-card:update with the checkout to regenerate it.`);
console.log(`${cases.length} pointer sequences over three hover cards, ${cases.reduce((sum, c) => sum + c.steps.length, 0)} steps answered by upstream's hover card`);
