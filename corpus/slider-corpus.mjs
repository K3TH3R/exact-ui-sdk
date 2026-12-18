import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node slider-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/slider/slider-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'slider-corpus-'));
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

const values = await import(pathToFileURL(join(tree, 'packages/core/src/components/slider/slider-values.ts')).href);
const { slider } = await import(pathToFileURL(join(tree, 'packages/core/src/components/slider/slider.ts')).href);
const { settings, rangeOf } = await import(pathToFileURL(join(tree, 'packages/core/src/components/slider/slider-api.ts')).href);
const { attrs } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/kernel/part.ts')).href);

let seed = 20261125;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (items) => items[Math.floor(random() * items.length)];
const whole = (n) => Math.floor(random() * n);
const list = (items) => items.join(',');
const bit = (flag) => (flag ? '1' : '0');

const shapes = [
  { min: 0, max: 100, step: 1 }, { min: 0, max: 100, step: 1 }, { min: 0, max: 100, step: 5 }, { min: 0, max: 100, step: 3 },
  { min: -50, max: 50, step: 1 }, { min: 0, max: 1, step: 0.01 }, { min: 0, max: 1, step: 0.1 }, { min: 10, max: 20, step: 0.5 },
  { min: 0, max: 1000, step: 10 }, { min: 0.5, max: 7, step: 0.25 }, { min: 0, max: 100, step: 0 }, { min: 0, max: 5, step: 0.5 },
  { min: 0, max: 1, step: 0.00001 }, { min: 0, max: 0.001, step: 0.0000001 }, { min: 0, max: 0.0001, step: 0.0000000001 }, { min: 0.123456, max: 0.9, step: 0.000003 },
  { min: -0.5, max: 0.5, step: 0.000025 }, { min: 0, max: 3, step: 0.0000007 }, { min: 1.1, max: 1.2, step: 0.00000001 }, { min: -1, max: 1, step: 0.000001 },
  { min: 1e-9, max: 2e-6, step: 1e-10 }, { min: -3e-7, max: 5e-7, step: 2e-9 }, { min: 0, max: 100, step: 0.3 }, { min: 0, max: 10, step: 0.33 },
];
const options = () => {
  const shape = pick(shapes);
  return { ...shape, largeStep: pick([undefined, undefined, undefined, 25, 0.5, 2]), minStepsBetweenThumbs: pick([0, 0, 0, 1, 2, 5, 10]) };
};
const rangeText = (o) => [o.min, o.max, o.step, o.largeStep ?? 0, o.minStepsBetweenThumbs].join(',');
const rangeFor = (o) => rangeOf(settings(o));
const onGrid = (o) => {
  const step = o.step > 0 ? o.step : 1;
  const count = Math.round((o.max - o.min) / step);
  return Number((o.min + whole(count + 1) * step).toFixed(12));
};
const someValue = (o) => (random() < 0.8 ? onGrid(o) : Number((o.min + random() * (o.max - o.min)).toFixed(3)));
const valuesFor = (o) => {
  const count = pick([1, 2, 2, 2, 3, 4]);
  const picked = Array.from({ length: count }, () => someValue(o));
  if (count > 1 && random() < 0.3) picked[1] = picked[0];
  return values.normalizeValues(picked, rangeFor(o));
};
const along = (o) => Number((o.min - (o.max - o.min) * 0.1 + random() * (o.max - o.min) * 1.2).toPrecision(12));
const keys = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Tab', 'a'];
const formats = [['decimal', undefined], ['decimal', undefined], ['percent', { style: 'percent' }], ['USD', { style: 'currency', currency: 'USD' }], ['EUR', { style: 'currency', currency: 'EUR' }], ['JPY', { style: 'currency', currency: 'JPY' }]];

