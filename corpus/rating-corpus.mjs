import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node rating-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/rating/rating-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'rating-corpus-'));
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
const { rating, ratingItemValues } = await import(pathToFileURL(join(tree, 'packages/core/src/components/rating/rating.ts')).href);
const { attrs, bind, press, partState } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/kernel/part.ts')).href);

let seed = 20261125;
const random = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (items) => items[Math.floor(random() * items.length)];
const chance = (p) => random() < p;
const flag = (value) => (value ? '1' : '0');
const KEYS = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'];

function generate() {
  const max = pick([1, 3, 5, 5, 5, 7]);
  const step = pick([1, 1, 0.5, 0.5, 0.25]);
  const scores = Array.from({ length: max }, (_, i) => ratingItemValues(i + 1, step)).flat();
  const config = { deselectable: chance(0.5), disabled: chance(0.06), rtl: chance(0.3), loop: chance(0.3), refuse: chance(0.15) };
  const start = chance(0.3) ? '' : chance(0.8) ? String(pick(scores)) : String(Math.round(random() * max * 10) / 10);
  const events = [];
  let inside = false;
  const length = 2 + Math.floor(random() * 7);
  while (events.length < length) {
    const roll = random();
    if ((!inside && roll < 0.35) || (inside && roll < 0.06)) {
      events.push('tab');
      inside = true;
    } else if (roll < 0.6 && inside) {
      const key = chance(0.2) ? pick([' ', 'Enter']) : pick(KEYS);
      const mods = key === ' ' || key === 'Enter' ? '' : chance(0.12) ? pick(['S', 'A', 'C', 'M']) : '';
      events.push(`k/${key === ' ' ? 'Space' : key}/${mods}`);
    } else if (roll < 0.78) {
      events.push(`p/${pick(scores)}`);
      inside = !config.disabled;
    } else if (roll < 0.9) {
      events.push(`h/${pick(scores)}`);
    } else if (roll < 0.95) {
      events.push('out');
    } else {
      events.push('leave');
      inside = false;
    }
  }
  return { max, step, scores, config, start, events };
}

async function run({ max, step, scores, config, start, events }) {
  const stand = new Stand(config.rtl);
  let value = start === '' ? null : Number(start);
  let asked;
  const options = () => ({ id: 'r', value, max, step, deselectable: config.deselectable, disabled: config.disabled, loop: config.loop, onValueChange: (next) => { asked = next; } });
  const control = rating(options());
  const radios = scores.map((score) => {
    const el = stand.element('BUTTON');
    const part = () => control.part('radio', { value: String(score) });
    const unbind = bind(part(), el);
    return { key: String(score), el, unbind, part };
  });
  await page.flush();
  const hover = (key) => { if (!config.disabled) control.api.internal.highlight(key); };
  const steps = [];
  for (const event of events) {
    const [kind, name, mods = ''] = event.split('/');
    asked = undefined;
    let prevented = false;
    if (kind === 'tab') {
      radios.find(({ part }) => attrs(part()).tabindex === '0')?.el.focus();
    } else if (kind === 'leave') {
      stand.outside.focus();
    } else if (kind === 'h') {
      hover(name);
    } else if (kind === 'out') {
      control.api.internal.highlight(null);
    } else if (kind === 'p') {
      const pressed = radios.find(({ key }) => key === name);
      hover(name);
      if (!config.disabled) pressed.el.focus();
      press(pressed.part())();
    } else {
      const focused = radios.find(({ el }) => el === stand.doc.activeElement);
      const key = name === 'Space' ? ' ' : name;
      if (focused) {
        const keyboard = stand.key(key, mods);
        control.api.internal.onKeyDown(keyboard, focused.el);
        prevented = keyboard.defaultPrevented;
        if (!prevented && !mods && (key === ' ' || key === 'Enter')) press(focused.part())();
      }
    }
    await page.flush();
    const reported = asked === undefined ? '-' : asked === null ? 'none' : String(asked);
    if (asked !== undefined && !config.refuse) {
      value = asked;
      control.setOptions(options());
      await page.flush();
    }
    const focused = radios.find(({ el }) => el === stand.doc.activeElement)?.key ?? '';
    const stop = radios.filter(({ part }) => attrs(part()).tabindex === '0').map(({ key }) => key).join('+');
    const checked = radios.filter(({ part }) => attrs(part())['aria-checked'] === 'true').map(({ key }) => key).join('+');
    const fills = Array.from({ length: max }, (_, i) => partState(control.part('item', { index: i + 1 })).fill).join('+');
    steps.push([reported, focused, stop, checked, fills, flag(prevented)].join('/'));
  }
  for (const { unbind } of radios) unbind?.();
  return steps.join(',');
}

const cases = [];
const seen = new Set();
while (cases.length < 300) {
  const generated = generate();
  const row = [
    `${generated.max}:${generated.step}`,
    ['deselectable', 'disabled', 'rtl', 'loop', 'refuse'].map((name) => flag(generated.config[name])).join(''),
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
  columns: ['stars', 'config', 'value', 'events', 'steps'],
  config: ['deselectable', 'disabled', 'rtl', 'loop', 'refuse'],
  step: ['reported', 'focused', 'stop', 'checked', 'fills', 'prevented'],
  cases,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run rating:update with the checkout to regenerate it.`);
console.log(`${cases.length} event sequences on generated ratings, answered by upstream's rating`);
