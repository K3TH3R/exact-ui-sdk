import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node accordion-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/accordion/accordion-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'accordion-corpus-'));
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

const { accordion } = await import(pathToFileURL(join(tree, 'packages/core/src/components/accordion/accordion.ts')).href);
const { attrs, liveAttrs, present, press } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/kernel/part.ts')).href);
const flush = async () => { for (let k = 0; k < 6; k += 1) await new Promise((resolve) => queueMicrotask(resolve)); };

const NAMES = ['shipping', 'returns', 'warranty', 'support', 'billing', 'privacy'];
let seed = 20261124;
const random = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (items) => items[Math.floor(random() * items.length)];
const chance = (p) => random() < p;
const flag = (value) => (value ? '1' : '0');

function generate() {
  const count = 2 + Math.floor(random() * 5);
  const items = NAMES.slice(0, count).map((value) => ({ value, disabled: chance(0.18) }));
  const config = { multiple: chance(0.45), collapsible: chance(0.7), disabled: chance(0.06), keepMounted: chance(0.3), refuse: chance(0.15) };
  const start = config.multiple ? items.filter(() => chance(0.3)).map((item) => item.value) : chance(0.6) ? [pick(items).value] : [];
  const events = [];
  const length = 1 + Math.floor(random() * 6);
  while (events.length < length) {
    const roll = random();
    if (roll < 0.08) events.push('all');
    else if (roll < 0.16) events.push('none');
    else if (roll < 0.22) events.push('set');
    else events.push(`${chance(0.8) ? 'p' : 'c'}/${pick(items).value}`);
  }
  return { items, config, start, events };
}

async function run({ items, config, start, events }) {
  let value = config.multiple ? [...start] : start.slice(0, 1);
  let asked;
  const options = () => ({ id: 'a', value, multiple: config.multiple, collapsible: config.collapsible, disabled: config.disabled, keepMounted: config.keepMounted, onValueChange: (next) => { asked = next; } });
  const instance = accordion(options());
  const render = () => { for (const item of items) attrs(instance.part('item', { value: item.value, disabled: item.disabled })); };
  render();
  for (const item of items) instance.api.internal.registerItem(item.value, {});
  const panels = new Map();
  const mount = () => {
    for (const item of items) {
      if (instance.get().exiting.includes(item.value)) instance.api.internal.finishExit(item.value);
      const inPage = present(instance.part('panel', { value: item.value }));
      if (inPage && !panels.has(item.value)) panels.set(item.value, instance.api.internal.registerPanel(item.value));
      if (!inPage && panels.has(item.value)) { panels.get(item.value)(); panels.delete(item.value); }
    }
  };
  mount();
  await flush();
  const steps = [];
  for (const event of events) {
    const [kind, key] = event.split('/');
    asked = undefined;
    if (kind === 'all') instance.api.openAll();
    else if (kind === 'none') instance.api.closeAll();
    else if (kind === 'set') instance.api.setValue([items.at(-1).value, items[0].value]);
    else if (kind === 'p') press(instance.part('trigger', { value: key }))();
    else if (present(instance.part('panel', { value: key })) && attrs(instance.part('panel', { value: key })).hidden === undefined) instance.api.close(key);
    await flush();
    const reported = asked === undefined ? '-' : asked.join('+');
    if (asked !== undefined && !config.refuse) {
      value = asked;
      instance.setOptions(options());
      render();
    }
    mount();
    await flush();
    const state = items.map((item) => {
      const trigger = attrs(instance.part('trigger', { value: item.value }));
      const part = instance.part('panel', { value: item.value });
      const inPage = present(part);
      return [trigger['aria-expanded'] === 'true' ? 'e' : '', trigger['aria-disabled'] === 'true' ? 'd' : '', liveAttrs(instance.part('trigger', { value: item.value }))['aria-controls'] === `a-panel-${item.value}` ? 'c' : '', inPage ? 'p' : '', inPage && attrs(part).hidden === undefined ? 's' : ''].join('');
    });
    steps.push([reported, ...state].join('/'));
  }
  for (const unregister of panels.values()) unregister();
  return steps.join(',');
}

const cases = [];
const seen = new Set();
while (cases.length < 300) {
  const generated = generate();
  const row = [
    generated.items.map((item) => `${item.value}:${flag(item.disabled)}`).join('|'),
    ['multiple', 'collapsible', 'disabled', 'keepMounted', 'refuse'].map((name) => flag(generated.config[name])).join(''),
    generated.start.join('+'),
    generated.events.join(','),
  ];
  const key = row.join(';');
  if (seen.has(key)) continue;
  seen.add(key);
  row.push(await run(generated));
  cases.push(row);
}
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({
  upstream: pins.upstream,
  columns: ['items', 'config', 'value', 'events', 'steps'],
  config: ['multiple', 'collapsible', 'disabled', 'keepMounted', 'refuse'],
  step: ['reported', 'each item: e expanded, d aria-disabled, c aria-controls names the panel, p panel in the page, s panel shown'],
  cases,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run accordion:update with the checkout to regenerate it.`);
console.log(`${cases.length} event sequences on generated accordions, answered by upstream's accordion`);
