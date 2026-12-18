import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node combobox-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const targets = { combobox: join(dir, 'test/combobox/combobox-corpus.json'), autocomplete: join(dir, 'test/autocomplete/autocomplete-corpus.json') };
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'combobox-corpus-'));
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

let timers = [];
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn) => { timers.push(fn); return timers.length; };
globalThis.clearTimeout = () => {};
const noop = () => {};
globalThis.document = { addEventListener: noop, removeEventListener: noop, activeElement: null };
globalThis.window = { addEventListener: noop, removeEventListener: noop };
globalThis.getComputedStyle = () => ({ direction: 'ltr' });

const { combobox } = await import(pathToFileURL(join(tree, 'packages/core/src/components/combobox/combobox.ts')).href);
const { autocomplete } = await import(pathToFileURL(join(tree, 'packages/core/src/components/autocomplete/autocomplete.ts')).href);
const flush = async () => { for (let k = 0; k < 6; k += 1) await new Promise((resolve) => queueMicrotask(resolve)); };

const LABELS = ['Argentina', 'Australia', 'Austria', 'Belgium', 'Brazil', 'Canada', 'Chile', 'Denmark', 'France', 'Germany', 'Greece', 'India', 'Japan', 'New Zealand', 'Peru', 'Spain', 'Apple', 'Apricot', 'Banana', 'Blueberry', 'Mango'];
const KEYWORDS = { Germany: ['deutschland'], Greece: ['hellas'], 'New Zealand': ['nz', 'aotearoa'], Blueberry: ['bilberry'], Spain: ['espana'] };
let seed = 20261123;
const random = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (items) => items[Math.floor(random() * items.length)];
const chance = (p) => random() < p;
const shuffled = (items) => { const out = [...items]; for (let k = out.length - 1; k > 0; k -= 1) { const j = Math.floor(random() * (k + 1)); [out[k], out[j]] = [out[j], out[k]]; } return out; };
const flag = (value) => (value ? '1' : '0');
const itemsText = (items) => items.map((item) => `${item.value}:${item.label}:${flag(item.disabled)}:${item.keywords.join('+')}`).join('|');
const makeItems = () => {
  const count = 3 + Math.floor(random() * 18);
  const labels = shuffled(LABELS).slice(0, count);
  if (chance(0.5)) labels.sort();
  return labels.map((label) => ({ value: label.toLowerCase().replaceAll(' ', '-'), label, disabled: chance(0.15), keywords: chance(0.7) ? KEYWORDS[label] ?? [] : [] }));
};
const nextText = (query, items) => {
  const roll = random();
  if (roll < 0.12) return '';
  if (roll < 0.24 && query) return query.slice(0, -1);
  if (roll < 0.34) return pick(items).label.slice(0, 1 + Math.floor(random() * 3)).toLowerCase();
  if (roll < 0.4) return pick(items).label;
  if (roll < 0.45) return pick(['zz', ' ', 'an', 'AN', 'deu', 'nz', 'ia ']);
  const candidates = items.map((item) => item.label).filter((label) => label.toLowerCase().includes(query.toLowerCase()) && label.length > query.length);
  const label = candidates.length && chance(0.8) ? pick(candidates) : pick(items).label;
  const at = label.toLowerCase().indexOf(query.toLowerCase());
  const next = at >= 0 && query ? label[at + query.length] : pick([...'aeinrst']);
  return query + (next ?? 'a');
};