const cases = [];
const add = (kind, inputs, answer) => cases.push([kind, inputs.join('|'), answer]);
for (let n = 0; n < 120; n += 1) {
  const o = options();
  const r = rangeFor(o);
  const v = valuesFor(o);
  const index = whole(v.length);
  const b = values.thumbBounds(v, index, r);
  add('bounds', [rangeText(o), list(v), index], `${b.lower},${b.upper}`);
}
for (let n = 0; n < 120; n += 1) {
  const o = options();
  const v = valuesFor(o);
  const index = whole(v.length);
  const target = along(o);
  add('move', [rangeText(o), list(v), index, target], list(values.moveThumb(v, index, target, rangeFor(o))));
}
for (let n = 0; n < 200; n += 1) {
  const o = options();
  const r = rangeFor(o);
  const v = valuesFor(o);
  const index = whole(v.length);
  const key = pick(keys);
  const shiftKey = random() < 0.3;
  const rtl = random() < 0.3;
  const orientation = random() < 0.3 ? 'vertical' : 'horizontal';
  const target = values.keyTarget(key, { shiftKey, rtl, orientation }, v[index], values.thumbBounds(v, index, r), r);
  add('key', [rangeText(o), list(v), index, key, bit(shiftKey), bit(rtl), orientation], target === null ? '-' : `${target}/${list(values.moveThumb(v, index, target, r))}`);
}
for (let n = 0; n < 160; n += 1) {
  const o = options();
  const v = valuesFor(o);
  const onThumb = random() < 0.4;
  const hit = onThumb ? whole(v.length) : -1;
  const start = onThumb ? Number((v[hit] + (random() - 0.5) * (o.max - o.min) * 0.04).toFixed(3)) : along(o);
  const moves = Array.from({ length: 1 + whole(4) }, () => (random() < 0.15 ? start : along(o)));
  const gesture = slider({ id: 's', defaultValue: v.length === 1 && random() < 0.5 ? v[0] : v, ...o });
  const steps = [];
  const read = () => `${list([gesture.get().value].flat())}@${gesture.get().active}`;
  gesture.api.internal.begin(start, onThumb ? hit : null);
  steps.push(read());
  for (const at of moves) {
    gesture.api.internal.move(at);
    steps.push(read());
  }
  gesture.api.internal.end();
  add('gesture', [rangeText(o), list(v), hit, start, list(moves)], steps.join(' '));
}
for (let n = 0; n < 100; n += 1) {
  const o = options();
  const v = someValue(o);
  const onThumb = random() < 0.4;
  const start = onThumb ? Number((v + (random() - 0.5) * (o.max - o.min) * 0.04).toPrecision(12)) : along(o);
  const moves = Array.from({ length: 1 + whole(4) }, () => (random() < 0.15 ? start : along(o)));
  const gesture = slider({ id: 's', defaultValue: v, ...o });
  const steps = [];
  gesture.api.internal.begin(start, onThumb ? 0 : null);
  steps.push(String(gesture.get().value));
  for (const at of moves) {
    gesture.api.internal.move(at);
    steps.push(String(gesture.get().value));
  }
  gesture.api.internal.end();
  add('one', [rangeText(o), v, bit(onThumb), start, list(moves)], steps.join(' '));
}
for (let n = 0; n < 80; n += 1) {
  const o = options();
  const value = along(o);
  add('percent', [rangeText(o), value], String(values.percentOf(value, rangeFor(o))));
}
for (let n = 0; n < 80; n += 1) {
  const o = options();
  const box = { left: whole(300), top: whole(300), width: pick([0, 1, 120, 200, 333.5]), height: pick([0, 4, 24, 200, 160.25]) };
  const point = { x: Number((box.left - 40 + random() * (box.width + 80)).toFixed(2)), y: Number((box.top - 40 + random() * (box.height + 80)).toFixed(2)) };
  const rtl = random() < 0.3;
  const vertical = random() < 0.3;
  const fraction = values.fractionAlong(point, box, { rtl, vertical });
  add('pointer', [rangeText(o), point.x, point.y, box.left, box.top, box.width, box.height, bit(rtl), bit(vertical)], `${fraction}/${values.valueAt(fraction, rangeFor(o))}`);
}
for (let n = 0; n < 60; n += 1) {
  const o = options();
  const picked = Array.from({ length: 1 + whole(4) }, () => along(o));
  add('normal', [rangeText(o), list(picked)], list(values.normalizeValues(picked, rangeFor(o))));
}
for (let n = 0; n < 80; n += 1) {
  const [name, format] = pick(formats);
  const step = pick([1, 0.5, 0.01, 0.001, 0.0001, 5, 0.25, 0.00001, 0.000001, 0.0000001, 0.00000001, 0.0000000001, 0.000025, 0.3, 0.07]);
  const value = Number((random() * pick([0.001, 1, 100, 5000]) * (random() < 0.2 ? -1 : 1)).toFixed(10));
  const instance = slider({ id: 's', defaultValue: value, min: -1e6, max: 1e6, step, ...(format ? { format } : {}) });
  add('text', [value, step, name], attrs(instance.part('thumb-input', { id: '0', index: 0 }))['aria-valuetext']);
}
const unit = { min: 0, max: 100, step: 1, largeStep: 10, minStepsBetweenThumbs: 0 };
const spaced = (gap) => ({ ...unit, minStepsBetweenThumbs: gap });
for (const [o, v, index] of [[spaced(5), [20, 80], 0], [spaced(5), [20, 80], 1], [spaced(1), [0, 0], 0], [spaced(1), [100, 100, 100], 2]]) {
  const b = values.thumbBounds(v, index, rangeFor(o));
  add('bounds', [rangeText(o), list(v), index], `${b.lower},${b.upper}`);
}
for (const [o, v, index, target] of [[spaced(5), [20, 80], 0, 90], [spaced(1), [0, 0], 0, 0], [spaced(1), [0, 0], 1, 0], [unit, [20, 80], 0, 20.2]]) {
  add('move', [rangeText(o), list(v), index, target], list(values.moveThumb(v, index, target, rangeFor(o))));
}
for (const [key, shiftKey, rtl, orientation, value, v] of [['ArrowRight', false, false, 'horizontal', 50, [50]], ['ArrowUp', false, false, 'horizontal', 50, [50]], ['ArrowRight', false, true, 'horizontal', 50, [50]], ['ArrowUp', false, true, 'horizontal', 50, [50]], ['ArrowRight', false, true, 'vertical', 50, [50]], ['ArrowLeft', true, false, 'horizontal', 50, [50]], ['PageUp', false, false, 'horizontal', 95, [95]], ['Home', false, false, 'horizontal', 50, [20, 50, 80]], ['Tab', false, false, 'horizontal', 50, [50]]]) {
  const r = rangeFor(unit);
  const index = v.indexOf(value);
  const target = values.keyTarget(key, { shiftKey, rtl, orientation }, value, values.thumbBounds(v, index, r), r);
  add('key', [rangeText(unit), list(v), index, key, bit(shiftKey), bit(rtl), orientation], target === null ? '-' : `${target}/${list(values.moveThumb(v, index, target, r))}`);
}
for (const [v, pressed] of [[[20, 80], 30], [[50, 50], 40], [[50, 50], 60], [[50, 50], 50]]) {
  const found = values.thumbForPress(v, pressed);
  add('press', [list(v), pressed], `${found.index ?? -1}/${list(found.stack)}`);
}
for (const [stack, direction] of [[[0, 1], -1], [[0, 1], 1]]) add('direction', [list(stack), direction], String(values.thumbForDirection(stack, direction)));
for (let n = 0; n < 40; n += 1) {
  const o = options();
  const v = valuesFor(o);
  const pressed = along(o);
  const found = values.thumbForPress(v, pressed);
  add('press', [list(v), pressed], `${found.index ?? -1}/${list(found.stack)}`);
}
for (const [value, o] of [[25, { min: 0, max: 200, step: 1, largeStep: undefined, minStepsBetweenThumbs: 0 }], [1 / 3, { min: 0, max: 1, step: 0.01, largeStep: undefined, minStepsBetweenThumbs: 0 }]]) add('percent', [rangeText(o), value], String(values.percentOf(value, rangeFor(o))));
for (const [value, step, name, format, max] of [[0.0004, 0.0001, 'decimal', undefined, 0.01], [0.005, 0.001, 'percent', { style: 'percent' }, 1]]) {
  const instance = slider({ id: 's', defaultValue: value, max, step, ...(format ? { format } : {}) });
  add('text', [value, step, name], attrs(instance.part('thumb-input', { id: '0', index: 0 }))['aria-valuetext']);
}
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({ upstream: pins.upstream, columns: ['kind', 'inputs', 'answer'], cases }, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run slider:update with the checkout to regenerate it.`);
console.log(`${cases.length} answers of upstream's slider values, gestures and value text`);
