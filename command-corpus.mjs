import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node command-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = import.meta.dirname;
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/command/command-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'command-corpus-'));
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

const noop = () => {};
globalThis.document = { addEventListener: noop, removeEventListener: noop, activeElement: null };
globalThis.window = { addEventListener: noop, removeEventListener: noop };
globalThis.getComputedStyle = () => ({ direction: 'ltr' });
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = () => 0;
globalThis.clearTimeout = noop;

const src = (path) => pathToFileURL(join(tree, 'packages/core/src', path)).href;
const { command } = await import(src('components/command/command.ts'));
const { fuzzyScore } = await import(src('foundation/text/fuzzy.ts'));
const { matchRanges, matchSegments, setMatchLocale } = await import(src('foundation/text/match.ts'));
setMatchLocale('en-US');

let seed = 20261125;
const random = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (items) => items[Math.floor(random() * items.length)];
const chance = (p) => random() < p;
const shuffled = (items) => { const out = [...items]; for (let k = out.length - 1; k > 0; k -= 1) { const j = Math.floor(random() * (k + 1)); [out[k], out[j]] = [out[j], out[k]]; } return out; };

const LABELS = ['Calendar', 'Calculator', 'Search Emoji', 'Profile', 'Billing', 'Settings', 'Change theme', 'Git push', 'Git pull', 'Grep', 'New file', 'New folder', 'Open recent', 'Quick setup', 'Assets', 'Show emoji teams', 'Set', 'Copy link', 'Close tab', 'Zoom in', 'Zoom out', 'git-commit', 'user_settings', 'docs/intro.md', 'Re: Billing', 'Item 10', 'Item 2', 'mail@alice', '#general channel', 'issue#42 fix', '  Indented item', 'Open the recent documents folder in a new window', 'Export the selected rows as comma separated values'];
const KEYWORDS = { 'Search Emoji': ['smiley'], Billing: ['invoice', 'payment'], 'Zoom in': ['magnify'], Profile: ['account'], 'Copy link': ['url', 'share link'] };
const SUBPAGE = ['Light', 'Dark', 'System', 'Small', 'Large', 'Default'];

function longScattered(text) {
  const letters = [...text].map((char, at) => [char, at]).filter(([char]) => char !== ' ');
  const count = Math.min(letters.length, 17 + Math.floor(random() * 16));
  const kept = new Set(shuffled(letters.map(([, at]) => at)).slice(0, count));
  return [...text].filter((char, at) => kept.has(at)).join('');
}

