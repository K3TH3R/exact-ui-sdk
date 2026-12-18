import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node toggle-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/toggle/toggle-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'toggle-corpus-'));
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
const { toggle, toggleGroup } = await import(pathToFileURL(join(tree, 'packages/core/src/components/toggle/toggle.ts')).href);
const { attrs, bind, press } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/kernel/part.ts')).href);

const LABELS = ['Bold', 'Italic', 'Underline', 'Strike', 'Code', 'Quote', 'Link'];
let seed = 20261123;
const random = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (items) => items[Math.floor(random() * items.length)];
const chance = (p) => random() < p;
const flag = (value) => (value ? '1' : '0');
const KEYS = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'];

function generate() {
  const count = 2 + Math.floor(random() * 5);
  const items = LABELS.slice(0, count).map((label) => ({ value: label.toLowerCase(), label, disabled: chance(0.2) }));
  if (chance(0.04)) for (const item of items) item.disabled = true;
  const config = { multiple: chance(0.5), deselectable: chance(0.7), disabled: chance(0.06), vertical: chance(0.3), rtl: false, loop: chance(0.75), refuse: chance(0.15) };
  config.rtl = !config.vertical && chance(0.35);
  const start = config.multiple ? items.filter(() => chance(0.3)).map((item) => item.value) : chance(0.6) ? [pick(items).value] : [];
  const events = [];
  let inside = false;
  const length = 2 + Math.floor(random() * 7);
  while (events.length < length) {
    const roll = random();
    if ((!inside && roll < 0.55) || (inside && roll < 0.08)) {
      events.push('tab');
      inside = true;
    } else if (roll < 0.75 && inside) {
      const key = chance(0.22) ? pick([' ', 'Enter']) : pick(KEYS);
      const mods = key === ' ' || key === 'Enter' ? '' : chance(0.12) ? pick(['S', 'A', 'C', 'M']) : '';
      events.push(`k/${key === ' ' ? 'Space' : key}/${mods}`);
    } else if (roll < 0.84) {
      events.push(`p/${pick(items).value}`);
      inside = true;
    } else if (roll < 0.92) {
      events.push('set');
    } else {
      events.push('leave');
      inside = false;
    }
  }
  return { items, config, start, events };
}

async function run({ items, config, start, events }) {
  const stand = new Stand(config.rtl);
  let value = config.multiple ? [...start] : start.slice(0, 1);
  let asked;
  const options = () => ({ id: 'g', value, multiple: config.multiple, deselectable: config.deselectable, disabled: config.disabled, orientation: config.vertical ? 'vertical' : 'horizontal', loop: config.loop, onValueChange: (next) => { asked = next; } });
  const group = toggleGroup(options());
  const toggles = items.map((item) => {
    const instance = toggle({ id: `t-${item.value}`, value: item.value, disabled: item.disabled, group: () => group.api });
    const el = stand.element('BUTTON');
    const unbind = bind(instance.part('root'), el);
    return { item, instance, el, unbind };
  });
  await page.flush();
  const steps = [];
  for (const event of events) {
    const [kind, name, mods = ''] = event.split('/');
    asked = undefined;
    let prevented = false;
    if (kind === 'tab') {
      toggles.find(({ instance }) => attrs(instance.part('root')).tabindex === '0')?.el.focus();
    } else if (kind === 'leave') {
      stand.outside.focus();
    } else if (kind === 'set') {
      group.api.setValue([items.at(-1).value, 'gone', items[0].value]);
    } else if (kind === 'p') {
      const pressed = toggles.find(({ item }) => item.value === name);
      pressed.el.focus();
      press(pressed.instance.part('root'))();
    } else {
      const focused = toggles.find(({ el }) => el === stand.doc.activeElement);
      const key = name === 'Space' ? ' ' : name;
      if (focused) {
        const keyboard = stand.key(key, mods);
        focused.instance.api.internal.keydown(keyboard, focused.el);
        prevented = keyboard.defaultPrevented;
        if (!prevented && (key === ' ' || key === 'Enter')) press(focused.instance.part('root'))();
      }
    }
    await page.flush();
    const reported = asked === undefined ? '-' : asked.join('+');
    if (asked !== undefined && !config.refuse) {
      value = asked;
      group.setOptions(options());
      for (const { instance, item } of toggles) instance.setOptions({ id: `t-${item.value}`, value: item.value, disabled: item.disabled, group: () => group.api });
      await page.flush();
    }
    const focused = toggles.find(({ el }) => el === stand.doc.activeElement)?.item.value ?? '';
    const stop = toggles.filter(({ instance }) => attrs(instance.part('root')).tabindex === '0').map(({ item }) => item.value).join('+');
    const pressedNow = toggles.filter(({ instance }) => attrs(instance.part('root'))['aria-pressed'] === 'true').map(({ item }) => item.value).join('+');
    steps.push([reported, focused, stop, pressedNow, flag(prevented)].join('/'));
  }
  for (const { unbind } of toggles) unbind?.();
  return steps.join(',');
}

const cases = [];
const seen = new Set();
while (cases.length < 300) {
  const generated = generate();
  const row = [
    generated.items.map((item) => `${item.value}:${item.label}:${flag(item.disabled)}`).join('|'),
    ['multiple', 'deselectable', 'disabled', 'vertical', 'rtl', 'loop', 'refuse'].map((name) => flag(generated.config[name])).join(''),
    generated.start.join('+'),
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
  columns: ['toggles', 'config', 'value', 'events', 'steps'],
  config: ['multiple', 'deselectable', 'disabled', 'vertical', 'rtl', 'loop', 'refuse'],
  step: ['reported', 'focused', 'stop', 'pressed', 'prevented'],
  cases,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run toggle:update with the checkout to regenerate it.`);
console.log(`${cases.length} event sequences on generated toggle groups, answered by upstream's toggle group`);
