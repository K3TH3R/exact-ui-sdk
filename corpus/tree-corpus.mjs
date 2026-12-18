import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node tree-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/tree/tree-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'tree-corpus-'));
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
const realClearTimeout = globalThis.clearTimeout;
const { page, Stand } = await import(pathToFileURL(join(import.meta.dirname, 'corpus-stand.mjs')).href);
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
const flush = async () => { for (let k = 0; k < 8; k += 1) await new Promise((resolve) => queueMicrotask(resolve)); };

const collection = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/lists/tree-collection.ts')).href);
const checked = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/lists/tree-checked.ts')).href);
const reorder = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/drag-and-drop/tree-reorder.ts')).href);
const { tree: treePrimitive } = await import(pathToFileURL(join(tree, 'packages/core/src/components/tree/tree.ts')).href);
const { attrs, bind } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/kernel/part.ts')).href);

let seed = 20261125;
const random = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (items) => items[Math.floor(random() * items.length)];
const chance = (p) => random() < p;
const flag = (value) => (value ? '1' : '0');
const LABELS = ['alpha', 'apple', 'beta', 'bravo', 'cedar', 'delta', 'dune', 'echo', 'Apex', 'Basin'];
const STRATEGIES = ['leaf', 'trunk', 'branch', 'independent'];

function generateTree(maxNodes, maxDepth, deepening) {
  let n = 0;
  const total = 3 + Math.floor(random() * (maxNodes - 2));
  const make = (depth) => {
    n += 1;
    const node = { value: `n${n}`, label: pick(LABELS), disabled: chance(0.15) };
    if (depth < maxDepth && n < total && chance(depth === 1 ? 0.6 : deepening)) {
      node.children = [];
      const count = chance(0.12) ? 0 : 1 + Math.floor(random() * (deepening > 0.5 ? 2 : 3));
      for (let k = 0; k < count && n < total; k += 1) node.children.push(make(depth + 1));
    }
    return node;
  };
  const top = [];
  while (n < total) top.push(make(1));
  return top;
}

const outline = (items) => {
  const rows = [];
  const walk = (list, level) => { for (const item of list) { rows.push({ item, level }); if (item.children) walk(item.children, level + 1); } };
  walk(items, 1);
  return rows;
};
const itemsText = (items) => outline(items).map(({ item, level }) => [item.value, item.label, level, flag(item.children !== undefined), flag(item.disabled)].join(':')).join('|');
const someOf = (keys, p) => keys.filter(() => chance(p));
const stateText = (state) => (state === true ? '1' : state === 'indeterminate' ? '2' : '0');

function helperCase() {
  const deep = helpers.length % 5 === 4;
  const items = deep ? generateTree(48, 40, 0.92) : generateTree(20, 10, 0.55);
  const rows = outline(items);
  const keys = rows.map(({ item }) => item.value);
  const branches = rows.filter(({ item }) => item.children).map(({ item }) => item.value);
  const expanded = someOf(branches, 0.5);
  const value = someOf(keys, 0.25);
  const strategy = pick(STRATEGIES);
  const key = pick(keys);
  const refused = someOf(keys, 0.15);
  const visible = collection.visibleTreeRows(items, expanded).map((row) => [row.item.value, row.parent ?? '', row.level, row.index].join('@')).join('+');
  const shape = collection.createTreeCollection(collection.treeDataNodes(items));
  const read = checked.treeCheckedStates(shape, value, strategy);
  const states = keys.map((k) => stateText(read(k))).join('');
  const toggled = checked.toggleTreeChecked(shape, value, key, { strategy, checkable: (k) => !refused.includes(k) }).join('+');
  const depthRows = rows.map(({ item, level }) => ({ key: item.value, depth: level - 1 }));
  const ends = depthRows.map((_, i) => reorder.subtreeEnd(depthRows, i)).join('+');
  return [itemsText(items), expanded.join('+'), value.join('+'), strategy, key, refused.join('+'), [visible, states, toggled, ends].join(';')];
}

const KEYS = ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End', '*', 'Enter', 'Space', 'a', 'b', 'd', 'e'];

