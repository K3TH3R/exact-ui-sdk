import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('reorder-corpus.mjs');
const { pins, src, done } = upstreamTree('reorder', checkout);
class FakeNode {}
class FakeElement extends FakeNode {}
class FakeHTMLElement extends FakeElement {}
globalThis.window = { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout };
globalThis.document = {};
globalThis.Node = FakeNode;
globalThis.Element = FakeElement;
globalThis.HTMLElement = FakeHTMLElement;
globalThis.getComputedStyle = (el) => ({ direction: el.dir ?? 'ltr' });
let layoutVersion = 0;
globalThis.MutationObserver = class { constructor() { this.seen = layoutVersion; } observe() {} disconnect() {} takeRecords() { const moved = this.seen !== layoutVersion; this.seen = layoutVersion; return moved ? [{}] : []; } };
const { setAnnouncer } = await import(src('foundation/platform/announce.ts'));
const { createReorder } = await import(src('foundation/drag-and-drop/reorder.ts'));
done();

const { pick, chance, int } = seeded(20261211);
const heard = [];
setAnnouncer((text) => heard.push(text));

function fakeDocument() {
  const listeners = new Map();
  const frames = [];
  return {
    activeElement: null,
    defaultView: { requestAnimationFrame: (f) => { frames.push(f); return frames.length; }, cancelAnimationFrame: () => {}, setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} },
    pointerLockElement: null,
    addEventListener: (type, listener) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(listener); },
    removeEventListener: (type, listener) => listeners.get(type)?.delete(listener),
    dispatch: (type, event) => { for (const listener of [...(listeners.get(type) ?? [])]) listener(event); while (frames.length) frames.shift()(); },
    flush: () => { while (frames.length) frames.shift()(); },
  };
}

function createStore(initial) {
  let state = initial;
  const subscribers = new Set();
  return {
    get: () => state,
    set: (patch) => { state = { ...state, ...patch }; for (const s of [...subscribers]) s(false); },
    subscribe: (s) => { subscribers.add(s); return () => subscribers.delete(s); },
  };
}

const pointer = (x, y, extra = {}) => ({ clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, movementX: 0, movementY: 0, defaultPrevented: false, preventDefault() {}, stopPropagation() {}, ...extra });

function rectOf(layout, index, count) {
  const { orientation, rtl, columns } = layout;
  if (orientation === 'vertical') return { left: 0, top: index * 40, right: 100, bottom: index * 40 + 40, width: 100, height: 40 };
  if (orientation === 'horizontal') {
    const left = rtl ? (count - 1 - index) * 100 : index * 100;
    return { left, top: 0, right: left + 100, bottom: 40, width: 100, height: 40 };
  }
  const col = index % columns;
  const left = rtl ? (columns - 1 - col) * 100 : col * 100;
  const top = Math.floor(index / columns) * 40;
  return { left, top, right: left + 100, bottom: top + 40, width: 100, height: 40 };
}

function answer(store, sets, refuse, patch, text) {
  sets.push(text);
  if (refuse) return false;
  store.set(patch);
  return true;
}

const at = (text) => text.split(',').map(Number);

function sharedSteps(target, els, doc) {
  return {
    k: (args) => target.keydown({ key: args[1] === 'Space' ? ' ' : args[1], altKey: false, ctrlKey: args[2] === '1', metaKey: false, defaultPrevented: false, target: els.get(args[0]) ?? null, preventDefault() {}, stopPropagation() {} }, args[0]),
    g: (args) => target.grab(args[0]),
    d: () => target.drop(),
    c: () => target.cancel(),
    p: (args) => { const [x, y] = at(args[1]); target.pointerdown(pointer(x, y), args[0]); },
    pm: (args) => { const [x, y] = at(args[0]); doc.dispatch('pointermove', pointer(x, y, { button: -1 })); },
    pu: (args) => { const [x, y] = at(args[0]); doc.dispatch('pointerup', pointer(x, y, { buttons: 0 })); },
    pc: () => doc.dispatch('pointercancel', pointer(0, 0, { buttons: 0, button: -1 })),
    pe: () => doc.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {} }),
  };
}

function play(ops, steps, doc, sets, line) {
  return ops.map((step) => {
    heard.length = 0;
    sets.length = 0;
    const [kind, ...args] = step.split(':');
    steps[kind](args);
    doc.flush();
    return line();
  });
}

function reorderOf(store, layout, group, disabled, refuse, sets) {
  return createReorder({ store, onDestroy() {} }, {
    slot: 'item', key: 'value', draft: 'moving',
    set: (value, details) => answer(store, sets, refuse, { value }, `${value.join(',')}/${details.reason}`),
    orientation: () => layout.orientation,
    disabled: (item) => disabled.includes(item.key),
    group: (key) => (group.includes(key) ? group : [key]),
    label: (key) => `Item ${key}`,
  });
}

function itemElement(doc, layout, shown, key) {
  const el = new FakeHTMLElement();
  const index = () => shown().indexOf(key);
  Object.assign(el, {
    key, dir: layout.rtl ? 'rtl' : 'ltr', ownerDocument: doc, style: { setProperty() {}, removeProperty() {} },
    contains: () => false, querySelectorAll: () => [], focus() {}, setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => false,
    compareDocumentPosition: (other) => (shown().indexOf(other.key) > index() ? 4 : 2),
    getBoundingClientRect: () => rectOf(layout, index(), shown().length),
  });
  Object.defineProperty(el, 'isConnected', { get: () => shown().includes(key) });
  Object.defineProperty(el, 'offsetLeft', { get: () => rectOf(layout, index(), shown().length).left });
  Object.defineProperty(el, 'offsetTop', { get: () => rectOf(layout, index(), shown().length).top });
  return el;
}