async function runCombobox(row) {
  const { items, config, start } = row;
  timers = [];
  let value = config.multiple ? [...start] : start[0] ?? null;
  let asked;
  let calls = [];
  const options = () => ({
    id: 'c', items, value, multiple: config.multiple, filter: config.filter, loop: config.loop, keepQuery: config.keepQuery,
    ...(config.auto === 'none' ? {} : { autoHighlight: config.auto === 'typing' ? true : config.auto }),
    ...(config.max ? { maxSelected: config.max } : {}),
    onValueChange: (next, details) => { calls.push(`v:${listOf(next).join('+')}`); if (config.refuse && !config.multiple) details.cancel(); else if (!config.refuse) asked = next; },
    onQueryChange: (next) => { if (!(config.refuse && !config.multiple)) calls.push(`q:${next}`); },
    onOpenChange: (open) => { calls.push(`o:${open ? 1 : 0}`); },
  });
  const instance = combobox(options());
  const api = instance.api;
  await flush();
  const steps = [];
  const events = [];
  const state = () => instance.get();
  const visible = () => api.internal.listbox.entries().map((entry) => entry.key);
  const length = 2 + Math.floor(random() * 9);
  const listed = row.events;
  for (let step = 0; listed ? step < listed.length : step < length; step += 1) {
    const open = state().open;
    let event = listed?.[step];
    if (!event) {
      const roll = random();
      const shown = open ? visible() : [];
      if (roll < 0.34) event = `t/${nextText(state().query, items)}`;
      else if (roll < 0.62) event = `k/${pick(['ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'Enter', 'Enter', 'Escape', 'Tab', 'PageDown', 'PageUp', 'Backspace', 'ArrowDown', 'ArrowUp'])}/${chance(0.08) ? pick(['A', 'M']) : ''}`;
      else if (roll < 0.74 && shown.length) event = `p/${pick(shown)}`;
      else if (roll < 0.8 && shown.length) event = `h/${pick(shown)}`;
      else if (roll < 0.86) event = 'o';
      else if (roll < 0.9) event = 'c';
      else if (roll < 0.95) event = 'g';
      else if (roll < 0.98) event = 'n';
      else if (config.multiple && listOf(value).length) event = `x/${pick(listOf(value))}`;
      else event = 'n';
    }
    events.push(event);
    asked = undefined;
    calls = [];
    const [kind, ...rest] = event.split('/');
    if (kind === 't') api.internal.typed(rest.join('/'));
    else if (kind === 'k') {
      const [key, mods = ''] = rest;
      const keyboard = { key, altKey: mods.includes('A'), metaKey: mods.includes('M'), ctrlKey: false, shiftKey: false, target: { value: state().query, selectionStart: state().query.length, selectionEnd: state().query.length }, preventDefault() {} };
      api.internal.onInputKeyDown(keyboard);
      if (key === 'Escape' && open && state().open) api.internal.hide({ reason: 'escape-key' });
    } else if (kind === 'p') api.internal.choose(rest[0]);
    else if (kind === 'h') api.internal.hover(rest[0], { pointerType: 'mouse' });
    else if (kind === 'o') { if (state().open) api.internal.hide({ reason: 'focus-out' }); }
    else if (kind === 'c') api.clear({ reason: 'clear-press' });
    else if (kind === 'g') { if (state().open) api.internal.hide({ reason: 'trigger-press' }); else api.internal.show({ reason: 'trigger-press' }); }
    else if (kind === 'n') { if (!state().open) api.internal.show({ reason: 'trigger-press' }); }
    else if (kind === 'x') api.internal.remove(rest[0]);
    await flush();
    if (!open && state().open) api.internal.initialFocus();
    await flush();
    const reported = asked === undefined ? '-' : listOf(asked).join('+');
    if (asked !== undefined) {
      value = asked;
      instance.setOptions(options());
      await flush();
    }
    const now = state();
    steps.push([reported, now.query, flag(now.open), now.open ? now.highlighted ?? '' : '', now.open ? visible().join('+') : '', calls.join(' ')].join('/'));
  }
  instance.destroy?.();
  return { events, steps: steps.join(',') };
}

function listOf(value) { return Array.isArray(value) ? value : value === null || value === undefined ? [] : [value]; }