function matchRows() {
  const rows = [];
  const texts = [...LABELS, ...Object.values(KEYWORDS).flat(), '  Leading space', 'set setup settings', 'a.b-c_d', 'emoji teams'];
  const queryFor = (text) => {
    const roll = random();
    const lower = text.toLowerCase();
    if (roll < 0.15) return text.slice(0, 1 + Math.floor(random() * 4));
    if (roll < 0.3) { const at = Math.floor(random() * Math.max(1, lower.length - 2)); return lower.slice(at, at + 1 + Math.floor(random() * 4)); }
    if (roll < 0.5) return [...lower].filter(() => chance(0.35)).join('').slice(0, 6) || lower[0];
    if (roll < 0.58) return lower.split(/[ \-_/.]/).map((word) => word.slice(0, 1 + Math.floor(random() * 2))).join(chance(0.5) ? ' ' : '');
    if (roll < 0.66) return text.toUpperCase().slice(0, 3);
    if (roll < 0.72) return pick(['', ' ', 'xyz', 'zz', 'rac', 'gp', 'git ps', 'set', 'sem', '  se ', 'e', 'teams']);
    if (roll < 0.8) return pick(texts).toLowerCase().slice(0, 4);
    if (roll < 0.88 && lower.replaceAll(' ', '').length > 17) return longScattered(lower);
    return [...lower].reverse().join('').slice(0, 3);
  };
  for (let k = 0; k < 400; k += 1) {
    const text = pick(texts);
    const query = queryFor(text);
    const modeName = pick(['fuzzy', 'fuzzy', 'contains', 'startsWith']);
    const ranges = matchRanges(text, query, modeName);
    rows.push([text, query, modeName, fuzzyScore(text, query), ranges.map(({ start, end }) => [start, end]), matchSegments(text, ranges).map(({ text: piece, match }) => [piece, match])]);
  }
  const long = texts.filter((text) => text.replaceAll(' ', '').length > 32);
  for (let k = 0; k < 60; k += 1) {
    const text = pick(long);
    const query = k % 10 === 0 ? [...text.toLowerCase()].filter((char) => char !== ' ').slice(0, 32).join('') : longScattered(text.toLowerCase());
    const modeName = pick(['fuzzy', 'fuzzy', 'contains']);
    const ranges = matchRanges(text, query, modeName);
    rows.push([text, query, modeName, fuzzyScore(text, query), ranges.map(({ start, end }) => [start, end]), matchSegments(text, ranges).map(({ text: piece, match }) => [piece, match])]);
  }
  const leading = ['\u00a0', '\u2003', '\u3000', '\ufeff', '\u200b', '\u000b', '\u000c', '\u0001', '\u0008', ' \u00a0', '\u00a0 ', '   '].map((space) => `${space}Archive`);
  const greek = ['ΩΣ', 'ΟΔΟΣ ΚΑΛΗ', 'Οδος', 'ΣΑΣ'];
  for (const [text, query] of [...leading.flatMap((text) => [[text, 'arc'], [text, 'archive']]), ['ΩΣ', 'ωσ'], ['ΩΣ', 'ΩΣ'], ['ΟΔΟΣ ΚΑΛΗ', 'οσ κ'], ['ΟΔΟΣ ΚΑΛΗ', 'οδοσ'], ['Οδος', 'οδοσ'], ['ΣΑΣ', 'σασ'], ...greek.map((text) => [text, 'ς'])]) {
    for (const modeName of ['fuzzy', 'contains', 'startsWith']) {
      const ranges = matchRanges(text, query, modeName);
      rows.push([text, query, modeName, fuzzyScore(text, query), ranges.map(({ start, end }) => [start, end]), matchSegments(text, ranges).map(({ text: piece, match }) => [piece, match])]);
    }
  }
  return rows;
}

const slug = (label) => label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
function makeData() {
  const labels = shuffled(LABELS).slice(0, 4 + Math.floor(random() * 10));
  const sections = [];
  let groupCount = 0;
  let left = [...labels];
  while (left.length) {
    const size = 1 + Math.floor(random() * 4);
    const chunk = left.slice(0, size);
    left = left.slice(size);
    const grouped = sections.some((section) => section.group === '') || chance(0.6);
    sections.push({ group: grouped ? `g${(groupCount += 1)}` : '', items: chunk });
  }
  const flat = [];
  const data = [];
  let pageCount = 0;
  sections.forEach((section, at) => {
    if (at > 0) data.push({ type: 'separator' });
    const entries = section.items.map((label) => {
      const item = { value: slug(label), label };
      if (chance(0.12)) item.disabled = true;
      if (KEYWORDS[label] && chance(0.7)) item.keywords = KEYWORDS[label];
      flat.push({ value: item.value, label, keywords: item.keywords ?? [], disabled: !!item.disabled, group: section.group, page: '' });
      if (!item.disabled && pageCount < 2 && chance(0.15)) {
        pageCount += 1;
        const children = shuffled(SUBPAGE).slice(0, 2 + Math.floor(random() * 3)).map((child) => ({ value: `${item.value}-${slug(child)}`, label: child }));
        if (chance(0.2)) children[children.length - 1].disabled = true;
        item.items = children;
        for (const child of children) flat.push({ value: child.value, label: child.label, keywords: [], disabled: !!child.disabled, group: '', page: item.value });
      }
      return item;
    });
    if (section.group) data.push({ type: 'group', label: section.group.toUpperCase(), items: entries });
    else data.push(...entries);
  });
  return { data, flat };
}

