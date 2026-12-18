import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node listbox-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/listbox/listbox-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'listbox-corpus-'));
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

let clock = 0;
let timers = [];
let timerId = 0;
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms = 0) => { timerId += 1; timers.push({ id: timerId, at: clock + Math.max(0, ms), fn }); return timerId; };
globalThis.clearTimeout = (id) => { timers = timers.filter((timer) => timer.id !== id); };
const advance = (to) => {
  for (;;) {
    const due = timers.filter((timer) => timer.at <= to).sort((a, b) => a.at - b.at || a.id - b.id)[0];
    if (!due) break;
    timers = timers.filter((timer) => timer !== due);
    clock = due.at;
    due.fn();
  }
  clock = to;
};
const noop = () => {};
globalThis.document = { addEventListener: noop, removeEventListener: noop };
globalThis.window = { addEventListener: noop, removeEventListener: noop };
globalThis.getComputedStyle = (el) => ({ direction: el.dir ?? 'ltr' });

const { listbox } = await import(pathToFileURL(join(tree, 'packages/core/src/components/listbox/listbox-root.ts')).href);
const flush = async () => { for (let k = 0; k < 6; k += 1) await new Promise((resolve) => queueMicrotask(resolve)); };

const LABELS = ['Apple', 'Apricot', 'Avocado', 'Banana', 'Blueberry', 'Cherry', 'Coconut', 'Date', 'Llama', 'Lime', 'Lemon', 'Mango', 'Melon', 'Nectarine', 'New York', 'Newport', 'Olive', 'Onion'];
let seed = 20261122;
const random = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (items) => items[Math.floor(random() * items.length)];
const chance = (p) => random() < p;
const shuffled = (items) => { const out = [...items]; for (let k = out.length - 1; k > 0; k -= 1) { const j = Math.floor(random() * (k + 1)); [out[k], out[j]] = [out[j], out[k]]; } return out; };

const ARROWS = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'];
function randomKey(items) {
  const roll = random();
  if (roll < 0.34) return pick(ARROWS);
  if (roll < 0.44) return pick(['Home', 'End']);
  if (roll < 0.5) return pick(['PageDown', 'PageUp']);
  if (roll < 0.62) return ' ';
  if (roll < 0.68) return 'Enter';
  if (roll < 0.74) return 'a';
  if (roll < 0.78) return pick(['Escape', 'Tab', 'x', '1']);
  return pick(items).label[chance(0.75) ? 0 : 1].toLowerCase();
}
function randomMods() {
  const mods = [];
  if (chance(0.22)) mods.push('S');
  if (chance(0.12)) mods.push(chance(0.5) ? 'C' : 'M');
  if (chance(0.03)) mods.push('A');
  return mods.join('');
}

function generateTyping() {
  const count = 4 + Math.floor(random() * 9);
  const labels = shuffled(LABELS).slice(0, count);
  if (chance(0.6)) labels.sort();
  const items = labels.map((label) => ({ value: label.toLowerCase(), label, disabled: chance(0.15) }));
  const multiple = chance(0.3);
  const config = { multiple, manual: chance(0.5), horizontal: false, rtl: false, loop: true, deselectable: false, disabled: false, virtual: chance(0.3), refuse: chance(0.1) };
  const start = !multiple && chance(0.4) ? [pick(items).value] : [];
  const letters = [...new Set(items.map((item) => item.label[0].toLowerCase()))];
  const events = ['0/tab'];
  let time = 0;
  const length = 3 + Math.floor(random() * 6);
  while (events.length < length) {
    time += chance(0.75) ? Math.floor(random() * 200) : 450 + Math.floor(random() * 120);
    const roll = random();
    const key = roll < 0.45 ? pick(letters) : roll < 0.65 ? (events.at(-1).split('/')[2] ?? pick(letters)) : roll < 0.78 ? 'Space' : roll < 0.9 ? pick(items).label[1].toLowerCase() : pick(['ArrowDown', 'Home', 'Enter']);
    events.push(`${time}/k/${key.length === 1 && !/[a-z]/.test(key) ? pick(letters) : key}/`);
  }
  return { items, config, start, events };
}

