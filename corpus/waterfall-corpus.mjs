import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node waterfall-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/waterfall/waterfall-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'waterfall-corpus-'));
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
const flush = async () => {
  for (let k = 0; k < 8; k += 1) await new Promise((resolve) => queueMicrotask(resolve));
  advance(clock);
  for (let k = 0; k < 8; k += 1) await new Promise((resolve) => queueMicrotask(resolve));
};

const time = await import(pathToFileURL(join(tree, 'packages/core/src/components/waterfall/waterfall-time.ts')).href);
const { waterfall, visibleWaterfallRows } = await import(pathToFileURL(join(tree, 'packages/core/src/components/waterfall/waterfall.ts')).href);
const { attrs, bind } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/kernel/part.ts')).href);

let seed = 20261127;
const random = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (items) => items[Math.floor(random() * items.length)];
const chance = (p) => random() < p;
const int = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
const flag = (value) => (value ? '1' : '0');
const LABELS = ['GET /', 'GET /app.css', 'GET /app.js', 'GET /api/user', 'POST /checkout', 'auth.verify', 'cart.load', 'db.query', 'fetch', 'font', 'Gateway', 'gzip'];

function generateSpans(maxNodes, maxDepth, deepening, origin) {
  let n = 0;
  const total = 2 + Math.floor(random() * (maxNodes - 1));
  const make = (depth, from) => {
    n += 1;
    const start = from + (chance(0.2) ? 0 : int(0, 400));
    const node = { value: `s${n}`, label: pick(LABELS), start, duration: chance(0.05) ? -int(1, 50) : chance(0.1) ? 0 : int(1, 2000), cells: int(0, 2) };
    if (depth < maxDepth && n < total && chance(depth === 1 ? 0.6 : deepening)) {
      node.children = [];
      const count = chance(0.1) ? 0 : 1 + Math.floor(random() * 3);
      for (let k = 0; k < count && n < total; k += 1) node.children.push(make(depth + 1, start));
    }
    return node;
  };
  const top = [];
  while (n < total) top.push(make(1, origin + int(0, 3000)));
  return top;
}

const outline = (items) => {
  const rows = [];
  const walk = (list, level) => { for (const item of list) { rows.push({ item, level }); if (item.children) walk(item.children, level + 1); } };
  walk(items, 1);
  return rows;
};
const spansText = (items) => outline(items).map(({ item, level }) => [item.value, item.label, item.start, item.duration, level, flag(item.children !== undefined), item.cells ?? 0].join(':')).join('|');
const someOf = (keys, p) => keys.filter(() => chance(p));

const RANGES = () => {
  const roll = random();
  if (roll < 0.1) { const at = int(-500, 5000); return [at, at]; }
  if (roll < 0.15) { const at = int(0, 5000); return [at, at - int(1, 100)]; }
  const start = pick([0, 0, int(0, 5000), int(-5000, 0), int(0, 200000), random() * 10, -random() * 3, int(0, 10) / 10, 120000, 5000]);
  const span = pick([1, 4, 10, 50, int(1, 100), int(100, 5000), int(5000, 120000), int(120000, 3600000), random() * 3, random() * 0.01, 0.3, 0.7, 820, 920, 860, 1e-4 * int(1, 99)]);
  return [start, start + span];
};
const FORMATS = [
  ['auto'],
  ['millisecond', 0, 3, 'short'],
  ['millisecond', 0, 3, 'narrow'],
  ['millisecond', 0, 0, 'short'],
  ['millisecond', 1, 2, 'short'],
  ['millisecond', 2, 2, 'narrow'],
  ['millisecond', 0, 6, 'short'],
];
const intlOf = (f) => (f[0] === 'auto' ? undefined : { style: 'unit', unit: 'millisecond', unitDisplay: f[3], minimumFractionDigits: f[1], maximumFractionDigits: f[2] });

