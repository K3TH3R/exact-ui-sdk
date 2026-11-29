import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('change-corpus.mjs');
const { pins, src, done } = upstreamTree('change', checkout);
const listeners = {};
const timers = [];
globalThis.document = { addEventListener: (type, listener) => { listeners[type] = listener; } };
globalThis.window = { addEventListener: (type, listener) => { listeners[`window ${type}`] = listener; } };
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (run) => { timers.push(run); return timers.length; };
const { isDismissal, resolveSource, withSource } = await import(src('foundation/kernel/details.ts'));
const { isFocusFromKeyboard, sourceOf } = await import(src('foundation/kernel/modality.ts'));
const { readFileSync } = await import('node:fs');
const vocabulary = [...readFileSync(src('foundation/kernel/details.ts').replace('file://', ''), 'utf8').matchAll(/^ {2}"?([a-z-]+)"?: /gm)].map((match) => match[1]);
done();

const SOURCES = ['', 'mouse', 'touch', 'pen', 'keyboard', 'virtual', 'programmatic'];
const CAUSES = ['', 'keyboard', 'mouse', 'touch', 'pen', 'virtual', 'programmatic', 'agent'];
const reasons = [...new Set([...vocabulary, 'validation', 'delete-press', ''])];
const sources = [];
for (const reason of reasons) {
  for (const eventSource of SOURCES) {
    for (const cause of CAUSES) {
      sources.push([reason, eventSource, cause, withSource(cause === '' ? undefined : cause, () => resolveSource(reason, eventSource === '' ? undefined : () => eventSource))]);
    }
  }
}

const dismissals = [...new Set([...reasons, 'trigger-press', 'close-press', 'item-press', 'imperative', 'action', 'Escape-Key', 'escape', ' swipe', 'swipe ', 'outside-press-x'])].map((reason) => [reason, isDismissal(reason)]);

sourceOf();
await new Promise((resolve) => realTimeout(resolve));
const flush = () => { while (timers.length) timers.shift()(); };
const node = (name) => ({ name, contains: (other) => other === node.made[name] });
node.made = {};
node.made.b = node('b');
node.made.t = node('t');
const button = node.made.b;
const field = node.made.t;
const key = (type, key, target, mods = {}) => listeners[type]({ type, key, target, isTrusted: true, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods });
const pointer = (target, pointerType) => listeners.pointerdown({ type: 'pointerdown', target, pointerType, isTrusted: true, width: pointerType === 'touch' ? 20 : 1, height: pointerType === 'touch' ? 20 : 1, pressure: 0.5, detail: 0 });
const click = (detail) => sourceOf({ type: 'click', target: button, detail, isTrusted: true, button: 0 });
const MODS = { '': {}, s: { shiftKey: true }, c: { ctrlKey: true }, a: { altKey: true }, m: { metaKey: true } };
const KEYS = ['a', 'Tab', 'ArrowDown', 'Escape', 'Shift', 'Meta', 'Control', 'Alt', 'Enter', ' '];

function gesture(step) {
  const [kind, name = '', mods = ''] = step.split('.');
  let pressed = '';
  if (kind === 'p') {
    pointer(button, name);
    flush();
    pressed = click(1);
  } else if (kind === 'o') pointer(field, name);
  else if (kind === 'e') {
    key('keydown', 'Enter', button);
    pressed = click(0);
    flush();
    key('keyup', 'Enter', button);
  } else if (kind === 's') {
    key('keydown', ' ', button);
    flush();
    key('keyup', ' ', button);
    pressed = click(0);
  } else if (kind === 'k' || kind === 'j') {
    const target = kind === 'k' ? field : button;
    const named = name === 'Space' ? ' ' : name;
    key('keydown', named, target, MODS[mods]);
    flush();
    key('keyup', named, target, MODS[mods]);
  } else if (kind === 'v') pressed = click(0);
  else if (kind === 'w') listeners['window blur']({ target: globalThis.window });
  flush();
  return `${pressed === '' ? '-' : pressed}:${sourceOf()}:${isFocusFromKeyboard() ? 1 : 0}`;
}

const { pick, chance, int } = seeded(20261203);
const runs = [];
const seen = new Set();
const reset = () => { pointer(field, 'mouse'); flush(); };
const add = (steps) => {
  const text = steps.join('~');
  if (seen.has(text)) return;
  seen.add(text);
  reset();
  runs.push([text, steps.map(gesture).join('~')]);
};
add(['k.Tab.', 'e']);
add(['p.mouse', 'p.touch', 'p.pen']);
add(['v']);
add(['k.Tab.', 'w', 'v']);
add(['k.a.c', 's', 'k.Shift.']);
add(['o.touch', 'k.Tab.a', 'v']);
while (runs.length < 400) {
  const steps = [];
  for (let n = int(1, 8); n > 0; n -= 1) {
    const roll = int(0, 99);
    if (roll < 20) steps.push(`p.${pick(['mouse', 'mouse', 'touch', 'pen'])}`);
    else if (roll < 28) steps.push(`o.${pick(['mouse', 'touch', 'pen'])}`);
    else if (roll < 40) steps.push('e');
    else if (roll < 50) steps.push('s');
    else if (roll < 75) steps.push(`k.${pick(KEYS).replace(' ', 'Space')}.${chance(0.6) ? '' : pick(['s', 'c', 'a', 'm'])}`);
    else if (roll < 82) steps.push(`j.${pick(['a', 'Tab', 'ArrowDown', 'Shift', 'Meta'])}.${chance(0.6) ? '' : pick(['s', 'c', 'a', 'm'])}`);
    else if (roll < 94) steps.push('v');
    else steps.push('w');
  }
  add(steps);
}

writeCorpus(mode, 'test/change/change-corpus.json', { upstream: pins.upstream, sourceColumns: ['reason', 'event source', 'cause', 'source'], sources, dismissalColumns: ['reason', 'isDismissal'], dismissals, runColumns: ['gestures', 'press source:sourceOf():isFocusFromKeyboard after each'], runs }, 'change:update');
console.log(`${sources.length} change sources answered by upstream's resolveSource, ${dismissals.length} reasons by its isDismissal, and ${runs.length} input sequences by its sourceOf and isFocusFromKeyboard`);
