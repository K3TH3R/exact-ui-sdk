import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node resizable-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/resizable/resizable-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'resizable-corpus-'));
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

const L = await import(pathToFileURL(join(tree, 'packages/core/src/components/resizable/resizable-layout.ts')).href);
const { resizable } = await import(pathToFileURL(join(tree, 'packages/core/src/components/resizable/resizable.ts')).href);

const generator = (start) => { let state = start >>> 0; return () => { state = (state + 0x6d2b79f5) >>> 0; let x = Math.imul(state ^ (state >>> 15), 1 | state); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
const random = generator(20261126);
const pick = (items) => items[Math.floor(random() * items.length)];
const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
const chance = (p) => random() < p;
const num = (n) => String(n);
const list = (xs) => xs.map(num).join(',');
const bit = (b) => (b ? '1' : '0');
const boundsText = (panels) => panels.map((p) => [p.min, p.max, bit(p.collapsible), p.collapsed, p.initial === undefined ? '-' : p.initial].map(String).join('/')).join('|');

const sizeText = (kind) => {
  const n = pick([whole(0, 100), whole(0, 100), Math.round(random() * 1000) / 10, Math.round(random() * 10000) / 100]);
  if (kind === 'px') return `${pick([whole(20, 400), Math.round(random() * 4000) / 10])}px`;
  if (kind === 'rem') return `${pick([whole(1, 20), Math.round(random() * 200) / 10])}rem`;
  if (kind === '%') return `${n}%`;
  return `${n}`;
};
const anySize = () => (chance(0.25) ? '' : sizeText(pick(['', '', '%', 'px', 'rem'])));
const specOf = (collapsible) => {
  const min = chance(0.3) ? '' : pick([`${whole(0, 30)}`, `${whole(5, 25)}%`, `${whole(60, 200)}px`, `${whole(4, 12)}rem`]);
  const max = chance(0.6) ? '' : pick([`${whole(30, 90)}`, `${whole(40, 80)}%`, `${whole(200, 600)}px`]);
  const collapsedSize = collapsible && chance(0.3) ? pick([`${whole(0, 8)}`, `${whole(20, 60)}px`, `${whole(1, 3)}rem`]) : '';
  const defaultSize = chance(0.4) ? '' : pick([`${whole(5, 60)}`, `${whole(10, 50)}%`, `${whole(80, 400)}px`]);
  return { minSize: min, maxSize: max, collapsible, collapsedSize, defaultSize };
};
const toSizes = (spec) => Object.fromEntries(Object.entries(spec).filter(([key, value]) => key === 'collapsible' || value !== '').map(([key, value]) => [key, key === 'collapsible' ? value : /^\s*-?[\d.]+\s*$/.test(value) ? Number(value) : value]));
const specsOf = (n) => {
  const collapsible = new Set();
  const count = pick([0, 0, 1, 1, 1, 2, 2]);
  while (collapsible.size < Math.min(count, n)) collapsible.add(whole(0, n - 1));
  return Array.from({ length: n }, (_, i) => specOf(collapsible.has(i)));
};
const specText = (specs) => specs.map((s) => [s.minSize, s.maxSize, s.collapsedSize, s.defaultSize, bit(s.collapsible)].join('~')).join('|');
const groupOf = (n, space, rem = 16) => { const specs = holding(n, [space]); return { specs, panels: specs.map((s) => L.constraintsOf(toSizes(s), space, rem)) }; };
const holds = (panels) => panels.reduce((t, p) => t + p.min, 0) <= 100 + 1e-9 && panels.reduce((t, p) => t + p.max, 0) >= 100 - 1e-9;
const holding = (n, spaces) => { for (;;) { const specs = specsOf(n); if (spaces.every((space) => holds(specs.map((s) => L.constraintsOf(toSizes(s), space))))) return specs; } };
const randomLayout = (n) => { const raw = Array.from({ length: n }, () => (chance(0.15) ? 0 : random() * 60)); return raw; };

const rows = [];
const seen = new Set();
const add = (kind, inputs, answer) => { const row = [kind, ...inputs.map(String), answer]; const key = JSON.stringify(row.slice(0, -1)); if (seen.has(key)) return false; seen.add(key); rows.push(row); return true; };

for (const [size, space, rem] of [[30, 0, 16], ['30%', 0, 16], ['200px', 800, 16], ['10rem', 800, 20], ['200px', 0, 16]]) add('percent', [String(size), space, rem], (() => { const v = L.toPercent(size, space, rem); return v === undefined ? '-' : num(v); })());
for (let k = 0; k < 160; k += 1) {
  const size = chance(0.1) ? pick(['', ' 30 px', '12 %', ' 7rem ', '.5', '-10', '1e1px', '0px', '0']) : sizeText(pick(['', '%', 'px', 'rem']));
  const space = pick([0, 400, 798, 1200, 333.5, 50]);
  const rem = pick([16, 20, 13.5]);
  const v = L.toPercent(/^\s*-?[\d.]+\s*$/.test(size) && size.trim() !== '' && !/e/.test(size) ? Number(size) : size, space, rem);
  add('percent', [size, space, rem], v === undefined ? '-' : num(v));
}
add('bounds', ['30', '20', '40', '', '0', 1000, 16], boundsText([L.constraintsOf({ minSize: 30, maxSize: 20, collapsedSize: 40 }, 1000)]));
add('bounds', ['200px', '', '', '', '0', 0, 16], boundsText([L.constraintsOf({ minSize: '200px' }, 0)]));
for (let k = 0; k < 200; k += 1) {
  const spec = specOf(chance(0.5));
  if (chance(0.3)) { spec.minSize = anySize(); spec.maxSize = anySize(); spec.collapsedSize = anySize(); spec.defaultSize = anySize(); }
  const space = pick([0, 400, 798, 1200, 333.5]);
  const rem = pick([16, 20]);
  add('bounds', [spec.minSize, spec.maxSize, spec.collapsedSize, spec.defaultSize, bit(spec.collapsible), space, rem], boundsText([L.constraintsOf(toSizes(spec), space, rem)]));
}
const panel = (over = {}) => ({ min: 0, max: 100, collapsible: false, collapsed: 0, initial: undefined, ...over });
const examples = [
  [[panel({ min: 20 }), panel({ min: 20 })], [50, 50]],
  [[panel({ min: 10, collapsible: true }), panel({ min: 10 })], [30, 70]],
  [[panel({ min: 15, max: 40, collapsible: true }), panel({ min: 30 }), panel({ min: 15 })], [25, 50, 25]],
  [[panel({ min: 10 }), panel({ min: 10 }), panel({ min: 10 })], [40, 30, 30]],
];
for (const [panels, layout] of examples) {
  add('fit', [boundsText(panels), list(layout.map((v) => v * 2))], list(L.fitLayout(layout.map((v) => v * 2), panels)));
  add('initial', [boundsText(panels)], list(L.initialLayout(panels)));
  for (const handle of [0, 1]) for (const delta of [-30, -12, -5, 5, 12, 30]) for (const t of [0.5, 1]) if (handle < layout.length - 1) add('move', [boundsText(panels), list(layout), handle, delta, t, ''], list(L.resizeAt(layout, panels, handle, delta, t, [])));
}
for (let k = 0; k < 220; k += 1) {
  const n = whole(1, 6);
  const { panels } = groupOf(n, pick([300, 798, 1200]), pick([16, 20]));
  const raw = randomLayout(n);
  add('fit', [boundsText(panels), list(raw)], list(L.fitLayout(raw, panels)));
  add('initial', [boundsText(panels)], list(L.initialLayout(panels)));
}
for (let k = 0; k < 80; k += 1) {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  const was = ids.filter(() => chance(0.6));
  const next = ids.filter(() => chance(0.6));
  if (!next.length) continue;
  const { panels } = groupOf(next.length, 798);
  const before = L.fitLayout(randomLayout(was.length), was.map(() => panel()));
  add('carry', [was.join(','), list(before), next.join(','), boundsText(panels)], list(L.carryLayout({ ids: was, layout: before }, next, panels)));
}
for (let k = 0; k < 900; k += 1) {
  const n = whole(2, 6);
  const { panels } = groupOf(n, pick([300, 798, 1200]));
  const layout = L.fitLayout(randomLayout(n), panels);
  const locked = Array.from({ length: n - 1 }, () => chance(0.15));
  const handle = chance(0.05) ? pick([-1, n - 1]) : whole(0, n - 2);
  const delta = pick([whole(-100, 100), Math.round((random() * 2 - 1) * 4000) / 100, pick([0.0000005, -0.0000005, 1, -1, 0])]);
  const t = pick([0.5, 1]);
  add('move', [boundsText(panels), list(layout), handle, delta, t, locked.map(bit).join(',')], list(L.resizeAt(layout, panels, handle, delta, t, locked)));
  if (handle >= 0 && handle < n - 1) {
    const b = L.handleBounds(layout, panels, handle, locked);
    add('handle', [boundsText(panels), list(layout), handle, locked.map(bit).join(',')], `${b.min}/${b.max}`);
    add('toggle', [boundsText(panels), handle], String(L.toggleTarget(panels, handle) ?? -1));
  }
  const index = whole(0, n - 1);
  const target = pick([0, whole(0, 100), panels[index].min, panels[index].collapsed, Math.round(random() * 1000) / 10]);
  add('toward', [boundsText(panels), list(layout), index, target, t, locked.map(bit).join(',')], list(L.resizePanel(layout, panels, index, target, t, locked)));
}
for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'Enter', 'a']) for (const vertical of [false, true]) for (const rtl of [false, true]) for (const shift of [false, true]) {
  const step = pick([1, 5, 0.5]);
  const largeStep = pick([10, 12, 25]);
  const d = L.keyDelta(key, { vertical, rtl, step, largeStep, shiftKey: shift });
  add('key', [key, bit(vertical), bit(rtl), step, largeStep, bit(shift)], d === null ? '-' : num(d));
}