function generate() {
  const count = 3 + Math.floor(random() * 8);
  const labels = shuffled(LABELS).slice(0, count);
  if (chance(0.6)) labels.sort();
  const items = labels.map((label) => ({ value: label.toLowerCase(), label, disabled: chance(0.18) }));
  if (chance(0.04)) for (const item of items) item.disabled = true;
  const multiple = chance(0.5);
  const config = {
    multiple,
    manual: multiple ? !chance(0.3) : chance(0.3),
    horizontal: chance(0.3),
    rtl: false,
    loop: chance(0.8),
    deselectable: chance(0.3),
    disabled: chance(0.04),
    virtual: chance(0.25),
    refuse: chance(0.15),
  };
  config.rtl = config.horizontal && chance(0.5);
  const start = multiple ? shuffled(items).filter(() => chance(0.25)).map((item) => item.value) : chance(0.45) ? [pick(items).value] : [];
  const events = [];
  let time = 0;
  let inside = false;
  const length = 2 + Math.floor(random() * 7);
  while (events.length < length) {
    const roll = random();
    time += chance(0.5) ? Math.floor(random() * 700) : Math.floor(random() * 120);
    if ((events.length === 0 && chance(0.7)) || (roll >= 0.84 && roll < 0.9)) {
      events.push(`${time}/tab`);
      inside = true;
    } else if (roll < 0.58) {
      if (!inside) {
        events.push(`${time}/tab`);
        inside = true;
        time += Math.floor(random() * 120);
      }
      const key = randomKey(items);
      events.push(`${time}/k/${key === ' ' ? 'Space' : key}/${randomMods()}`);
    } else if (roll < 0.84) {
      events.push(`${time}/p/${pick(items).value}/${pick(['mouse', 'mouse', 'mouse', 'touch', 'virtual'])}/${chance(0.25) ? 'S' : ''}${chance(0.2) ? 'C' : ''}`);
      inside = true;
    } else if (roll < 0.95) {
      events.push(`${time}/leave`);
      inside = false;
    } else events.push(`${time}/h/${pick(items).value}`);
  }
  return { items, config, start, events };
}

const flag = (value) => (value ? '1' : '0');
const configText = (c) => ['multiple', 'manual', 'horizontal', 'rtl', 'loop', 'deselectable', 'disabled', 'virtual', 'refuse'].map((name) => flag(c[name])).join('');
const keyName = (name) => (name === 'Space' ? ' ' : name);