function helperCase(kind) {
  if (kind === 'range') {
    const items = generateSpans(12, 4, 0.5, int(-3000, 3000));
    return ['range', spansText(items), time.spanRange(items).join('+')];
  }
  if (kind === 'percent') {
    const range = RANGES();
    const at = pick([range[0], range[1], range[0] - int(1, 100), range[1] + int(1, 100), range[0] + (range[1] - range[0]) * random(), int(-5000, 200000)]);
    return ['percent', `${at}`, range.join('+'), `${time.percentAt(at, range)}`];
  }
  if (kind === 'placement') {
    const range = RANGES();
    const start = pick([range[0], range[0] + (range[1] - range[0]) * random(), range[0] - int(0, 500), range[1] + int(0, 50), int(-1000, 5000)]);
    const duration = pick([0, -int(1, 30), int(1, 3000), (range[1] - range[0]) * random(), random()]);
    const placed = time.spanPlacement({ start, duration }, range);
    return ['placement', `${start}`, `${duration}`, range.join('+'), `${placed.start}+${placed.size}`];
  }
  if (kind === 'ticks') {
    const range = RANGES();
    const max = pick([0, 1, 2, 3, 4, 5, 6, 6, 6, 8, 10, 12, int(1, 20)]);
    return ['ticks', range.join('+'), `${max}`, time.tickTimes(range, max).join('+')];
  }
  if (kind === 'labels') {
    const range = RANGES();
    const max = pick([2, 3, 4, 5, 6, 6, 8, 12]);
    const f = pick(FORMATS);
    return ['labels', range.join('+'), `${max}`, f.join('+'), time.waterfallTicks(range, max, 'en-US', intlOf(f)).map((tick) => `${tick.time}@${tick.label}@${tick.position}`).join('|')];
  }
  if (kind === 'time') {
    const at = pick([0, int(0, 9), random() * 10, int(10, 999), int(1000, 59999), int(60000, 3600000), -int(1, 5000), random() * 100000, 999.5, 9.95, 59999.9, 0.05, 1250, 90000, 340]);
    const scale = pick([at, at, int(0, 2000), int(1000, 100000), int(60000, 7200000), 0]);
    const step = pick([0, 0, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 0.5, 0.1, 0.2, 0.01, 10000, 20000, 60000, 100000]);
    const f = chance(0.3) ? pick(FORMATS) : ['auto'];
    return ['time', `${at}`, `${scale}`, `${step}`, f.join('+'), time.formatTime(at, 'en-US', intlOf(f), scale, step > 0 ? step : undefined)];
  }
  const items = generateSpans(20, 6, 0.55, 0);
  const branches = outline(items).filter(({ item }) => item.children).map(({ item }) => item.value);
  const expanded = someOf(branches, 0.5);
  return ['rows', spansText(items), expanded.join('+'), visibleWaterfallRows(items, expanded).map((row) => [row.item.value, row.parent ?? '', row.level, row.index].join('@')).join('+')];
}