function eventCase() {
  const items = chance(0.3) ? generateTree(12, 10, 0.9) : generateTree(10, 10, 0.45);
  const rows = outline(items);
  const keys = rows.map(({ item }) => item.value);
  const branches = rows.filter(({ item }) => item.children).map(({ item }) => item.value);
  const config = {
    mode: pick(['none', 'single', 'single', 'multiple', 'multiple']),
    checkable: chance(0.3),
    strategy: pick(STRATEGIES),
    automatic: chance(0.3),
    expandOnPress: chance(0.85),
    disabled: chance(0.05),
    focusable: chance(0.8),
    rtl: chance(0.2),
    refuse: chance(0.12),
  };
  const current = chance(0.12) ? pick(keys) : '';
  const start = { value: config.mode === 'none' ? [] : config.mode === 'single' ? someOf(keys, 0.2).slice(0, 1) : someOf(keys, 0.2), expanded: someOf(branches, 0.4), checked: config.checkable ? someOf(keys, 0.2) : [] };
  const pressable = rows.filter(({ item }) => config.focusable || !(config.disabled || item.disabled)).map(({ item }) => item.value);
  const pressableBranches = branches.filter((key) => pressable.includes(key));
  const events = [];
  let at = 0;
  const length = 2 + Math.floor(random() * 9);
  while (events.length < length) {
    at += chance(0.15) ? 600 : 40;
    const roll = random();
    if (!events.length || roll < 0.08) events.push(`${at}/tab`);
    else if (roll < 0.72) {
      const key = pick(KEYS);
      const mods = chance(0.2) ? pick(['S', 'A', 'C']) : '';
      events.push(`${at}/k/${key}/${key === 'a' && chance(0.4) ? 'C' : mods}`);
    } else if (roll < 0.86 && pressable.length) events.push(`${at}/p/${pick(pressable)}/${chance(0.25) ? pick(['S', 'C']) : ''}`);
    else if (roll < 0.94 && pressableBranches.length) events.push(`${at}/i/${pick(pressableBranches)}/${chance(0.2) ? 'A' : ''}`);
    else if (config.checkable && pressable.length) events.push(`${at}/c/${pick(pressable)}`);
  }
  return { items, config, current, start, events };
}

globalThis.KeyboardEvent = class {};

async function runEvents({ items, config, current, start, events }) {
  clock = 0;
  timers = [];
  const stand = new Stand(config.rtl);
  const rows = outline(items);
  let value = [...start.value];
  let expanded = [...start.expanded];
  let checkedValue = [...start.checked];
  let asked = {};
  const options = () => ({
    id: 't', items, mode: config.mode, value: config.mode === 'multiple' ? value : value[0] ?? null, expanded, checkable: config.checkable, checked: checkedValue, checkStrategy: config.strategy,
    activation: config.automatic ? 'automatic' : 'manual', expandOnPress: config.expandOnPress, current: current || null, disabled: config.disabled, focusableWhenDisabled: config.focusable,
    onValueChange: (next) => { asked.value = next === null ? [] : Array.isArray(next) ? next : [next]; },
    onExpandedChange: (next) => { asked.expanded = next; },
    onCheckedChange: (next) => { asked.checked = next; },
    onAction: (key) => { asked.action = key; },
  });
  const instance = treePrimitive(options());
  const api = instance.api;
  const elements = new Map();
  const bound = new Map();
  const shownKeys = () => collection.visibleTreeRows(items, expanded).map((row) => row.item.value);
  const sync = async () => {
    const shown = new Set(shownKeys());
    for (const [key, cleanup] of [...bound]) {
      if (shown.has(key)) continue;
      cleanup();
      bound.delete(key);
      elements.get(key).isConnected = false;
    }
    for (const key of shown) {
      if (bound.has(key)) continue;
      let el = elements.get(key);
      if (!el) {
        el = stand.element('DIV');
        el.at = 1 + rows.findIndex(({ item }) => item.value === key);
        elements.set(key, el);
      }
      el.isConnected = true;
      bound.set(key, bind(instance.part('item', { value: key }), el));
    }
    await flush();
  };
  await sync();
  const keyOf = (el) => [...elements].find(([, other]) => other === el)?.[0] ?? '';
  const stopKey = () => shownKeys().filter((key) => attrs(instance.part('item', { value: key })).tabindex === '0').join('+');
  const steps = [];
  for (const event of events) {
    const [time, kind, name = '', mods = ''] = event.split('/');
    advance(Number(time));
    asked = {};
    let prevented = '-';
    let skipped = false;
    if (kind === 'tab') {
      const stop = shownKeys().find((key) => attrs(instance.part('item', { value: key })).tabindex === '0');
      if (stop) elements.get(stop).focus();
    } else if (kind === 'k') {
      const focused = keyOf(stand.doc.activeElement);
      if (!focused) skipped = true;
      else {
        const key = name === 'Space' ? ' ' : name;
        const keyboard = Object.assign(new KeyboardEvent(), stand.key(key, mods), { target: elements.get(focused) });
        api.internal.keydown(keyboard, elements.get(focused), focused);
        prevented = flag(keyboard.defaultPrevented);
      }
    } else {
      if (!shownKeys().includes(name)) skipped = true;
      else {
        const click = { type: 'click', shiftKey: mods.includes('S'), ctrlKey: mods.includes('C'), metaKey: false, altKey: mods.includes('A'), target: elements.get(name), preventDefault() {} };
        if (kind === 'p') api.internal.press(name, elements.get(name), click);
        else if (kind === 'i') { elements.get(name).focus(); api.internal.pressIndicator(name, click); }
        else api.internal.pressCheckbox(name, click);
      }
    }
    await flush();
    const reported = [asked.value, asked.expanded, asked.checked].map((list) => (list === undefined ? '-' : list.join('+')));
    const action = asked.action ?? '-';
    if (!config.refuse) {
      if (asked.value !== undefined) value = asked.value;
      if (asked.expanded !== undefined) expanded = asked.expanded;
      if (asked.checked !== undefined) checkedValue = asked.checked;
      instance.setOptions(options());
      await flush();
      await sync();
    }
    steps.push(skipped ? 'x' : [...reported, action, keyOf(stand.doc.activeElement), stopKey(), prevented, shownKeys().join('+')].join('/'));
  }
  for (const cleanup of bound.values()) cleanup();
  return steps.join(',');
}