const nextText = (query, flat) => {
  if (chance(0.08)) { const long = flat.map((item) => item.label.toLowerCase()).filter((label) => label.replaceAll(' ', '').length > 17); if (long.length) return longScattered(pick(long)); }
  const roll = random();
  const label = pick(flat).label;
  if (roll < 0.12) return '';
  if (roll < 0.24 && query) return query.slice(0, -1);
  if (roll < 0.4) return label.slice(0, 1 + Math.floor(random() * 3)).toLowerCase();
  if (roll < 0.55) return [...label.toLowerCase()].filter(() => chance(0.4)).join('').slice(0, 4) || 'e';
  if (roll < 0.62) return pick(['zz', ' ', 'se', 'SE', 'set', 'em', 'git', 'a', 'in']);
  if (roll < 0.7) return label;
  return query + pick([...'aeinorst']);
};
const KEYS = ['ArrowDown', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Meta+ArrowDown', 'Meta+ArrowUp', 'Alt+ArrowUp', 'Enter', 'Enter', 'Escape', 'Escape', 'Backspace'];
function keyEvent(name, value) {
  const parts = name.split('+');
  const key = parts.at(-1);
  const event = { key, target: { value }, metaKey: parts.includes('Meta'), ctrlKey: false, altKey: parts.includes('Alt'), shiftKey: false, defaultPrevented: false, type: 'keydown', preventDefault() { event.defaultPrevented = true; } };
  return event;
}
function clickEvent() {
  const event = { type: 'click', defaultPrevented: false, preventDefault() { event.defaultPrevented = true; } };
  return event;
}
const shape = (visible) => (visible ?? []).map((entry) => (entry.type === 'separator' ? '|' : entry.type === 'group' ? `[${entry.label}:${entry.items.map((child) => (typeof child === 'string' ? child : child.value)).join(',')}]` : entry.value)).join(' ');

function runCase() {
  const { data, flat } = makeData();
  const filter = pick(['fuzzy', 'fuzzy', 'contains', 'startsWith', false]);
  const autoHighlight = chance(0.8);
  const loop = chance(0.75);
  const calls = [];
  const instance = command({
    id: 'c', items: data, filter, autoHighlight, loop,
    onAction: (value) => { calls.push(`a:${value}`); },
    onValueChange: (value) => { calls.push(`v:${value ?? ''}`); },
    onQueryChange: (query) => { calls.push(`q:${query}`); },
    onPagesChange: (pages) => { calls.push(`p:${pages.join(',')}`); },
  });
  const api = instance.api;
  const visible = () => shape(api.internal.listbox.visibleData()?.list);
  let prevented = '';
  const snapshot = () => [api.getValue() ?? '', api.getQuery(), api.getPages().join(','), visible(), calls.splice(0), prevented];
  const steps = [snapshot()];
  const events = [];
  const count = 2 + Math.floor(random() * 7);
  for (let k = 0; k < count; k += 1) {
    const roll = random();
    const shown = api.internal.listbox.entries().map((entry) => entry.key);
    prevented = '';
    if (roll < 0.4) {
      const text = nextText(api.getQuery(), flat);
      events.push(`t:${text}`);
      api.internal.typed({ value: text });
    } else if (roll < 0.85 || !shown.length) {
      const name = pick(KEYS);
      events.push(`k:${name}`);
      const event = keyEvent(name, api.getQuery());
      api.internal.onInputKeyDown(event);
      prevented = event.defaultPrevented ? '1' : '0';
    } else {
      const key = pick(shown);
      events.push(`p:${key}`);
      api.internal.press(key, clickEvent());
    }
    steps.push(snapshot());
  }
  const config = [filter === false ? 'none' : filter, autoHighlight ? '1' : '0', loop ? '1' : '0'].join(',');
  const items = flat.map((item) => [item.value, item.label, item.keywords.join('+'), item.disabled ? '1' : '0', item.group, item.page]);
  return [items, config, events, steps];
}

const cases = Array.from({ length: 400 }, runCase);
const rows = matchRows();
globalThis.setTimeout = realSetTimeout;
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({
  upstream: pins.upstream,
  match: { columns: ['text', 'query', 'mode', 'fuzzyScore', 'matchRanges', 'matchSegments'], rows },
  command: { columns: ['items (value, label, keywords joined by +, disabled, group, page)', 'config (filter,autoHighlight,loop)', 'events', 'steps'], step: ['highlighted', 'query', 'pages', 'shown', 'calls', 'whether a key\'s default was prevented'], cases },
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run command:update with the checkout to regenerate it.`);
console.log(`${rows.length} answers of upstream's fuzzyScore, matchRanges and matchSegments, and ${cases.length} event sequences answered by its command`);
