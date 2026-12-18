import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node trigger-menu-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/trigger-menu/trigger-menu-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'trigger-menu-corpus-'));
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
    const text = readFileSync(fileURLToPath(url), 'utf8');
    const reached = url.endsWith('/trigger-menu-api.ts') ? text.replace('    internal: {', '    internal: {\n      dismissByLayer: (event: KeyboardEvent) => levels.end("escape-key", event, { dismiss: true }),') : text;
    const source = ts.transpileModule(reached, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: false } }).outputText;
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
const { findTriggerMatch, mapDismissed } = await import(pathToFileURL(join(tree, 'packages/core/src/components/trigger-menu/trigger-match.ts')).href);
const { triggerMenu } = await import(pathToFileURL(join(tree, 'packages/core/src/components/trigger-menu/trigger-menu.ts')).href);
const { fakeEditor } = await import(pathToFileURL(join(tree, 'packages/core/test/fake-editor.ts')).href);
const { kept } = await import(pathToFileURL(join(tree, 'packages/core/test/kept.ts')).href);

let seed = 20261126;
const random = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (items) => items[Math.floor(random() * items.length)];
const chance = (p) => random() < p;

const WORDS = ['hi', 'mail', 'al', 'Alice', 'bob', 'José', 'mañana', '山田', 'x.y-z_w', 'next', 'Wednesday', 'a', 'model', 'q4', 'naïve', 'Ünïcode', 'ÉCOLE', 'café'];
const GLUE = [' ', ' ', ' ', '  ', '\n', '(', '[', '{', '"', "'", '\uFFFC', '!', ',', ';', '?', '…', '—', '“', '。', '、', 'é', '-', '.', '_', '🍐', '©', '\u3000', '\u00A0', ''];
const TRIGGERS = ['@', '/', '#', '[[', ':', '+', '$', '＠', '＃', '／', '［['];
const RULE_CHARS = ['@', '/', '#', '[[', ':', '+', '$'];
function makeRules() {
  const count = 1 + Math.floor(random() * 3);
  const chars = [...new Set(['@', ...Array.from({ length: count }, () => pick(RULE_CHARS))])].slice(0, count);
  return chars.map((char) => ({ char, boundary: pick(['word', 'word', 'start', 'line', 'anywhere']), spaces: pick([false, false, true, 1, 2, 3]), maxLength: pick([50, 50, 3, 8, 20]) }));
}
function makeText() {
  let text = '';
  const parts = 1 + Math.floor(random() * 7);
  for (let k = 0; k < parts; k += 1) {
    const roll = random();
    if (roll < 0.35) text += pick(WORDS);
    else if (roll < 0.6) text += pick(GLUE);
    else text += pick(TRIGGERS) + (chance(0.7) ? pick(WORDS).slice(0, 1 + Math.floor(random() * 6)) : '');
  }
  if (chance(0.15)) text += 'x'.repeat(Math.floor(random() * 60));
  if (chance(0.6)) text += pick(GLUE.slice(0, 10)) + pick(TRIGGERS) + (chance(0.6) ? pick(WORDS).slice(0, Math.floor(random() * 7)) : '') + (chance(0.2) ? pick([' ', ' next', '  x', '!', '\n']) : '');
  else if (chance(0.4)) text += pick(TRIGGERS);
  return text;
}
const ruleText = (rules) => rules.map((rule) => [rule.char, rule.boundary, rule.spaces === true ? -1 : rule.spaces === false ? 0 : rule.spaces, rule.maxLength]);

