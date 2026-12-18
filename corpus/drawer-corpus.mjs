import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node drawer-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/drawer/drawer-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'drawer-corpus-'));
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


const core = join(tree, 'packages/core/src');
const { resolveSnapPoints } = await import(pathToFileURL(join(core, 'foundation/motion/snap-points.ts')).href);
const { next, initialState } = await import(pathToFileURL(join(core, 'foundation/motion/machine.ts')).href);
const { sheetPhysics } = await import(pathToFileURL(join(core, 'foundation/motion/physics.ts')).href);
const local = (file, name) => {
  const text = readFileSync(join(core, file), 'utf8');
  const start = text.search(new RegExp(`^(?:function ${name}\\b|const ${name}\\b)`, 'm'));
  if (start < 0) throw new Error(`no ${name} in ${file}`);
  const body = text.slice(start);
  const end = body.startsWith('function') ? body.search(/^}$/m) + 1 : body.search(/\n\S/);
  const source = ts.transpileModule(body.slice(0, end), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return new Function(`${source}; return ${name};`)();
};
const stepSnapIndex = local('components/drawer/drawer-api.ts', 'stepSnapIndex');
const { dialogRefusal } = await import(pathToFileURL(join(core, 'components/dialog/dialog-api.ts')).href);
const snapPointOf = local('components/drawer/drawer.ts', 'snapPointOf');
const handleKeys = local('components/drawer/drawer.ts', 'handleKeys');

let seed = 20261125;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (items) => items[Math.floor(random() * items.length)];
const int = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));

const written = ['0.1', '0.25', '0.3', '0.5', '0.75', '0.9', '1', '1.0', '.5', '0.5000', '120', '200', '360', '640', '80px', '240px', '420px', '10rem', '20rem', '25%', '40%', '60%', '100%', 'content', ' 0.4 '];
const resolves = [];
for (let n = 0; n < 400; n += 1) {
  const points = Array.from({ length: int(0, 5) }, () => pick(written));
  const container = pick([480, 640, 720, 844, 900, 1024]);
  const content = pick([0, 60, 200, 320, 480, 600, container - 48, container + 100]);
  const rem = pick([16, 16, 20, 24]);
  const resolved = resolveSnapPoints((points.length ? points : ['content']).map(snapPointOf), { container, content, rootFontSize: rem });
  resolves.push({ points, container, content, rem, resolved: resolved.map(({ id, extent, ids }) => [id, extent, ids]) });
}

for (const points of [['100.004px', '101.0035px'], ['100.006px', '101.009px'], ['100.004px', '101.0035px', '102.004px'], ['100.006px', '101.009px', '102.01px'], ['50.996px', '52px', '53.004px'], ['200px', '200.5px', '201.2px', '202.199px']]) {
  for (const content of [900, 201]) {
    const resolved = resolveSnapPoints(points.map(snapPointOf), { container: 900, content, rootFontSize: 16 });
    resolves.push({ points, container: 900, content, rem: 16, resolved: resolved.map(({ id, extent, ids }) => [id, extent, ids]) });
  }
}

const physics = sheetPhysics.ios;
const drags = [];
for (let n = 0; n < 600; n += 1) {
  const container = pick([640, 844, 900]);
  const content = pick([300, 480, container - 48]);
  const points = pick([['content'], ['0.25', '0.5', '1'], ['0.5', '1'], ['0.3', '0.6'], ['120', '0.5', 'content'], ['0.4']]);
  const resolved = resolveSnapPoints(points.map(snapPointOf), { container, content, rootFontSize: 16 });
  const extents = resolved.map((point) => point.extent);
  const dismissible = random() < 0.7;
  const pointer = random() < 0.6 ? 'mouse' : 'touch';
  const startIndex = int(0, extents.length - 1);
  const config = { snapPoints: resolved.map(({ id, extent }) => ({ id, extent })), dimension: container, dismissible, expandOnScroll: true, physics };
  let state = initialState(extents[startIndex], startIndex);
  state = next(state, { type: 'down', time: 0, x: 0, y: 0, pointer }, config).state;
  const moves = [];
  let x = 0;
  let y = 0;
  const count = int(1, 12);
  const sideways = random() < 0.15;
  for (let k = 0; k < count; k += 1) {
    x += sideways ? int(-12, 12) : int(-2, 2);
    y += pick([int(-60, 60), int(-8, 8), int(-200, 200)]);
    const moved = next(state, { type: 'move', time: 16 * (k + 1), x, y, scroll: null }, config);
    state = moved.state;
    moves.push([x, y, state.phase === 'dragging' ? Math.round(state.extent * 1e6) / 1e6 : state.phase]);
  }
  const velocity = pick([0, 0.2, -0.2, 0.49, -0.49, 0.51, -0.51, 1, -1, 2.5, -2.5, 4, -4, Math.round((random() * 8 - 4) * 100) / 100]);
  const up = next(state, { type: 'up', time: 16 * (count + 1), velocity }, config);
  const outcome = up.effects.find((effect) => effect.type === 'dismiss' || effect.type === 'attempt-dismiss');
  const settled = up.state.phase === 'settling' ? up.state.targetIndex : 'none';
  drags.push({ extents, dismissible, pointer, startIndex, moves, velocity, settled, outcome: outcome ? (outcome.type === 'dismiss' ? 'dismiss' : 'attempt') : '' });
}

const steps = [];
for (const count of [0, 1, 2, 3, 4]) for (let index = -1; index < Math.max(count, 1); index += 1) for (const action of ['cycle', 'expand', 'collapse', 'first', 'last']) steps.push([index, count, action, stepSnapIndex(index, count, action)]);
const keys = [];
for (const side of ['bottom', 'top', 'left', 'right']) for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'Enter']) keys.push([side, key, key === 'Home' ? 'first' : key === 'End' ? 'last' : handleKeys[side][key] ?? '']);
const refusals = [];
for (const reason of ['escape-key', 'outside-press', 'swipe', 'close-press', 'focus-out']) for (const dismissible of [true, false]) for (const outsidePress of [true, false]) refusals.push([reason, dismissible, outsidePress, dialogRefusal(reason, { dismissible, outsidePress, pending: false, beside: false }) ?? '']);
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({ upstream: pins.upstream, resolves, drags, steps, keys, refusals }) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run drawer:update with the checkout to regenerate it.`);
console.log(`${resolves.length} snap point lists resolved, 12 of them points about 1 px apart, ${drags.length} drags released, ${steps.length} handle steps, ${keys.length} handle keys and ${refusals.length} refused dismissals answered by upstream's drawer`);