function run(start, layout, group, disabled, refuse, ops) {
  const doc = fakeDocument();
  const store = createStore({ value: start, moving: null });
  const sets = [];
  const reorder = reorderOf(store, layout, group, disabled, refuse, sets);
  const shown = () => reorder.order(store.get());
  let laidOut = start.join(',');
  store.subscribe(() => { const now = shown().join(','); if (now !== laidOut) { laidOut = now; layoutVersion += 1; } });
  const els = new Map();
  const bindKey = (key) => { if (els.has(key)) return; const el = itemElement(doc, layout, shown, key); els.set(key, el); reorder.bind(el, { key, props: {} }); };
  start.forEach(bindKey);
  const steps = {
    ...sharedSteps(reorder, els, doc),
    t: (args) => reorder.moveTo(Number(args[0])),
    v: (args) => reorder.move(args[0], Number(args[1])),
    o: (args) => { const value = args[0] === '' ? [] : args[0].split(','); value.forEach(bindKey); store.set({ value }); },
  };
  const line = () => { const draft = store.get().moving; return `${shown().join(',')}|${draft ? draft.keys.join(',') : '-'}|${sets.join(';')}|${heard.slice(-1).join('/')}`; };
  return play(ops, steps, doc, sets, line);
}

const KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const NAMES = ['Space', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab', 'Escape', 'x'];
const cases = [];
while (cases.length < 800) {
  const start = KEYS.slice(0, int(2, 8));
  const orientation = pick(['vertical', 'vertical', 'horizontal', 'grid']);
  const layout = { orientation, rtl: orientation !== 'vertical' && chance(0.4), columns: int(2, 4) };
  const group = chance(0.35) ? start.filter(() => chance(0.4)) : [];
  const disabled = chance(0.25) ? start.filter(() => chance(0.2)) : [];
  const refuse = chance(0.08);
  const ops = [];
  let value = start;
  let held = '';
  let pressed = false;
  for (let n = int(3, 10); n > 0; n -= 1) {
    const roll = pick(['k', 'k', 'k', 'k', 'k', 'g', 't', 'd', 'c', 'v', 'o', 'p', 'p']);
    const any = () => (chance(0.9) && value.length ? pick(value) : 'z');
    if (pressed && chance(0.85)) {
      const at = rectOf(layout, int(-1, value.length), value.length);
      const x = at.left + int(-10, 110);
      const y = at.top + int(-10, 50);
      const end = pick(['pm', 'pm', 'pm', 'pm', 'pm', 'pu', 'pu', 'pc', 'pe']);
      ops.push(end === 'pm' || end === 'pu' ? `${end}:${x},${y}` : end);
      if (end !== 'pm') pressed = false;
      continue;
    }
    if (roll === 'k') {
      if (!held) held = any();
      ops.push(`k:${held}:${pick(NAMES)}:${chance(0.08) ? 1 : 0}`);
      if (chance(0.2)) held = '';
    } else if (roll === 'g') { held = any(); ops.push(`g:${held}`); }
    else if (roll === 't') ops.push(`t:${int(-1, value.length + 1)}`);
    else if (roll === 'd') ops.push('d');
    else if (roll === 'c') ops.push('c');
    else if (roll === 'v') ops.push(`v:${any()}:${int(-1, value.length + 1)}`);
    else if (roll === 'o') {
      const kinds = pick(['shuffle', 'remove', 'add', 'reverse']);
      if (kinds === 'shuffle') { value = [...value]; for (let i = value.length - 1; i > 0; i -= 1) { const j = int(0, i); [value[i], value[j]] = [value[j], value[i]]; } }
      else if (kinds === 'remove') value = value.filter(() => chance(0.8));
      else if (kinds === 'add') value = [...value, pick(['i', 'j', 'k'].filter((k) => !value.includes(k)).concat(['i']))].filter((k, i, all) => all.indexOf(k) === i);
      else value = [...value].reverse();
      ops.push(`o:${value.join(',')}`);
    } else {
      const key = any();
      const at = rectOf(layout, Math.max(0, value.indexOf(key)), value.length);
      ops.push(`p:${key}:${at.left + int(5, 95)},${at.top + int(5, 35)}`);
      pressed = true;
    }
  }
  cases.push([start.join(','), orientation, layout.rtl ? '1' : '0', String(layout.columns), group.join(','), disabled.join(','), refuse ? '1' : '0', ops.join(' '), run(start, layout, group, disabled, refuse, ops).join(' ~ ')]);
}

for (const ops of [['g:c', 't:2', 'o:x,a,b,c'], ['k:c:Space:0', 'k:c:ArrowDown:0', 'o:c,a,b', 'k:c:Space:0'], ['p:c:50,100', 'pm:50,110', 'o:x,a,b,c', 'pu:50,110']]) {
  const layout = { orientation: 'vertical', rtl: false, columns: 2 };
  cases.push(['a,b,c', 'vertical', '0', '2', '', '', '0', ops.join(' '), run(['a', 'b', 'c'], layout, [], [], false, ops).join(' ~ ')]);
}

writeCorpus(mode, 'test/reorder/reorder-corpus.json', { upstream: pins.upstream, columns: ['value', 'orientation', 'right to left', 'columns of a grid', 'the group', 'disabled', 'refuse changes', 'steps: k:item:key:modified, g:item grab, t:index moveTo, d drop, c cancel, v:item:index move, o:value the owner sets, p:item:x,y press, pm:x,y move, pu:x,y lift, pc pointercancel, pe Escape', 'after each step: shown order|moving keys|changes asked value/reason|the announcement the live region reads: the step\'s last, since upstream\'s announce replaces a text still waiting at the same priority'], cases }, 'reorder:update');
console.log(`${cases.length} reorder sessions, answered by upstream's createReorder`);