async function runAutocomplete(row) {
  const { items, config, start } = row;
  let asked;
  let submitted;
  const options = () => ({
    id: 'a', items, defaultValue: start, filter: config.filter, loop: config.loop, autoHighlight: config.auto, inlineComplete: config.inline, openOnFocus: config.openOnFocus, submitOnSelect: config.submitOnSelect,
    onValueChange: (next) => { asked = next; },
    onSubmit: (next) => { submitted = next; },
  });
  const instance = autocomplete(options());
  const api = instance.api;
  await flush();
  const steps = [];
  const events = [];
  const state = () => instance.get();
  const visible = () => api.internal.listbox.entries().map((entry) => entry.key);
  const length = 2 + Math.floor(random() * 9);
  const listed = row.events;
  for (let step = 0; listed ? step < listed.length : step < length; step += 1) {
    const open = state().open;
    let event = listed?.[step];
    if (!event) {
      const roll = random();
      const shown = open ? visible() : [];
      if (roll < 0.36) {
        const text = nextText(state().query, items);
        event = `t/${text}/${text.length < state().value.length ? 'deleteContentBackward' : 'insertText'}`;
      } else if (roll < 0.66) event = `k/${pick(['ArrowDown', 'ArrowDown', 'ArrowUp', 'Enter', 'Enter', 'Escape', 'Tab', 'PageDown', 'ArrowRight', 'End', 'ArrowDown', 'ArrowUp'])}/${chance(0.08) ? pick(['A', 'M', 'S']) : ''}`;
      else if (roll < 0.78 && shown.length) event = `p/${pick(shown)}`;
      else if (roll < 0.84 && shown.some((key) => !items.find((item) => item.value === key)?.disabled)) event = `h/${pick(shown.filter((key) => !items.find((item) => item.value === key)?.disabled))}`;
      else if (roll < 0.89) event = 'o';
      else if (roll < 0.92) event = 'c';
      else if (roll < 0.95) event = 'g';
      else if (roll < 0.98) event = 'f';
      else event = 'n';
    }
    events.push(event);
    asked = undefined;
    submitted = undefined;
    let selection = '-';
    const [kind, ...rest] = event.split('/');
    if (kind === 't') {
      const [text, inputType] = rest;
      const input = { value: text, selectionStart: text.length, selectionEnd: text.length, setSelectionRange(a, b) { input.selectionStart = a; input.selectionEnd = b; selection = `${a}-${b}`; } };
      api.internal.typed(input, { inputType });
    } else if (kind === 'k') {
      const [key, mods = ''] = rest;
      const keyboard = { key, altKey: mods.includes('A'), metaKey: mods.includes('M'), ctrlKey: false, shiftKey: mods.includes('S'), defaultPrevented: false, preventDefault() { keyboard.defaultPrevented = true; } };
      api.internal.onInputKeyDown(keyboard);
      if (key === 'Escape' && open && state().open) api.internal.hide({ reason: 'escape-key' });
    } else if (kind === 'p') api.internal.press(rest[0]);
    else if (kind === 'h') api.internal.hover(rest[0], { pointerType: 'mouse' });
    else if (kind === 'o') { if (state().open) api.internal.hide({ reason: 'focus-out' }); }
    else if (kind === 'c') { if (state().value !== '') api.clear({ reason: 'clear-press' }); }
    else if (kind === 'g') { if (state().open) api.internal.hide({ reason: 'trigger-press' }); else api.internal.show({ reason: 'trigger-press' }); }
    else if (kind === 'f') { if (config.openOnFocus && !state().open) api.internal.show({ reason: 'trigger-focus' }); }
    else if (kind === 'n') { if (config.openOnFocus && !state().open) api.internal.show({ reason: 'trigger-press' }); }
    await flush();
    if (!open && state().open) api.internal.initialFocus();
    await flush();
    const reported = asked === undefined ? '-' : asked;
    const now = state();
    steps.push([reported, now.query, now.value, selection, flag(now.open), now.open ? now.highlighted ?? '' : '', submitted === undefined ? '-' : submitted, now.open ? visible().join('+') : ''].join('/'));
  }
  instance.destroy?.();
  return { events, steps: steps.join(',') };
}