const element = { ownerDocument: {}, closest: () => null };
const keyEvent = (key, shiftKey) => ({ key, shiftKey, altKey: false, ctrlKey: false, metaKey: false, preventDefault() {} });
const flipRandom = generator(7);
const shutAt = (p, v) => p.collapsible && v <= p.collapsed + 1e-6 && p.collapsed < p.min;
const astra = [panel(), panel({ min: 15, collapsible: true }), panel({ min: 15, collapsible: true }), panel()];
for (const delta of [38, 30, 45, 60, -38]) for (const handle of [0, 2]) add('move', [boundsText(astra), list([25, 25, 25, 25]), handle, delta, 0.5, ''], list(L.resizeAt([25, 25, 25, 25], astra, handle, delta, 0.5, [])));
let cascades = 0;
for (let k = 0; k < 200000 && cascades < 400; k += 1) {
  const n = 3 + Math.floor(flipRandom() * 5);
  const collapsible = new Set();
  const count = Math.floor(flipRandom() * 4);
  while (collapsible.size < count) collapsible.add(Math.floor(flipRandom() * n));
  const panels = Array.from({ length: n }, (_, i) => ({ min: Math.floor(flipRandom() * 20), max: flipRandom() < 0.8 ? 100 : 40 + Math.floor(flipRandom() * 60), collapsible: collapsible.has(i), collapsed: flipRandom() < 0.7 ? 0 : 2 }));
  if (!holds(panels)) continue;
  const layout = L.fitLayout(Array.from({ length: n }, () => flipRandom() * 40), panels);
  const handle = Math.floor(flipRandom() * (n - 1));
  const delta = Math.round((flipRandom() * 2 - 1) * 9000) / 100;
  const t = flipRandom() < 0.5 ? 0.5 : 1;
  const out = L.resizeAt(layout, panels, handle, delta, t, []);
  if (out.filter((v, i) => Math.abs(v - layout[i]) > 1e-9).length < 3) continue;
  if (add('move', [boundsText(panels), list(layout), handle, delta, t, ''], list(out))) cascades += 1;
}
let threeFlips = 0;
for (let k = 0; k < 400000 && threeFlips < 100; k += 1) {
  const n = 4 + Math.floor(flipRandom() * 4);
  const panels = Array.from({ length: n }, () => ({ min: 4 + Math.floor(flipRandom() * 12), max: 100, collapsible: flipRandom() < 0.6, collapsed: flipRandom() < 0.7 ? 0 : 2 }));
  if (panels.filter((p) => p.collapsible).length > 3 || !holds(panels)) continue;
  const layout = L.fitLayout(Array.from({ length: n }, () => flipRandom() * 40), panels);
  const handle = Math.floor(flipRandom() * (n - 1));
  const delta = Math.round((flipRandom() * 2 - 1) * 9000) / 100;
  const t = flipRandom() < 0.5 ? 0.5 : 1;
  const out = L.resizeAt(layout, panels, handle, delta, t, []);
  if (panels.filter((p, i) => shutAt(p, layout[i]) !== shutAt(p, out[i])).length < 3) continue;
  if (add('move', [boundsText(panels), list(layout), handle, delta, t, ''], list(out))) threeFlips += 1;
}
let twoFlips = 0;
for (let k = 0; k < 200000 && twoFlips < 300; k += 1) {
  const n = 3 + Math.floor(flipRandom() * 4);
  const panels = Array.from({ length: n }, () => ({ min: 5 + Math.floor(flipRandom() * 15), max: 100, collapsible: flipRandom() < 0.6, collapsed: flipRandom() < 0.7 ? 0 : 2 }));
  if (panels.reduce((t, p) => t + p.min, 0) > 100) continue;
  const layout = L.fitLayout(Array.from({ length: n }, () => flipRandom() * 40), panels);
  const handle = Math.floor(flipRandom() * (n - 1));
  const delta = Math.round((flipRandom() * 2 - 1) * 9000) / 100;
  const t = flipRandom() < 0.5 ? 0.5 : 1;
  const out = L.resizeAt(layout, panels, handle, delta, t, []);
  if (panels.filter((p) => p.collapsible).length > 2 || panels.filter((p, i) => shutAt(p, layout[i]) !== shutAt(p, out[i])).length !== 2) continue;
  if (add('move', [boundsText(panels), list(layout), handle, delta, t, ''], list(out))) twoFlips += 1;
}
const fmt = (log) => log.map(([kind, layout, reason]) => `${kind}:${list(layout)}:${reason}`).join(' ');
for (let k = 0; k < 320; k += 1) {
  const n = whole(2, 5);
  const space = pick([300, 798, 1200, 640]);
  const spaces = [300, 500, 798, 1000, 1400].filter(() => chance(0.6));
  const specs = holding(n, [space, ...spaces]);
  const vertical = chance(0.3);
  const rtl = !vertical && chance(0.3);
  const step = pick([1, 1, 5, 2.5]);
  const largeStep = pick([10, 10, 12, 25]);
  const log = [];
  const g = resizable({ id: 'g', orientation: vertical ? 'vertical' : 'horizontal', step, largeStep, onLayoutChange: (l, d) => log.push(['c', l.slice(), d.reason]), onLayoutCommit: (l, d) => log.push(['k', l.slice(), d.reason]) });
  const ids = specs.map((_, i) => `p${i}`);
  g.api.internal.setPanels(ids, specs.map(toSizes), space);
  g.api.internal.setHandles(Object.fromEntries(ids.slice(1).map((_, i) => [`h${i}`, i])));
  const start = g.api.getLayout();
  const events = [];
  const answers = [];
  const steps = whole(3, 8);
  let dragging = null;
  let measured = space;
  for (let e = 0; e < steps; e += 1) {
    log.length = 0;
    let text;
    const h = whole(0, n - 2);
    const r = random();
    if (dragging !== null) {
      if (chance(0.7)) {
        const moved = pick([whole(-250, 250), Math.round((random() * 2 - 1) * 3000) / 10]);
        text = `move:${moved}`;
        g.api.internal.dragBy((((rtl && !vertical) ? -moved : moved) / measured) * 100);
      } else if (chance(0.25)) {
        text = 'escape';
        g.api.internal.endDrag(undefined, true);
        dragging = null;
      } else {
        text = 'up';
        g.api.internal.endDrag();
        dragging = null;
      }
    } else if (r < 0.4) {
      const key = pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter', 'Enter']);
      const shift = chance(0.3);
      text = `key:${h}:${key}:${bit(shift)}`;
      g.api.internal.keydown(keyEvent(rtl ? { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' }[key] ?? key : key, shift), `h${h}`, element);
      g.api.internal.commitKeys();
    } else if (r < 0.5) {
      text = `dbl:${h}`;
      g.api.internal.toggle(`h${h}`);
    } else if (r < 0.75) {
      text = `down:${h}`;
      g.api.internal.startDrag(h, `h${h}`);
      dragging = h;
    } else if (r < 0.82) {
      const space2 = spaces.length ? pick(spaces) : space;
      text = `measure:${space2}`;
      g.api.internal.setSpace(space2);
      measured = space2;
    } else if (r < 0.88) {
      const i = whole(0, n - 1);
      text = `collapse:${i}`;
      g.api.collapse(i);
    } else if (r < 0.93) {
      const i = whole(0, n - 1);
      text = `expand:${i}`;
      g.api.expand(i);
    } else if (r < 0.97) {
      const i = whole(0, n - 1);
      const size = pick([`${whole(0, 80)}`, `${whole(50, 400)}px`, `${whole(5, 60)}%`]);
      text = `resize:${i}:${size}`;
      g.api.resize(i, /^\d+$/.test(size) ? Number(size) : size);
    } else {
      const layout = randomLayout(n);
      text = `set:${list(layout)}`;
      g.api.setLayout(layout);
    }
    events.push(text);
    answers.push(fmt(log));
  }
  rows.push(['seq', specText(specs), String(space), vertical ? 'vertical' : 'horizontal', rtl ? 'rtl' : 'ltr', String(step), String(largeStep), events.join('/'), `${list(start)}#${answers.map((a) => `/${a}`).join('')}`]);
}
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({ upstream: pins.upstream, cases: rows }) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run resizable:update with the checkout to regenerate it.`);
const counts = {};
for (const [kind] of rows) counts[kind] = (counts[kind] ?? 0) + 1;
if (new Set(rows.map((row) => JSON.stringify(row))).size !== rows.length) throw new Error('the corpus repeats a case');
console.log(`${rows.length} distinct cases answered by upstream's resizable layout functions and primitive: ${Object.entries(counts).map(([kind, count]) => `${count} ${kind}`).join(', ')}`);
