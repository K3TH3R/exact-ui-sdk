import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node navigation-menu-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/navigation-menu/navigation-menu-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'navigation-menu-corpus-'));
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


const { listKey, panelKey, stepIndex, isModified } = await import(pathToFileURL(join(tree, 'packages/core/src/components/navigation-menu/navigation-menu-keyboard.ts')).href);
const { createSafeArea } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/popups/safe-area.ts')).href);

let seed = 20261126;
const random = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (items) => items[Math.floor(random() * items.length)];
const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
const KEYS = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' ', 'Tab', 'PageDown', 'a'];
const step = (value) => (value === 1 ? 'next' : value === -1 ? 'previous' : value === undefined ? '' : value);

const keys = [];
for (const key of KEYS) for (const orientation of ['horizontal', 'vertical']) for (const rtl of [false, true]) for (const mods of ['', 'A', 'C', 'M', 'S']) {
  const count = whole(1, 6);
  const index = whole(0, count - 1);
  const event = { altKey: mods === 'A', ctrlKey: mods === 'C', metaKey: mods === 'M', shiftKey: mods === 'S' };
  const list = listKey(key, orientation, rtl);
  const panel = panelKey(key, rtl);
  keys.push([key, orientation, rtl ? '1' : '0', mods, String(index), String(count), isModified(event) ? '1' : '0', step(list), step(panel), list === undefined || list === 'enter' ? '-' : String(stepIndex(index, list, count)), panel === undefined ? '-' : String(stepIndex(index, panel, count))]);
}

const aims = [];
while (aims.length < 300) {
  const beside = random() < 0.4;
  const rect = { left: whole(0, 400), top: whole(0, 300), width: whole(60, 360), height: whole(40, 260) };
  const flipped = random() < 0.25;
  const apex = beside
    ? { x: flipped ? rect.left + rect.width + whole(2, 40) : rect.left - whole(2, 40), y: rect.top + whole(-20, rect.height + 20) }
    : { x: rect.left + whole(-20, rect.width + 20), y: flipped ? rect.top + rect.height + whole(2, 40) : rect.top - whole(2, 40) };
  const popup = { getBoundingClientRect: () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height }) };
  const area = createSafeArea();
  area.start(apex, popup, beside ? 'x' : 'y');
  const points = [];
  let at = { ...apex };
  const length = whole(1, 8);
  for (let i = 0; i < length; i += 1) {
    at = random() < 0.7
      ? { x: at.x + (beside ? (flipped ? -1 : 1) * whole(0, 30) : whole(-25, 25)), y: at.y + (beside ? whole(-25, 25) : (flipped ? -1 : 1) * whole(0, 30)) }
      : { x: at.x + whole(-40, 40), y: at.y + whole(-40, 40) };
    points.push({ ...at, inside: area.contains(at, () => {}) });
  }
  area.stop();
  aims.push([String(apex.x), String(apex.y), String(rect.left), String(rect.top), String(rect.width), String(rect.height), beside ? 'x' : 'y', points.map((p) => `${p.x},${p.y}`).join('|'), points.map((p) => (p.inside ? '1' : '0')).join('')]);
}
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({
  upstream: pins.upstream,
  keys: { columns: ['key', 'orientation', 'rtl', 'modifier', 'index', 'count', 'modified', 'listKey', 'panelKey', 'listIndex', 'panelIndex'], cases: keys },
  aims: { columns: ['apexX', 'apexY', 'left', 'top', 'width', 'height', 'axis', 'points', 'inside'], cases: aims },
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run navigation-menu:update with the checkout to regenerate it.`);
console.log(`${keys.length} keys answered by upstream's listKey, panelKey, stepIndex and isModified, and ${aims.length} pointer paths answered by its safe area`);