const comboboxConfig = (c) => `${flag(c.multiple)}${flag(c.filter === 'startsWith')}${flag(c.loop)}${flag(c.keepQuery)}${flag(c.refuse)}${c.auto[0]}${c.max}`;
const autocompleteConfig = (c) => `${flag(c.filter === 'startsWith')}${flag(c.loop)}${flag(c.auto)}${flag(c.inline)}${flag(c.openOnFocus)}${flag(c.submitOnSelect)}`;

const corpora = { combobox: [], autocomplete: [] };
const seen = new Set();
while (corpora.combobox.length < 500) {
  const items = makeItems();
  const multiple = chance(0.4);
  const config = { multiple, filter: chance(0.25) ? 'startsWith' : 'contains', loop: chance(0.8), keepQuery: multiple && chance(0.25), refuse: chance(0.12), auto: pick(['none', 'none', 'typing', 'always', 'selected']), max: multiple && chance(0.2) ? 1 + Math.floor(random() * 2) : 0 };
  const enabled = items.filter((item) => !item.disabled);
  const start = multiple ? shuffled(enabled).filter(() => chance(0.25)).map((item) => item.value) : chance(0.4) && enabled.length ? [pick(enabled).value] : [];
  const { events, steps } = await runCombobox({ items, config, start });
  const row = [itemsText(items), comboboxConfig(config), start.join('+'), events.join(','), steps];
  const key = row.slice(0, 4).join(';');
  if (seen.has(key)) continue;
  seen.add(key);
  corpora.combobox.push(row);
}
while (corpora.autocomplete.length < 400) {
  const items = makeItems();
  const config = { filter: chance(0.25) ? 'startsWith' : 'contains', loop: chance(0.8), auto: chance(0.35), inline: chance(0.35), openOnFocus: chance(0.25), submitOnSelect: chance(0.2) };
  const start = chance(0.25) ? pick(items).label.slice(0, 2) : '';
  const { events, steps } = await runAutocomplete({ items, config, start });
  const row = [itemsText(items), autocompleteConfig(config), start, events.join(','), steps];
  const key = row.slice(0, 4).join(';');
  if (seen.has(key)) continue;
  seen.add(key);
  corpora.autocomplete.push(row);
}
globalThis.setTimeout = realSetTimeout;
rmSync(tree, { recursive: true, force: true });

const texts = {
  combobox: JSON.stringify({
    upstream: pins.upstream,
    columns: ['options', 'config', 'value', 'events', 'steps'],
    config: ['multiple', 'startsWith', 'loop', 'keepQuery', 'refuse', 'autoHighlight (n, t, a or s)', 'maxSelected'],
    step: ['reported', 'query', 'open', 'highlighted', 'shown', 'calls'],
    cases: corpora.combobox,
  }, null, 1) + '\n',
  autocomplete: JSON.stringify({
    upstream: pins.upstream,
    columns: ['options', 'config', 'value', 'events', 'steps'],
    config: ['startsWith', 'loop', 'autoHighlight', 'inlineComplete', 'openOnFocus', 'submitOnSelect'],
    step: ['reported', 'query', 'value', 'selection', 'open', 'highlighted', 'submitted', 'shown'],
    cases: corpora.autocomplete,
  }, null, 1) + '\n',
};
for (const [name, text] of Object.entries(texts)) {
  if (mode === '--write') writeFileSync(targets[name], text);
  else if (readFileSync(targets[name], 'utf8') !== text) throw new Error(`${targets[name]} differs from upstream. Run combobox:update with the checkout to regenerate it.`);
}
console.log(`${corpora.combobox.length} event sequences answered by upstream's combobox and ${corpora.autocomplete.length} by its autocomplete`);