const KEYS = ['ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'Home', 'End', 'PageDown', 'PageUp', 'Enter', 'Space', 'G', 'g', 'a', 'f', '.', 'x'];

function eventCase() {
  const items = generateSpans(chance(0.2) ? 24 : 12, 6, chance(0.4) ? 0.85 : 0.5, 0);
  const rows = outline(items);
  const keys = rows.map(({ item }) => item.value);
  const branches = rows.filter(({ item }) => item.children).map(({ item }) => item.value);
  const config = { rtl: chance(0.2), refuse: chance(0.12) };
  const start = { value: chance(0.2) ? pick(keys) : '', expanded: someOf(branches, 0.4) };
  const events = [];
  let at = 0;
  const length = 2 + Math.floor(random() * 9);
  while (events.length < length) {
    at += chance(0.15) ? 600 : 40;
    const roll = random();
    if ((!events.length && chance(0.75)) || roll < 0.06) events.push(`${at}/tab`);
    else if (roll < 0.09) events.push(`${at}/out`);
    else if (roll < 0.72) {
      const key = pick(KEYS);
      const mods = chance(0.2) ? pick(['S', 'A', 'C', 'M']) : '';
      events.push(`${at}/k/${key}/${mods}`);
    } else if (roll < 0.86) {
      const row = pick(rows);
      events.push(`${at}/p/${row.item.value}/${int(0, (row.item.cells ?? 0) + 2)}`);
    } else if (roll < 0.94 && branches.length) events.push(`${at}/i/${pick(branches)}`);
    else events.push(`${at}/c/${chance(0.5) ? 'all' : 'none'}`);
  }
  return { items, config, start, events };
}

const CELLS = '[role="gridcell"], [role="rowheader"]';
globalThis.KeyboardEvent = class {};

async function runEvents({ items, config, start, events }) {
  clock = 0;
  timers = [];
  const stand = new Stand(config.rtl);
  const rows = outline(items);
  let value = start.value;
  let expanded = [...start.expanded];
  let asked = {};
  let highlights = [];
  const options = () => ({
    id: 'w', items, value: value === '' ? null : value, expanded,
    onValueChange: (next) => { asked.value = next ?? ''; },
    onExpandedChange: (next) => { asked.expanded = next; },
    onHighlight: (key, details) => { highlights.push(`${key}@${details.index}`); },
  });
  const instance = waterfall(options());
  const api = instance.api;
  const elements = new Map();
  const cellsOf = new Map();
  const owner = new Map();
  for (const { item } of rows) {
    const row = stand.element('DIV');
    const cells = Array.from({ length: (item.cells ?? 0) + 2 }, () => stand.element('DIV'));
    elements.set(item.value, row);
    cellsOf.set(item.value, cells);
    owner.set(row, [item.value, 0]);
    cells.forEach((cell, index) => owner.set(cell, [item.value, index + 1]));
    row.closest = (selector) => (selector === '[role="row"]' ? row : null);
    row.querySelectorAll = (selector) => (selector === CELLS ? cells : []);
    row.contains = (other) => other === row || cells.includes(other);
    row.offsetHeight = 0;
    for (const cell of cells) {
      cell.tabIndex = -1;
      cell.closest = (selector) => (selector === '[role="row"]' ? row : null);
      cell.matches = (selector) => selector === CELLS;
    }
    for (const el of [row, ...cells]) {
      const focus = el.focus.bind(el);
      el.focus = () => {
        focus();
        api.internal.focusin({ type: 'focusin', target: el }, row, item.value);
      };
    }
  }
  const shownKeys = () => visibleWaterfallRows(items, expanded).map((row) => row.item.value);
  const bound = new Map();
  for (const { item } of rows) bound.set(item.value, bind(instance.part('row', { value: item.value }), elements.get(item.value)));
  await flush();
  const nameOf = (el) => { const found = owner.get(el); return found ? (found[1] === 0 ? found[0] : `${found[0]}:${found[1]}`) : '-'; };
  const stops = () => shownKeys().flatMap((key) => [
    ...(attrs(instance.part('row', { value: key }), { value: key }).tabindex === '0' ? [key] : []),
    ...cellsOf.get(key).flatMap((cell, index) => (cell.tabIndex === 0 ? [`${key}:${index + 1}`] : [])),
  ]);
  const steps = [];
  for (const event of events) {
    const [when, kind, name = '', extra = ''] = event.split('/');
    advance(Number(when));
    asked = {};
    highlights = [];
    let prevented = '-';
    let skipped = false;
    if (kind === 'tab') {
      const stop = stops()[0];
      if (!stop) skipped = true;
      else { const [key, column] = stop.split(':'); (column ? cellsOf.get(key)[Number(column) - 1] : elements.get(key)).focus(); }
    } else if (kind === 'out') {
      stand.outside.focus();
    } else if (kind === 'k') {
      const focused = owner.get(stand.doc.activeElement);
      if (!focused) skipped = true;
      else {
        const key = name === 'Space' ? ' ' : name;
        const keyboard = Object.assign(new KeyboardEvent(), stand.key(key, extra), { target: stand.doc.activeElement });
        api.internal.keydown(keyboard, elements.get(focused[0]), focused[0]);
        prevented = flag(keyboard.defaultPrevented);
      }
    } else if (kind === 'c') {
      expanded = name === 'all' ? rows.filter(({ item }) => item.children).map(({ item }) => item.value) : [];
      instance.setOptions(options());
    } else {
      if (!shownKeys().includes(name)) skipped = true;
      else {
        const click = { type: 'click', shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, defaultPrevented: false, target: elements.get(name), preventDefault() { this.defaultPrevented = true; } };
        if (kind === 'p') {
          const column = Number(extra);
          (column === 0 ? elements.get(name) : cellsOf.get(name)[column - 1]).focus();
          api.internal.press(name, elements.get(name), click);
        } else {
          cellsOf.get(name)[0].focus();
          api.internal.pressIndicator(name, click);
        }
      }
    }
    await flush();
    const reported = [asked.value === undefined ? '-' : asked.value || 'none', asked.expanded === undefined ? '-' : asked.expanded.join('+')];
    const heard = highlights.join('+') || '-';
    if (!config.refuse) {
      if (asked.value !== undefined) value = asked.value;
      if (asked.expanded !== undefined) expanded = asked.expanded;
      instance.setOptions(options());
      await flush();
    }
    steps.push(skipped ? 'x' : [...reported, heard, nameOf(stand.doc.activeElement), stops().join('+'), prevented, shownKeys().join('+')].join('/'));
  }
  for (const cleanup of bound.values()) cleanup();
  return steps.join(',');
}

const KINDS = [['range', 300], ['percent', 500], ['placement', 500], ['ticks', 600], ['labels', 500], ['time', 800], ['rows', 300]];
const helpers = [];
const seenHelpers = new Set();
for (const [kind, count] of KINDS) {
  let made = 0;
  let tries = 0;
  while (made < count) {
    tries += 1;
    if (tries > count * 50) throw new Error(`could not generate ${count} distinct ${kind} cases`);
    const row = helperCase(kind);
    const key = row.slice(0, -1).join(';');
    if (seenHelpers.has(key)) continue;
    seenHelpers.add(key);
    helpers.push(row);
    made += 1;
  }
}
const own = [
  ['ticks', '0+2000', '6', time.tickTimes([0, 2000], 6).join('+')],
  ['ticks', '0+1', '6', time.tickTimes([0, 1], 6).join('+')],
  ['ticks', '120+980', '4', time.tickTimes([120, 980], 4).join('+')],
  ['ticks', '120+980', '2', time.tickTimes([120, 980], 2).join('+')],
  ['ticks', '0+820', '6', time.tickTimes([0, 820], 6).join('+')],
  ['ticks', '0+920', '6', time.tickTimes([0, 920], 6).join('+')],
  ...[2, 3, 5, 8].map((max) => ['ticks', '0+12345', `${max}`, time.tickTimes([0, 12345], max).join('+')]),
  ['labels', '5000+5004', '6', 'auto', time.waterfallTicks([5000, 5004], 6, 'en-US').map((tick) => `${tick.time}@${tick.label}@${tick.position}`).join('|')],
  ['labels', '120000+120050', '6', 'auto', time.waterfallTicks([120000, 120050], 6, 'en-US').map((tick) => `${tick.time}@${tick.label}@${tick.position}`).join('|')],
  ...[[340, 340, 0], [1250, 1250, 0], [90000, 90000, 0], [500, 2000, 0]].map(([at, scale, step]) => ['time', `${at}`, `${scale}`, `${step}`, 'auto', time.formatTime(at, 'en-US', undefined, scale, step || undefined)]),
  ['placement', '500', '500', '0+2000', ((p) => `${p.start}+${p.size}`)(time.spanPlacement({ start: 500, duration: 500 }, [0, 2000]))],
  ['placement', '0', '1000', '500+1500', ((p) => `${p.start}+${p.size}`)(time.spanPlacement({ start: 0, duration: 1000 }, [500, 1500]))],
  ['placement', '3000', '10', '0+2000', ((p) => `${p.start}+${p.size}`)(time.spanPlacement({ start: 3000, duration: 10 }, [0, 2000]))],
  ['range', '', time.spanRange([]).join('+')],
];
for (const row of own) {
  const key = row.slice(0, -1).join(';');
  if (!seenHelpers.has(key)) { seenHelpers.add(key); helpers.push(row); }
}
const cases = [];
const seen = new Set();
while (cases.length < 600) {
  const generated = eventCase();
  const row = [spansText(generated.items), [flag(generated.config.rtl), flag(generated.config.refuse)].join(':'), [generated.start.value, generated.start.expanded.join('+')].join(':'), generated.events.join(',')];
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
  span: ['value', 'label', 'start', 'duration', 'level', 'branch', 'cells besides the row header and the bar'],
  helperRows: {
    range: ['spans', 'spanRange as start+end'],
    percent: ['time', 'range', 'percentAt'],
    placement: ['start', 'duration', 'range', 'spanPlacement as start+size'],
    ticks: ['range', 'max', 'tickTimes'],
    labels: ['range', 'max', 'format (auto, or unit+min+max+display of Intl millisecond options)', 'waterfallTicks in en-US as time@label@position'],
    time: ['time', 'scale', 'step (0 for none)', 'format', 'formatTime in en-US'],
    rows: ['spans', 'expanded', 'visibleWaterfallRows as value@parent@level@index'],
  },
  helpers,
  columns: ['spans', 'rtl:refuse', 'start value:expanded', 'events', 'steps'],
  event: ['time in ms', 'tab (focus the Tab stop) | out (focus leaves) | k (a key at the focused row or cell, with S, A, C or M held) | p (a click on a row, column 0, or on its cell) | i (a click on a branch\'s indicator) | c (the caller sets every branch expanded, or none)'],
  step: ['reported value', 'reported expanded', 'rows onHighlight heard as value@index', 'focused row or row:column', 'Tab stops', 'prevented (keys only)', 'rows that show'],
  cases,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run waterfall:update with the checkout to regenerate it.`);
console.log(`${helpers.length} time-axis and row helper cases answered by upstream's spanRange, percentAt, spanPlacement, tickTimes, waterfallTicks, formatTime and visibleWaterfallRows, and ${cases.length} event sequences on generated traces answered by upstream's waterfall`);