async function run({ items, config, start, events }) {
  clock = 0;
  timers = [];
  let value = config.multiple ? [...start] : start[0] ?? null;
  let asked;
  let highlights = [];
  const root = { dir: config.rtl ? 'rtl' : 'ltr' };
  const options = () => ({
    id: 'l', items, value, multiple: config.multiple, activation: config.manual ? 'manual' : 'automatic', orientation: config.horizontal ? 'horizontal' : 'vertical',
    loop: config.loop, deselectable: config.deselectable, virtualFocus: config.virtual, disabled: config.disabled,
    onValueChange: (next) => { asked = next; },
    onHighlight: (next, { index }) => { highlights.push(`${next ?? ''}@${index}`); },
  });
  const instance = listbox(options());
  const api = instance.api;
  await flush();
  const steps = [];
  for (const event of events) {
    const [at, kind, ...rest] = event.split('/');
    advance(Number(at));
    asked = undefined;
    highlights = [];
    let prevented = false;
    const before = instance.get().highlighted;
    if (kind === 'tab') {
      if (config.virtual) api.internal.focusStop();
      else if (!config.disabled && instance.get().stop !== null) api.internal.focused(instance.get().stop);
    } else if (kind === 'leave') {
      api.internal.blurred({ target: { isConnected: true, ownerDocument: { activeElement: null } } });
    } else if (kind === 'h') {
      const { virtualFocus, highlighted } = instance.get();
      if (virtualFocus && highlighted !== null && highlighted !== rest[0]) api.internal.highlightVirtually(rest[0]);
    } else if (kind === 'k') {
      const mods = rest[1] ?? '';
      const keyboard = { type: 'keydown', isTrusted: true, key: keyName(rest[0]), shiftKey: mods.includes('S'), ctrlKey: mods.includes('C'), metaKey: mods.includes('M'), altKey: mods.includes('A'), target: { closest: () => root }, preventDefault() { prevented = true; } };
      api.internal.onKeyDown(keyboard, root);
      const now = instance.get().highlighted;
      if (!config.virtual && now !== null && now !== before) api.internal.focused(now);
    } else if (kind === 'p') {
      const [key, pointer, mods = ''] = rest;
      const click = pointer === 'virtual'
        ? { type: 'click', isTrusted: true, detail: 0, shiftKey: mods.includes('S'), ctrlKey: mods.includes('C'), metaKey: false, target: null }
        : { type: 'pointerup', isTrusted: true, pointerType: pointer, width: 10, height: 10, pressure: 0.5, detail: 1, shiftKey: mods.includes('S'), ctrlKey: mods.includes('C'), metaKey: false };
      if (config.virtual) {
        if (!config.disabled) {
          api.internal.focusStop();
          api.internal.highlightVirtually(key, click);
        }
      } else if (!config.disabled) api.internal.focused(key);
      api.internal.press(key, click);
    }
    await flush();
    const reported = asked === undefined ? '-' : (Array.isArray(asked) ? asked : asked === null ? [] : [asked]).join('+');
    const highlighted = highlights.length ? highlights.join('+') : '-';
    if (asked !== undefined && !config.refuse) {
      value = asked;
      instance.setOptions(options());
      await flush();
    }
    const state = instance.get();
    steps.push([reported, state.highlighted ?? '', state.stop ?? '', flag(prevented), highlighted].join('/'));
  }
  instance.destroy?.();
  return steps.join(',');
}

const cases = [];
const seen = new Set();
while (cases.length < 700) {
  const generated = cases.length < 600 ? generate() : generateTyping();
  const row = [
    generated.items.map((item) => `${item.value}:${item.label}:${flag(item.disabled)}`).join('|'),
    configText(generated.config),
    generated.start.join('+'),
    generated.events.join(','),
  ];
  const key = row.join(';');
  if (seen.has(key)) continue;
  seen.add(key);
  row.push(await run(generated));
  cases.push(row);
}
for (const fixed of [
  { items: [{ value: 'apple', label: 'Apple', disabled: false }, { value: 'avocado', label: 'Avocado', disabled: true }, { value: 'banana', label: 'Banana', disabled: false }, { value: 'apricot', label: 'Apricot', disabled: false }], config: { multiple: false, manual: true, horizontal: false, rtl: false, loop: true, deselectable: false, disabled: false, virtual: false, refuse: false }, start: [], events: ['0/tab', '20/p/avocado/mouse/', '40/k/a/'] },
]) {
  const row = [fixed.items.map((item) => `${item.value}:${item.label}:${flag(item.disabled)}`).join('|'), configText(fixed.config), fixed.start.join('+'), fixed.events.join(',')];
  row.push(await run(fixed));
  cases.push(row);
}
globalThis.setTimeout = realSetTimeout;
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({
  upstream: pins.upstream,
  columns: ['options', 'config', 'value', 'events', 'steps'],
  config: ['multiple', 'manual', 'horizontal', 'rtl', 'loop', 'deselectable', 'disabled', 'virtual', 'refuse'],
  step: ['reported', 'highlighted', 'stop', 'prevented', 'onHighlight'],
  cases,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run listbox:update with the checkout to regenerate it.`);
console.log(`${cases.length - 1} event sequences on generated listboxes and one fixed one, answered by upstream's listbox`);
