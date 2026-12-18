import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node segmented-control-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/segmented-control/segmented-control-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'segmented-control-corpus-'));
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

const { page, Stand } = await import(pathToFileURL(join(import.meta.dirname, 'corpus-stand.mjs')).href);
globalThis.HTMLButtonElement = class { static [Symbol.hasInstance](el) { return el?.tagName === 'BUTTON'; } };
const { segmentedControl } = await import(pathToFileURL(join(tree, 'packages/core/src/components/segmented-control/segmented-control.ts')).href);
const { attrs, bind, press } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/kernel/part.ts')).href);

const LABELS = ['List', 'Grid', 'Board', 'Calendar', 'Timeline', 'Map'];
let seed = 20261125;
const random = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (items) => items[Math.floor(random() * items.length)];
const chance = (p) => random() < p;
const flag = (value) => (value ? '1' : '0');
const KEYS = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'];

function generate() {
  const count = 2 + Math.floor(random() * 5);
  const items = LABELS.slice(0, count).map((label) => ({ value: label.toLowerCase(), label, disabled: chance(0.2) }));
  const config = { disabled: chance(0.06), readOnly: chance(0.12), vertical: chance(0.3), rtl: chance(0.3), loop: chance(0.75), refuse: chance(0.15) };
  const start = chance(0.75) ? pick(items).value : '';
  const events = [];
  let inside = false;
  const length = 2 + Math.floor(random() * 7);
  while (events.length < length) {
    const roll = random();
    const enabled = items.filter((item) => !item.disabled);
    if ((!inside && roll < 0.5) || (inside && roll < 0.08)) {
      events.push('tab');
      inside = true;
    } else if (roll < 0.75 && inside) {
      const key = chance(0.2) ? pick([' ', 'Enter']) : pick(KEYS);
      const mods = key === ' ' || key === 'Enter' ? '' : chance(0.15) ? pick(['S', 'A', 'C', 'M']) : '';
      events.push(`k/${key === ' ' ? 'Space' : key}/${mods}`);
    } else if (roll < 0.9 && enabled.length) {
      events.push(`p/${pick(enabled).value}`);
      inside = !config.disabled;
    } else {
      events.push('leave');
      inside = false;
    }
  }
  return { items, config, start, events };
}

async function run({ items, config, start, events }) {
  const stand = new Stand(config.rtl);
  let value = start || null;
  let asked;
  const options = () => ({ id: 'g', value, disabled: config.disabled, readOnly: config.readOnly, orientation: config.vertical ? 'vertical' : 'horizontal', loop: config.loop, onValueChange: (next) => { asked = next; } });
  const control = segmentedControl(options());
  const parts = items.map((item) => {
    const el = stand.element('BUTTON');
    const unbind = bind(control.part('item', { value: item.value, disabled: item.disabled }), el);
    return { item, el, unbind, part: () => control.part('item', { value: item.value, disabled: item.disabled }) };
  });
  await page.flush();
  const steps = [];
  for (const event of events) {
    const [kind, name, mods = ''] = event.split('/');
    asked = undefined;
    let prevented = false;
    if (kind === 'tab') {
      parts.find(({ part }) => attrs(part()).tabindex === '0')?.el.focus();
    } else if (kind === 'leave') {
      stand.outside.focus();
    } else if (kind === 'p') {
      const pressed = parts.find(({ item }) => item.value === name);
      if (!config.disabled) pressed.el.focus();
      press(pressed.part())();
    } else {
      const focused = parts.find(({ el }) => el === stand.doc.activeElement);
      const key = name === 'Space' ? ' ' : name;
      if (focused) {
        const keyboard = stand.key(key, mods);
        control.api.internal.onKeyDown(keyboard, focused.el);
        prevented = keyboard.defaultPrevented;
        if (!prevented && !mods && (key === ' ' || key === 'Enter')) press(focused.part())();
      }
    }
    await page.flush();
    const reported = asked === undefined ? '-' : asked ?? 'none';
    if (asked !== undefined && !config.refuse) {
      value = asked;
      control.setOptions(options());
      await page.flush();
    }
    const focused = parts.find(({ el }) => el === stand.doc.activeElement)?.item.value ?? '';
    const stop = parts.filter(({ part }) => attrs(part()).tabindex === '0').map(({ item }) => item.value).join('+');
    const checked = parts.filter(({ part }) => attrs(part())['aria-checked'] === 'true').map(({ item }) => item.value).join('+');
    steps.push([reported, focused, stop, checked, flag(prevented)].join('/'));
  }
  for (const { unbind } of parts) unbind?.();
  return steps.join(',');
}

const cases = [];
const seen = new Set();
while (cases.length < 300) {
  const generated = generate();
  const row = [
    generated.items.map((item) => `${item.value}:${item.label}:${flag(item.disabled)}`).join('|'),
    ['disabled', 'readOnly', 'vertical', 'rtl', 'loop', 'refuse'].map((name) => flag(generated.config[name])).join(''),
    generated.start,
    generated.events.join(','),
  ];
  const key = row.join(';');
  if (seen.has(key)) continue;
  seen.add(key);
  row.push(await run(generated));
  cases.push(row);
}
page.restore();
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({
  upstream: pins.upstream,
  columns: ['items', 'config', 'value', 'events', 'steps'],
  config: ['disabled', 'readOnly', 'vertical', 'rtl', 'loop', 'refuse'],
  step: ['reported', 'focused', 'stop', 'checked', 'prevented'],
  cases,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run segmented-control:update with the checkout to regenerate it.`);
console.log(`${cases.length} event sequences on generated segmented controls, answered by upstream's segmented control`);
