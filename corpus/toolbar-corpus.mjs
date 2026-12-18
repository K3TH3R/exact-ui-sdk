import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [mode, checkout] = process.argv.slice(2);
if (!['--check', '--write'].includes(mode) || !checkout) {
  throw new Error('Usage: node toolbar-corpus.mjs --check|--write <local vercel-labs/ui checkout>');
}
const dir = dirname(import.meta.dirname);
const pins = JSON.parse(readFileSync(join(dir, 'compatibility.json'), 'utf8'));
const target = join(dir, 'test/toolbar/toolbar-corpus.json');
const ts = createRequire(join(dir, 'package.json'))('typescript');
const tree = mkdtempSync(join(tmpdir(), 'toolbar-corpus-'));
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
const { toolbar } = await import(pathToFileURL(join(tree, 'packages/core/src/components/toolbar/toolbar.ts')).href);
const { toggle, toggleGroup } = await import(pathToFileURL(join(tree, 'packages/core/src/components/toggle/toggle.ts')).href);
const { attrs, bind, press } = await import(pathToFileURL(join(tree, 'packages/core/src/foundation/kernel/part.ts')).href);

let seed = 20261125;
const random = () => { seed = (seed * 48271) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (items) => items[Math.floor(random() * items.length)];
const chance = (p) => random() < p;
const flag = (value) => (value ? '1' : '0');
const KEYS = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'];
const WORDS = ['', 'ab', 'Draft'];

function generate() {
  const items = [];
  const groups = [];
  let n = 0;
  const single = (kind, group) => {
    n += 1;
    const disabled = kind !== 'link' && chance(0.15);
    return { value: `${kind[0]}${n}`, kind, disabled, focusable: kind === 'toggle' || kind === 'link' ? chance(0.5) : !disabled || chance(0.6), pressed: kind === 'toggle' && chance(0.3), group, text: kind === 'input' ? pick(WORDS) : '' };
  };
  const units = 2 + Math.floor(random() * 5);
  for (let u = 0; u < units; u += 1) {
    const roll = random();
    if (roll < 0.25) items.push(single('button', ''));
    else if (roll < 0.4) items.push(single('toggle', ''));
    else if (roll < 0.52) items.push(single('input', ''));
    else if (roll < 0.56) items.push(single('link', ''));
    else if (roll < 0.6 && items.length && items.at(-1).kind !== 'separator') { n += 1; items.push({ value: `s${n}`, kind: 'separator', disabled: false, focusable: false, pressed: false, group: '', text: '' }); }
    else if (roll < 0.8) {
      const group = { value: `g${groups.length + 1}`, disabled: chance(0.25), toggles: 'none', deselectable: true };
      groups.push(group);
      const count = 1 + Math.floor(random() * 3);
      for (let k = 0; k < count; k += 1) items.push(single(pick(['button', 'button', 'toggle', 'input', 'link']), group.value));
    } else {
      const multiple = chance(0.5);
      const group = { value: `g${groups.length + 1}`, disabled: chance(0.12), toggles: multiple ? 'multiple' : 'single', deselectable: chance(0.7) };
      groups.push(group);
      const count = 2 + Math.floor(random() * 2);
      let any = false;
      for (let k = 0; k < count; k += 1) {
        const item = single('toggle', group.value);
        item.pressed = multiple ? item.pressed : !any && item.pressed;
        any ||= item.pressed;
        items.push(item);
      }
    }
  }
  if (!items.some((item) => item.kind !== 'separator')) items.push(single('button', ''));
  const config = { vertical: chance(0.3), rtl: false, loop: chance(0.75), disabled: chance(0.06), refuse: chance(0.12) };
  config.rtl = !config.vertical && chance(0.3);
  const roving = items.filter((item) => item.kind !== 'separator');
  const events = [];
  let inside = false;
  const length = 2 + Math.floor(random() * 8);
  while (events.length < length) {
    const roll = random();
    if ((!inside && roll < 0.55) || (inside && roll < 0.06)) {
      events.push('tab');
      inside = true;
    } else if (inside && roll < 0.72) {
      const key = chance(0.15) ? pick([' ', 'Enter']) : pick(KEYS);
      const mods = key === ' ' || key === 'Enter' ? '' : chance(0.1) ? pick(['S', 'A', 'C']) : '';
      events.push(`k/${key === ' ' ? 'Space' : key}/${mods}`);
    } else if (inside && roll < 0.8) {
      events.push(`sel/${pick([0, 1, 2, 5])}/${pick([0, 1, 2, 5])}`);
    } else if (roll < 0.94) {
      events.push(`p/${pick(roving).value}`);
      inside = true;
    } else {
      events.push('leave');
      inside = false;
    }
  }
  return { items, groups, config, events };
}

globalThis.KeyboardEvent = class {};

async function run({ items, groups, config, events }) {
  const stand = new Stand(config.rtl);
  const state = { pressed: Object.fromEntries(items.map((item) => [item.value, item.pressed])) };
  let asked;
  const groupOf = (value) => groups.find((group) => group.value === value);
  const bar = toolbar({ id: 't', orientation: config.vertical ? 'vertical' : 'horizontal', loop: config.loop, disabled: config.disabled });
  const toggleGroups = new Map();
  const valueOf = (group) => items.filter((item) => item.group === group && state.pressed[item.value]).map((item) => item.value);
  const groupOptions = (group) => ({ id: group.value, value: valueOf(group.value), multiple: group.toggles === 'multiple', deselectable: group.deselectable, disabled: group.disabled, onValueChange: (next) => { asked = `g:${group.value}:${next.join('+')}`; }, toolbar: () => bar.api.internal.scopeIn(false) });
  for (const group of groups.filter((g) => g.toggles !== 'none')) toggleGroups.set(group.value, toggleGroup(groupOptions(group)));
  const parts = [];
  for (const item of items) {
    if (item.kind === 'separator') continue;
    const group = groupOf(item.group);
    const groupDisabled = Boolean(group && group.toggles === 'none' && group.disabled);
    if (item.kind === 'toggle') {
      const owner = toggleGroups.get(item.group);
      const options = () => ({ id: item.value, value: item.value, disabled: item.disabled, ...(owner ? { group: () => owner.api } : { pressed: state.pressed[item.value], onPressedChange: (next) => { asked = `t:${item.value}:${next ? '1' : '0'}`; } }), toolbar: () => bar.api.internal.scopeIn(groupDisabled) });
      const instance = toggle(options());
      const el = stand.element('BUTTON');
      bind(instance.part('root'), el);
      parts.push({ item, el, kind: 'toggle', instance, options, tabindex: () => attrs(instance.part('root')).tabindex, pressedNow: () => attrs(instance.part('root'))['aria-pressed'] === 'true' });
    } else {
      const slot = item.kind;
      const props = slot === 'link' ? { id: item.value, groupDisabled } : { id: item.value, disabled: item.disabled, focusableWhenDisabled: item.focusable, groupDisabled };
      const el = slot === 'input' ? stand.input(item.text) : stand.element(slot === 'link' ? 'A' : 'BUTTON');
      bind(bar.part(slot, props), el);
      el.addEventListener('click', () => { asked = `${slot === 'link' ? 'l' : 'b'}:${item.value}`; });
      parts.push({ item, el, kind: slot, tabindex: () => attrs(bar.part(slot, props)).tabindex, pressedNow: () => false });
    }
  }
  await page.flush();
  const dispatch = (el, type, event) => {
    let stopped = false;
    event.stopImmediatePropagation = () => { stopped = true; };
    event.stopPropagation = () => { stopped = true; };
    for (const listener of [...(el.listeners[type] ?? [])]) {
      if (stopped) break;
      listener(event);
    }
    return stopped;
  };
  const focusedPart = () => parts.find(({ el }) => el === stand.doc.activeElement);
  const endCaret = (part) => { if (part?.kind === 'input') part.el.setSelectionRange(part.el.value.length, part.el.value.length); };
  const steps = [];
  for (const event of events) {
    const [kind, name, mods = ''] = event.split('/');
    asked = undefined;
    let prevented = false;
    let skipped = false;
    if (kind === 'tab') {
      const stop = parts.find((part) => part.tabindex() === '0');
      stop?.el.focus();
      endCaret(stop);
    } else if (kind === 'leave') {
      stand.outside.focus();
    } else if (kind === 'sel') {
      const part = focusedPart();
      if (part?.kind === 'input') part.el.setSelectionRange(Math.min(Number(name), Number(mods), part.el.value.length), Math.min(Number(mods), part.el.value.length));
      else skipped = true;
    } else if (kind === 'p') {
      const part = parts.find(({ item }) => item.value === name);
      const usable = part.tabindex() !== undefined;
      if (usable) part.el.focus();
      else if (part.kind !== 'input') { const was = stand.doc.activeElement; stand.doc.activeElement = null; was?.dispatch('blur'); }
      if (part.kind === 'input') endCaret(usable ? part : null);
      else if (usable && part.kind === 'toggle') press(part.instance.part('root'))();
      else if (usable) dispatch(part.el, 'click', { type: 'click', preventDefault() {} });
    } else {
      const part = focusedPart();
      const key = name === 'Space' ? ' ' : name;
      if (!part || (part.kind === 'input' && (key === ' ' || key === 'Enter'))) skipped = true;
      else {
        const keyboard = Object.assign(new KeyboardEvent(), stand.key(key, mods), { target: part.el });
        const stopped = dispatch(part.el, 'keydown', keyboard);
        if (!stopped && part.kind === 'toggle') part.instance.api.internal.keydown(keyboard, part.el);
        if (!stopped) bar.api.internal.keydown(keyboard);
        prevented = keyboard.defaultPrevented;
        if (!prevented && (key === 'Enter' || (key === ' ' && part.kind !== 'link'))) {
          if (part.kind === 'toggle') press(part.instance.part('root'))();
          else dispatch(part.el, 'click', { type: 'click', preventDefault() {} });
        }
        if (!prevented && stand.doc.activeElement === part.el) endCaret(part);
      }
    }
    await page.flush();
    const reported = asked ?? '-';
    if (asked !== undefined && !config.refuse) {
      const [what, key, next] = asked.split(':');
      if (what === 't') state.pressed[key] = next === '1';
      if (what === 'g') for (const item of items.filter((i) => i.group === key)) state.pressed[item.value] = next.split('+').includes(item.value);
      for (const group of groups.filter((g) => g.toggles !== 'none')) toggleGroups.get(group.value).setOptions(groupOptions(group));
      for (const part of parts.filter((p) => p.kind === 'toggle')) part.instance.setOptions(part.options());
      await page.flush();
    }
    const focused = focusedPart()?.item.value ?? '';
    const stop = parts.filter((part) => part.tabindex() === '0').map(({ item }) => item.value).join('+');
    const pressedNow = parts.filter((part) => part.pressedNow()).map(({ item }) => item.value).join('+');
    const caret = focusedPart()?.kind === 'input' ? `${focusedPart().el.selectionStart}-${focusedPart().el.selectionEnd}` : '';
    steps.push(skipped ? 'x' : [reported, focused, stop, pressedNow, flag(prevented), caret].join('/'));
  }
  return steps.join(',');
}

const itemText = (item) => [item.value, item.kind, flag(item.disabled), flag(item.focusable), flag(item.pressed), item.group, item.text].join(':');
const groupText = (group) => [group.value, flag(group.disabled), group.toggles, flag(group.deselectable)].join(':');
const cases = [];
const seen = new Set();
while (cases.length < 300) {
  const generated = generate();
  const row = [
    generated.items.map(itemText).join('|'),
    generated.groups.map(groupText).join('|'),
    ['vertical', 'rtl', 'loop', 'disabled', 'refuse'].map((name) => flag(generated.config[name])).join(''),
    generated.events.join(','),
  ];
  const key = row.join(';');
  if (seen.has(key)) continue;
  seen.add(key);
  row.push(await run(generated));
  cases.push(row);
}
delete globalThis.KeyboardEvent;
page.restore();
rmSync(tree, { recursive: true, force: true });

const text = JSON.stringify({
  upstream: pins.upstream,
  columns: ['items', 'groups', 'config', 'events', 'steps'],
  item: ['value', 'kind', 'disabled', 'focusableWhenDisabled', 'pressed', 'group', 'text'],
  group: ['value', 'disabled', 'toggles', 'deselectable'],
  config: ['vertical', 'rtl', 'loop', 'disabled', 'refuse'],
  step: ['reported (b: a button pressed, l: a link followed, t: a toggle and its new state, g: a toggle group and its new value)', 'focused', 'stop', 'pressed', 'prevented', 'caret of a focused field'],
  cases,
}, null, 1) + '\n';
if (mode === '--write') writeFileSync(target, text);
else if (readFileSync(target, 'utf8') !== text) throw new Error(`${target} differs from upstream. Run toolbar:update with the checkout to regenerate it.`);
console.log(`${cases.length} event sequences on generated toolbars, answered by upstream's toolbar, toggles and toggle groups`);
