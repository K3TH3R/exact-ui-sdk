import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('history-corpus.mjs');
const { src, done } = upstreamTree('history', checkout);

const world = { controls: new Map(), listeners: new Set(), policy: new Map(), pending: null };
globalThis.__historyCorpusWorld = world;
const fakes = {
  'page/observe/registry.ts': `const w = globalThis.__historyCorpusWorld;
export const entries = { get: (ref) => { const c = w.controls.get(ref); return c && { secret: c.secret, instance: { deref: () => ({ get: () => c.values }) } }; } };
export const setterOf = (key) => 'set' + key[0].toUpperCase() + key.slice(1);`,
  'page/observe/observe.ts': `const w = globalThis.__historyCorpusWorld;
export function observe(listener, options = {}) { const item = { listener, live: !!options.live }; w.listeners.add(item); return () => w.listeners.delete(item); }`,
};
registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(specifier, context);
    const hit = Object.keys(fakes).find((path) => resolved.url.endsWith('/src/' + path));
    return hit ? { url: 'data:text/javascript,' + encodeURIComponent(fakes[hit]), shortCircuit: true } : resolved;
  },
});
const { createHistory, describeEntry } = await import(src('page/history/history.ts'));
const { withAgentFor } = await import(src('foundation/kernel/details.ts'));
const { stageChanges } = await import(src('page/history/stage.ts'));
const { guardedActions } = await import(src('page/agent/guard.ts'));
const { foldText } = await import(src('foundation/text/match.ts'));
const agentSource = readFileSync(new URL(src('page/agent/agent.ts')), 'utf8');
const lineOf = (name) => agentSource.match(new RegExp(`^const ${name} = [\\s\\S]*?\\n(?=\\S)`, 'm'))[0];
const ts = createRequire(import.meta.url)('typescript');
const { wordsOf, fold } = new Function('foldText', ts.transpileModule(`${lineOf('fold')}${lineOf('wordsOf')}return { fold, wordsOf }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(foldText);
done();

const flush = async () => { for (let k = 0; k < 20; k += 1) await new Promise((resolve) => setImmediate(resolve)); };
const emit = (control, key, value, previous, source, reason, kind) => {
  const change = { ref: control.ref, component: 'input', id: control.ref, key, value: control.secret ? '[redacted]' : value, previous: control.secret ? '[redacted]' : previous, reason, source, label: control.label };
  for (const { listener, live } of [...world.listeners]) if (kind === 'all' || (kind === 'step') === live) listener(change);
};
const policyOf = (ref, key) => world.policy.get(`${ref}:${key}`) ?? 'ok';
const setterKey = (action) => action[3].toLowerCase() + action.slice(4);
async function act(steps, guard, source) {
  const [{ ref, action, args: [value] }] = steps;
  const key = setterKey(action);
  const control = world.controls.get(ref);
  if (!control || control.gone) return { ok: false };
  const policy = policyOf(ref, key);
  if (policy === 'refuse') return { ok: false };
  if (policy === 'wait' && !(await new Promise((resolve) => { world.pending = resolve; }))) return { ok: false };
  if (guard && !guard()) return { ok: false };
  if (policy === 'cancel') return { ok: true };
  const previous = control.values[key];
  control.values[key] = value;
  if (previous !== value) withAgentFor(source, () => emit(control, key, value, previous, source ?? 'agent', 'imperative', 'all'));
  return { ok: true };
}
const agent = { act: ({ steps }) => act(steps), snapshot: () => snapshot(), query: async () => snapshot() };
guardedActions.set(agent.act, act);

const SEP = { row: '\u001e', field: '\u001f', item: '\u001d' };
const { pick, chance, int } = seeded(20261130);
const LABELS = ['Name', 'Email', 'Wi-Fi', 'Region', 'Notes', 'PIN'];
const VALUES = ['', 'a', 'b', 'Ada', 'true', 'false', '0.5', 'é 山'];
const SOURCES = ['agent', 'keyboard', 'mouse', 'programmatic'];
const REASONS = ['input', 'imperative', 'item-press', 'drag', 'keyboard'];

function entriesText(history) {
  return history.entries().map((e) => [e.id, e.ref, e.key, e.value, e.previous, e.source, e.reason, e.reverted ? 'R' : '', e.redacted ? 'X' : '', describeEntry(e)].join(',')).join(';');
}
const valuesText = () => [...world.controls.values()].map((c) => Object.keys(c.values).sort().map((key) => `${c.ref}.${key}=${c.values[key]}`).join(' ')).join(' ');
const failedText = (failed) => failed.map((step) => `${step.ref}.${step.key}=${step.value}`).join(' ');

function changed(kind, [ref, key, value, source, reason]) {
  const control = world.controls.get(ref);
  if (kind === 'm') {
    emit(control, key, control.values[key], control.held[key], value, source, 'commit');
    delete control.held[key];
    return;
  }
  const previous = control.values[key];
  if (kind === 'l' && !(key in control.held)) control.held[key] = previous;
  control.values[key] = value;
  if (source === 'agent') withAgentFor(undefined, () => emit(control, key, value, previous, source, reason, kind === 'c' ? 'all' : 'step'));
  else emit(control, key, value, previous, source, reason, kind === 'c' ? 'all' : 'step');
}

async function runHistory(setup, ops) {
  world.controls = new Map();
  world.listeners = new Set();
  world.policy = new Map();
  world.pending = null;
  for (const control of setup.controls) world.controls.set(control.ref, { ...control, values: { ...control.values }, gone: false, held: {} });
  const history = createHistory(agent, { keys: setup.keys, coalesce: setup.coalesce });
  let finished = 0;
  let result = null;
  let running = null;
  const out = [];
  const kept = [];
  for (const op of ops) {
    const [kind, ...args] = op.split(SEP.field);
    if (((kind === 's' || kind === 'u') && running) || (kind === 'r' && !world.pending)) continue;
    kept.push(op);
    if ('clm'.includes(kind)) changed(kind, args);
    else if (kind === 's' || kind === 'u') {
      running = (kind === 's' ? history.seek(Number(args[0])) : history.undoSource(args[0])).then((failed) => { finished += 1; result = failed; running = null; });
    } else if (kind === 'x') history.clear();
    else if (kind === 'g' || kind === 'b') world.controls.get(args[0]).gone = kind === 'g';
    else if (kind === 'p') world.policy.set(`${args[0]}:${args[1]}`, args[2]);
    else if (kind === 'r') { const resolve = world.pending; world.pending = null; resolve(args[0] === 'yes'); }
    await flush();
    out.push(`${history.position()}|${running ? (world.pending ? 'W' : 'B') : ''}|${finished}|${result ? failedText(result) : ''}|${valuesText()}|${entriesText(history)}`);
  }
  history.destroy();
  return { kept, out };
}

function generateHistory() {
  const count = int(1, 4);
  const controls = Array.from({ length: count }, (_, k) => ({
    ref: `c${k + 1}`,
    label: LABELS[(k + int(0, 5)) % LABELS.length],
    secret: chance(0.15),
    values: { value: pick(VALUES), checked: pick(['true', 'false']), open: 'false' },
  }));
  const keys = chance(0.7) ? ['value', 'checked', 'pressed'] : pick([['value'], ['checked'], ['value', 'open']]);
  const coalesce = chance(0.7);
  const ops = [];
  let state = 'idle';
  const held = new Set();
  let entries = 0;
  let repeat = null;
  const length = int(4, 14);
  while (ops.length < length) {
    const c = pick(controls);
    const key = pick(['value', 'value', 'checked', 'open']);
    const roll = int(0, 99);
    if (state === 'wait' && roll < 25) {
      ops.push(['r', pick(['yes', 'yes', 'no'])].join(SEP.field));
      state = 'idle';
    } else if (roll < 40) {
      const again = repeat && chance(0.35);
      ops.push(again ? ['c', ...repeat.slice(0, 2), pick(VALUES), ...repeat.slice(2)].join(SEP.field) : ['c', c.ref, key, pick(VALUES), pick(SOURCES), pick(REASONS)].join(SEP.field));
      repeat = ops.at(-1).split(SEP.field).filter((_, k) => k === 1 || k === 2 || k === 4 || k === 5);
      entries += 1;
    } else if (roll < 48) {
      ops.push(['l', c.ref, key, pick(VALUES), pick(['mouse', 'keyboard']), 'drag'].join(SEP.field));
      held.add(`${c.ref}${SEP.field}${key}`);
    } else if (roll < 54 && held.size) {
      const [ref, heldKey] = [...held][0].split(SEP.field);
      held.delete([...held][0]);
      ops.push(['m', ref, heldKey, pick(['mouse', 'keyboard']), 'drag'].join(SEP.field));
    } else if (roll < 66) {
      ops.push(['s', String(int(0, entries + 1))].join(SEP.field));
      state = 'wait';
    } else if (roll < 76) {
      ops.push(['u', pick(['agent', 'agent', 'keyboard', 'programmatic'])].join(SEP.field));
      state = 'wait';
    } else if (roll < 86) {
      ops.push(['p', c.ref, key, pick(['ok', 'refuse', 'cancel', 'wait', 'wait'])].join(SEP.field));
    } else if (roll < 91) {
      ops.push([c.gone ? 'b' : 'g', c.ref].join(SEP.field));
      c.gone = !c.gone;
    } else if (roll < 93) {
      ops.push('x');
    }
  }
  for (const c of controls) delete c.gone;
  return { setup: { controls, keys, coalesce }, ops };
}

const setupText = ({ controls, keys, coalesce }) => [keys.join(SEP.item), coalesce ? '1' : '0', ...controls.map((c) => [c.ref, c.label, c.secret ? '1' : '0', c.values.value, c.values.checked, c.values.open].join(SEP.item))].join(SEP.field);

const cases = [];
const add = async (setup, ops) => {
  const { kept, out } = await runHistory(setup, ops);
  cases.push(['h', setupText(setup), kept.join(SEP.row), out.join('\u001c')]);
};
const wifi = { ref: 'c1', label: 'Wi-Fi', secret: false, values: { value: '', checked: 'false', open: 'false' } };
const bt = { ref: 'c2', label: 'Bluetooth', secret: false, values: { value: '', checked: 'false', open: 'false' } };
const f = (...parts) => parts.join(SEP.field);
await add({ controls: [wifi, bt], keys: ['checked'], coalesce: true }, [f('c', 'c1', 'checked', 'true', 'programmatic', 'imperative'), f('c', 'c2', 'checked', 'true', 'agent', 'imperative'), f('s', '0'), f('s', '2'), f('u', 'agent')]);
await add({ controls: [wifi], keys: ['checked'], coalesce: true }, [f('c', 'c1', 'checked', 'true', 'programmatic', 'imperative'), f('c', 'c1', 'checked', 'false', 'programmatic', 'imperative'), f('s', '1'), f('c', 'c1', 'checked', 'false', 'programmatic', 'imperative')]);
await add({ controls: [wifi], keys: ['checked'], coalesce: true }, [f('c', 'c1', 'checked', 'true', 'agent', 'imperative'), f('p', 'c1', 'checked', 'refuse'), f('u', 'agent'), f('s', '0')]);
await add({ controls: [wifi, bt], keys: ['checked'], coalesce: true }, [f('c', 'c1', 'checked', 'true', 'programmatic', 'imperative'), f('c', 'c2', 'checked', 'true', 'programmatic', 'imperative'), f('g', 'c1'), f('s', '0')]);
for (const coalesce of [true, false]) {
  await add({ controls: [{ ...wifi, label: 'Volume', values: { value: '0', checked: 'false', open: 'false' } }], keys: ['value'], coalesce }, [f('l', 'c1', 'value', '20', 'mouse', 'drag'), f('l', 'c1', 'value', '40', 'mouse', 'drag'), f('m', 'c1', 'value', 'mouse', 'drag')]);
}
const name = { ref: 'c1', label: 'Name', secret: false, values: { value: '', checked: 'false', open: 'false' } };
const email = { ref: 'c2', label: 'Email', secret: false, values: { value: '', checked: 'false', open: 'false' } };
const notes = { ref: 'c3', label: 'Notes', secret: false, values: { value: '', checked: 'false', open: 'false' } };
await add({ controls: [name, email, notes], keys: ['value', 'checked', 'pressed'], coalesce: true }, [f('c', 'c1', 'value', 'Ada', 'agent', 'imperative'), f('c', 'c2', 'value', 'ada@example.com', 'agent', 'imperative'), f('p', 'c1', 'value', 'wait'), f('p', 'c2', 'value', 'wait'), f('u', 'agent'), f('c', 'c3', 'value', 'Call back', 'programmatic', 'imperative'), f('c', 'c2', 'value', 'ada@work.example', 'programmatic', 'imperative'), f('r', 'yes')]);
const pin = { ref: 'c1', label: 'Password', secret: true, values: { value: '', checked: 'false', open: 'false' } };
await add({ controls: [pin], keys: ['value', 'checked', 'pressed'], coalesce: true }, [f('c', 'c1', 'value', 'hunter2', 'programmatic', 'imperative'), f('c', 'c1', 'value', 'hunter3', 'agent', 'imperative'), f('u', 'agent'), f('s', '0')]);
for (const refuse of [false, true]) {
  const precision = { ref: 'c1', label: 'Precision', secret: false, values: { value: '0.121', checked: 'false', open: 'false' } };
  for (const op of ['u', 's']) await add({ controls: [precision], keys: ['value'], coalesce: false }, [f('c', 'c1', 'value', '0.124', 'agent', 'imperative'), ...(refuse ? [f('p', 'c1', 'value', 'cancel')] : []), op === 'u' ? f('u', 'agent') : f('s', '0')]);
}
for (const op of ['u', 's']) {
  for (const target of ['same', 'other', 'none']) {
    const edit = target === 'same' ? f('c', 'c1', 'value', 'Grace', 'keyboard', 'input') : target === 'other' ? f('c', 'c2', 'value', 'grace@example.com', 'keyboard', 'input') : null;
    await add({ controls: [name, email], keys: ['value'], coalesce: true }, [f('c', 'c1', 'value', 'Ada', 'agent', 'imperative'), f('p', 'c1', 'value', 'wait'), op === 'u' ? f('u', 'agent') : f('s', '0'), ...(edit ? [edit] : []), f('r', 'yes')]);
  }
  for (const coalesce of [true, false]) await add({ controls: [name], keys: ['value'], coalesce }, [f('c', 'c1', 'value', 'Ada', 'agent', 'imperative'), f('p', 'c1', 'value', 'wait'), op === 'u' ? f('u', 'agent') : f('s', '0'), f('l', 'c1', 'value', 'Gr', 'keyboard', 'input'), f('r', 'yes'), f('l', 'c1', 'value', 'Grace', 'keyboard', 'input'), f('m', 'c1', 'value', 'keyboard', 'input')]);
}
await add({ controls: [wifi], keys: ['checked'], coalesce: true }, [f('c', 'c1', 'checked', 'true', 'mouse', 'item-press'), f('c', 'c1', 'checked', 'false', 'mouse', 'item-press'), f('s', '1'), f('s', '0')]);
await add({ controls: [name], keys: ['value'], coalesce: true }, [f('c', 'c1', 'value', 'Ada', 'agent', 'item-press'), f('c', 'c1', 'value', 'Grace', 'agent', 'item-press'), f('u', 'agent')]);
await add({ controls: [name, email], keys: ['value'], coalesce: true }, [f('c', 'c1', 'value', 'Ada', 'agent', 'imperative'), f('c', 'c2', 'value', 'x', 'agent', 'imperative'), f('p', 'c1', 'value', 'wait'), f('u', 'agent'), f('c', 'c1', 'value', 'Zed', 'agent', 'imperative'), f('c', 'c2', 'value', 'y', 'agent', 'imperative'), f('r', 'yes')]);
for (const answer of ['no', 'yes']) await add({ controls: [name, email], keys: ['value'], coalesce: true }, [f('c', 'c1', 'value', 'Ada', 'agent', 'imperative'), f('p', 'c1', 'value', 'wait'), f('s', '0'), f('c', 'c2', 'value', 'x', 'keyboard', 'input'), f('r', answer)]);
await add({ controls: [name, email], keys: ['value'], coalesce: true }, [f('c', 'c1', 'value', 'Ada', 'agent', 'imperative'), f('c', 'c2', 'value', 'x', 'agent', 'imperative'), f('p', 'c1', 'value', 'refuse'), f('p', 'c2', 'value', 'wait'), f('s', '0'), f('c', 'c2', 'value', 'y', 'mouse', 'input'), f('r', 'yes')]);
for (const to of ['1', '0']) await add({ controls: [name], keys: ['value'], coalesce: true }, [f('c', 'c1', 'value', 'Ada', 'agent', 'imperative'), f('c', 'c1', 'value', 'Bob', 'keyboard', 'input'), f('u', 'agent'), f('s', to), f('s', '2')]);
await add({ controls: [name, email], keys: ['value'], coalesce: true }, [f('c', 'c1', 'value', 'Ada', 'agent', 'imperative'), f('c', 'c2', 'value', 'x', 'agent', 'imperative'), f('c', 'c1', 'value', 'Bob', 'keyboard', 'input'), f('u', 'agent'), f('s', '1'), f('s', '3')]);
await add({ controls: [name, email], keys: ['value'], coalesce: true }, [f('c', 'c1', 'value', 'A', 'keyboard', 'input'), f('c', 'c2', 'value', 'X', 'keyboard', 'input'), f('c', 'c1', 'value', 'B', 'keyboard', 'input'), f('p', 'c2', 'value', 'wait'), f('u', 'keyboard'), f('c', 'c1', 'value', 'C', 'keyboard', 'input'), f('r', 'yes'), f('u', 'keyboard')]);
while (cases.length < 300) {
  const { setup, ops } = generateHistory();
  await add(setup, ops);
}

function snapshot() {
  return [...world.controls.values()].filter((c) => !c.gone).map((c) => ({ ref: c.ref, component: 'input', label: c.label, ...Object.fromEntries(Object.entries(c.values).map(([key, value]) => [key, c.secret && value !== '' ? '[redacted]' : value])), actions: c.setters.map((key) => 'set' + key[0].toUpperCase() + key.slice(1)) }));
}
const stageText = (list) => list.map((s) => `${s.ref}.${s.key}:${s.before}>${s.value}`).join(' ');
async function runStage(controls, changes, applyRefused, revertRefused) {
  world.controls = new Map(controls.map((c) => [c.ref, { ...c, values: { ...c.values }, gone: false }]));
  world.listeners = new Set();
  world.policy = new Map(applyRefused.map((key) => [key, 'refuse']));
  const staged = await stageChanges(agent, changes.map(({ ref, key, value }) => (key === '' ? { ref, value } : { ref, key, value })));
  world.policy = new Map(revertRefused.map((key) => [key, 'refuse']));
  const failed = await staged.revert();
  const again = await staged.revert();
  return [stageText(staged.applied), stageText(failed), stageText(again), valuesText()].join('|');
}
for (let k = 0; k < 150; k += 1) {
  const controls = Array.from({ length: int(1, 4) }, (_, i) => ({ ref: `c${i + 1}`, label: pick(LABELS), secret: chance(0.25), values: { value: pick(VALUES), checked: pick(['true', 'false']) }, setters: [...(chance(0.85) ? ['value'] : []), ...(chance(0.5) ? ['checked'] : [])] }));
  const changes = Array.from({ length: int(1, 5) }, () => ({ ref: chance(0.6) ? pick(controls).label : chance(0.7) ? pick(controls).ref : 'Nothing here', key: pick(['', '', 'value', 'checked', 'open']), value: pick(VALUES) }));
  const refusals = () => controls.flatMap((c) => ['value', 'checked'].filter(() => chance(0.15)).map((key) => `${c.ref}:${key}`));
  const applyRefused = refusals();
  const revertRefused = refusals();
  const controlText = controls.map((c) => [c.ref, c.label, c.secret ? '1' : '0', c.values.value, c.values.checked, c.setters.join(' ')].join(SEP.item)).join(SEP.field);
  const changeText = changes.map((c) => [c.ref, c.key, c.value].join(SEP.item)).join(SEP.field);
  cases.push(['s', controlText, changeText, applyRefused.join(' '), revertRefused.join(' '), await runStage(controls, changes, applyRefused, revertRefused)]);
}
const numbers = [0, -0, 1, 0.5, 0.125, 0.135, 1.005, 2.675, -2.5, -2.555, 1e21, 1e-7, 123456.789, 0.1 + 0.2, 99.995, -0.004];
for (const n of numbers) cases.push(['n', 'keyboard', String(n), describeEntry({ source: 'keyboard', label: 'L', value: n })]);
for (let k = 0; k < 30; k += 1) {
  const n = int(-100000, 100000) / pick([1, 7, 100, 1000, 3]);
  cases.push(['n', 'agent', String(n), describeEntry({ source: 'agent', label: 'L', value: n })]);
}
for (const list of [[], [''], ['a'], ['a', 'b'], ['', ''], ['x y', 'z']]) cases.push(['l', list.join(SEP.item), String(list.length), describeEntry({ source: 'agent', label: 'Tags', value: list })]);
for (const source of ['agent', 'keyboard', 'programmatic', '']) for (const value of ['Atlas', 'true', '']) cases.push(['e', source, value, describeEntry({ source, label: 'Project name', value })]);

const WORDS = ['Display', 'name', 'Name', 'Email', 'address', 'Billing', 'region', 'Company', 'Wi', 'Fi', 'PIN', 'e', 'mail', 'user', 'Notes', 'Ship', 'to', 'Zip', 'code', 'Save', 'quit', '50', '2fa', '名前', 'ПИН', 'Ab'];
const GLUE = [' ', ' ', ' ', '  ', '-', '/', ' & ', '_', '.', ' (', ': ', ', '];
const wordsLabel = (words) => words.map((w, k) => (k ? pick(GLUE) : '') + w).join('') + (chance(0.1) ? pick([')', '.', ' ', '?']) : '');
const recase = (w) => pick([w, w.toLowerCase(), w.toUpperCase(), w]);
function upstreamNamed(controls, name) {
  const byRef = controls.find((c) => c.ref === name);
  if (byRef) return [byRef];
  const needle = fold(name);
  const words = wordsOf(name);
  return controls.filter((c) => (c.label && fold(c.label) === needle) || (words.trim() && wordsOf(`${c.label} `).includes(words)));
}
for (let k = 0; k < 400; k += 1) {
  const controls = Array.from({ length: int(1, 5) }, (_, i) => {
    const words = Array.from({ length: int(1, 3) }, () => pick(WORDS));
    return { ref: `c${i + 1}`, words, label: wordsLabel(words) };
  });
  const c = pick(controls);
  const start = int(0, c.words.length - 1);
  const run = c.words.slice(start, start + int(1, c.words.length - start));
  const roll = int(0, 99);
  const name = roll < 10 ? c.ref : roll < 20 ? c.label : roll < 70 ? run.map(recase).join(pick([' ', ' ', '  ', '-', ' / '])) : roll < 80 ? `${run[0].slice(0, Math.max(1, run[0].length - 1))}` : roll < 90 ? `${pick(WORDS)} ${pick(WORDS)}` : pick(['nam', 'Display nam', 'name display', ' name ', 'e mail', 'EMAIL ADDRESS', 'c9', 'C1']);
  if (!/[\p{L}\p{N}]/u.test(name)) continue;
  const controlText = controls.map((one) => [one.ref, one.label, '0', '', 'false', 'value'].join(SEP.item)).join(SEP.field);
  cases.push(['w', controlText, name, upstreamNamed(controls, name).map((one) => one.ref).join(' ')]);
}

writeCorpus(mode, 'test/history-corpus/history-corpus.json', cases, 'pnpm run history:update <checkout>');
console.log(`${cases.length} cases`);