const configText = (c) => [c.mode, flag(c.checkable), c.strategy, ...['automatic', 'expandOnPress', 'disabled', 'focusable', 'rtl', 'refuse'].map((name) => flag(c[name]))].join(':');
const helpers = [];
const seenHelpers = new Set();
while (helpers.length < 400) {
  const row = helperCase();
  const key = row.slice(0, 6).join(';');
  if (seenHelpers.has(key)) continue;
  seenHelpers.add(key);
  helpers.push(row);
}
const cases = [];
const seen = new Set();
while (cases.length < 500) {
  const generated = eventCase();
  const row = [itemsText(generated.items), configText(generated.config), generated.current, [generated.start.value, generated.start.expanded, generated.start.checked].map((list) => list.join('+')).join(':'), generated.events.join(',')];
  const key = row.join(';');
  if (seen.has(key)) continue;
  seen.add(key);
  row.push(await runEvents(generated));
  cases.push(row);
}
delete globalThis.KeyboardEvent;
globalThis.setTimeout = realSetTimeout;
globalThis.clearTimeout = realClearTimeout;
page.restore();
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({
  upstream: pins.upstream,
  item: ['value', 'label', 'level', 'branch', 'disabled'],
  helperColumns: ['items', 'expanded', 'checked value', 'strategy', 'toggled key', 'refused keys', 'answers'],
  helperAnswer: ['visibleTreeRows as value@parent@level@index', 'treeCheckedStates of every item in order (0 unchecked, 1 checked, 2 mixed)', 'toggleTreeChecked of the toggled key', 'subtreeEnd of every row'],
  helpers,
  columns: ['items', 'config', 'current', 'start value:expanded:checked', 'events', 'steps'],
  config: ['mode', 'checkable', 'checkStrategy', 'automatic', 'expandOnPress', 'disabled', 'focusableWhenDisabled', 'rtl', 'refuse'],
  event: ['time in ms', 'tab | k (a key on the focused item, with S, A or C held) | p (a press, with S or C held) | i (a press on the indicator, with A held) | c (a press on the checkbox)'],
  step: ['reported value', 'reported expanded', 'reported checked', 'action run', 'focused', 'stop', 'prevented (keys only)', 'items that show'],
  cases,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run tree:update with the checkout to regenerate it.`);
console.log(`${helpers.length} generated trees answered by upstream's visibleTreeRows, treeCheckedStates, toggleTreeChecked and subtreeEnd, and ${cases.length} event sequences on generated trees answered by upstream's tree`);