const matches = [];
for (let k = 0; k < 1000; k += 1) {
  const rules = makeRules();
  const text = makeText();
  const offset = chance(0.8) ? 0 : 1 + Math.floor(random() * 5);
  const found = findTriggerMatch(text, offset, rules);
  matches.push([text, ruleText(rules), offset, found ? [found.rule, found.match.trigger, found.match.start, found.match.end, found.match.query] : null]);
}
const mention = { char: '@' };
const command = { char: '/', boundary: 'start' };
const EXAMPLES = [
  ...['@', '@al', 'hi @al', 'hi @José', 'hi @山田', '@mañana', '(@al', '[@al', '"@al', '￼@al', 'line\n@al', 'a.b-c_d @x.y-z_w', 'mail@al', '@ al', '@al ', '@al\n', '@a!b', 'hello', '', '@ann @bo', '＠al', 'a @', 'a@', '@al￼b'].map((text) => [text, [mention], 0]),
  ['x ／m', [{ char: '/' }], 0], ['/mod', [command], 0], [' /mod', [command], 0], ['a /mod', [command], 0],
  ['one\n/x', [{ char: '/', boundary: 'line' }], 0], ['one /x', [{ char: '/', boundary: 'line' }], 0], ['mail@al', [{ char: '@', boundary: 'anywhere' }], 0],
  ['@next wed', [{ char: '@', spaces: true }], 0], ['@next ', [{ char: '@', spaces: true }], 0], ['@a  b', [{ char: '@', spaces: true }], 0], ['@a b', [{ char: '@', spaces: 2 }], 0], ['@a b ', [{ char: '@', spaces: 2 }], 0], ['@a b c', [{ char: '@', spaces: 2 }], 0],
  ['see [[Page', [{ char: '[[' }], 0], ['x ]a', [{ char: ']' }], 0], ['x .*a', [{ char: '.*' }], 0], ['@abcd', [{ char: '@', maxLength: 3 }], 0], ['@abc', [{ char: '@', maxLength: 3 }], 0],
  [' @al', [mention], 10], ['@al', [mention], 10], ['hi /x', [mention, { char: '/' }], 0],
].map(([text, rules, offset]) => [text, rules.map((rule) => ({ boundary: 'word', spaces: false, maxLength: 50, ...rule })), offset]);
for (const [text, rules, offset] of EXAMPLES) {
  const found = findTriggerMatch(text, offset, rules);
  matches.push([text, ruleText(rules), offset, found ? [found.rule, found.match.trigger, found.match.start, found.match.end, found.match.query] : null]);
}
const dismissals = [];
for (const [from, to, inserted] of [[0, 0, 2], [0, 2, 0], [6, 6, 3], [5, 6, 0], [3, 4, 0], [2, 4, 1], [10, 12, 5]]) {
  const mapped = mapDismissed({ trigger: '@', start: 3, end: 6 }, { start: from, end: to }, inserted);
  dismissals.push(['@', 3, 6, from, to, inserted, mapped ? [mapped.start, mapped.end] : null]);
}
for (let k = 0; k < 300; k += 1) {
  const trigger = pick(['@', '/', '[[']);
  const start = Math.floor(random() * 12);
  const end = start + trigger.length + Math.floor(random() * 6);
  const from = Math.floor(random() * (end + 6));
  const to = from + (chance(0.5) ? 0 : Math.floor(random() * 4));
  const inserted = Math.floor(random() * 4);
  const mapped = mapDismissed({ trigger, start, end }, { start: from, end: to }, inserted);
  dismissals.push([trigger, start, end, from, to, inserted, mapped ? [mapped.start, mapped.end] : null]);
}
const PEOPLE = [['alice', 'Alice Smith', false], ['alan', 'Alan Turing', false], ['bob', 'Bob Jones', false], ['carol', 'Carol White', false], ['dan', 'Dan Brown', true], ['yamada', '山田太郎', false]];
const COMMANDS = [['model', 'model', false], ['clear', 'clear', false], ['search', 'search', false], ['send', 'send', true]];
const CHANNELS = [['general', 'general', false], ['random', 'random', false], ['design', 'design', false], ['dev', 'dev-ops', false]];
const CHUNKS = ['@', '@', '@', '/', '/', '#', '#', 'hi ', ' ', 'a', 'al', 'b', 'o', 'c', 'd', 'de', 'r', 's', 'e', 'x', 'z', '!', '.', '-', '\n', '山', '田', 'Al', 'mo', 'cl', ' @', '(@', 'mail@', ' #g', '\u3000@', '\u00A0@', '\u3000'];
const KEY_EVENTS = ['ArrowDown', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Enter', 'Enter', 'Tab', 'Escape', 'Escape', 'Control+ ', 'Shift+Enter', 'Alt+ArrowDown', 'Home', 'End'];
function keyOf(name, events) {
  const parts = name.split('+');
  const key = name.endsWith('+ ') ? ' ' : parts.at(-1);
  const event = { key, code: key === ' ' ? 'Space' : key, ctrlKey: parts.includes('Control'), shiftKey: parts.includes('Shift'), altKey: parts.includes('Alt'), metaKey: false, isComposing: false, keyCode: 0, defaultPrevented: false, preventDefault() { event.defaultPrevented = true; } };
  return event;
}
function runSequence() {
  const rules = [
    { char: '@', boundary: 'word', spaces: pick([false, false, true, 2]), maxLength: pick([50, 50, 6]) },
    { char: '/', boundary: 'start', spaces: false, maxLength: 50 },
    { char: '#', boundary: pick(['word', 'anywhere']), spaces: false, maxLength: 50, filter: 'startsWith' },
  ].filter(() => chance(0.85));
  if (!rules.length) rules.push({ char: '@', boundary: 'word', spaces: false, maxLength: 50 });
  const itemsOf = { '@': PEOPLE, '/': COMMANDS, '#': CHANNELS };
  const autoHighlight = chance(0.8);
  const loop = chance(0.8);
  const hasEmpty = chance(0.3);
  const editor = fakeEditor();
  let caret = 0;
  const instance = kept(triggerMenu({ id: 'menu', editor, autoHighlight, loop, triggers: rules.map((rule) => ({ ...rule, items: itemsOf[rule.char].map(([value, label, disabled]) => ({ value, label, ...(disabled ? { disabled } : {}) })) })) }));
  const api = instance.api;
  if (hasEmpty) api.internal.countEmptyPart(1);
  const state = () => instance.get();
  let prevented = '';
  const snapshot = () => [editor.text, editor.selection().end, state().open ? 1 : 0, state().query, state().highlighted ?? '', state().navigated ? 1 : 0, state().open ? api.internal.listbox.entries().map((entry) => entry.key).join(',') : '', prevented];
  const steps = [];
  const events = [];
  const count = 2 + Math.floor(random() * 7);
  for (let k = 0; k < count; k += 1) {
    const roll = random();
    prevented = '';
    if (roll < 0.45) {
      const chunk = pick(CHUNKS);
      events.push(`t:${chunk}`);
      editor.type(chunk);
      caret += chunk.length;
    } else if (roll < 0.55 && caret > 0) {
      events.push('b:');
      editor.backspace();
      caret -= 1;
    } else if (roll < 0.62) {
      const to = Math.floor(random() * (editor.text.length + 1));
      events.push(`m:${to}`);
      caret = to;
      editor.moveCaret(to);
    } else if (roll < 0.9) {
      const name = pick(KEY_EVENTS);
      events.push(`k:${name}`);
      const event = keyOf(name);
      if (name === 'Escape' && state().open) {
        event.preventDefault();
        api.internal.dismissByLayer(event);
      } else api.internal.onKeyDown(event);
      prevented = event.defaultPrevented ? '1' : '0';
    } else if (roll < 0.96 && state().open && api.internal.listbox.entries().length) {
      const key = pick(api.internal.listbox.entries()).key;
      events.push(`p:${key}`);
      const before = editor.text;
      api.internal.choose(key);
      if (editor.text !== before) caret = editor.text.length - (before.length - caret);
    } else {
      events.push('o:');
      api.close({ reason: 'outside-press' });
    }
    steps.push(snapshot());
  }
  return [ruleText(rules), [autoHighlight ? 1 : 0, loop ? 1 : 0, hasEmpty ? 1 : 0], events, steps];
}
const sequences = Array.from({ length: 400 }, runSequence);
globalThis.setTimeout = realSetTimeout;
rmSync(tree, { recursive: true, force: true });

const out = JSON.stringify({
  upstream: pins.upstream,
  findTriggerMatch: { columns: ['text', 'rules (char, boundary, spaces with -1 for any and 0 for none, maxLength)', 'offset', 'match (rule, trigger, start, end, query) or null'], rows: matches },
  mapDismissed: { columns: ['trigger', 'start', 'end', 'edit start', 'edit end', 'inserted', 'mapped (start, end) or null'], rows: dismissals },
  triggerMenu: { columns: ['rules as for findTriggerMatch, @ listing people, / commands and # channels by startsWith', 'config (autoHighlight, loop, an empty message)', 'events', 'steps'], step: ['text', 'caret', 'open', 'query', 'highlighted', 'navigated', 'shown', 'whether a key\'s default was prevented'], cases: sequences },
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, out);
else if (readFileSync(target, 'utf8') !== out) throw new Error(`${target} differs from upstream. Run trigger-menu:update with the checkout to regenerate it.`);
console.log(`${matches.length} answers of upstream's findTriggerMatch, ${dismissals.length} of its mapDismissed and ${sequences.length} event sequences answered by its trigger menu`);
