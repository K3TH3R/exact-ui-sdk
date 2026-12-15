import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('tree-reorder-corpus.mjs');
const { pins, src, done } = upstreamTree('tree-reorder', checkout);
class FakeNode {}
class FakeElement extends FakeNode {}
class FakeHTMLElement extends FakeElement {}
globalThis.window = { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout };
globalThis.document = {};
globalThis.Node = FakeNode;
globalThis.Element = FakeElement;
globalThis.HTMLElement = FakeHTMLElement;
globalThis.getComputedStyle = (el) => ({ direction: el.dir ?? 'ltr' });
const { setAnnouncer } = await import(src('foundation/platform/announce.ts'));
const { createTreeReorder } = await import(src('foundation/drag-and-drop/tree-reorder.ts'));
done();

const { pick, chance, int } = seeded(20261212);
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
const outline = (rows) => rows.map((r) => `${r.key}:${r.depth}`).join(',');
const parse = (text) => (text === '' ? [] : text.split(',').map((part) => { const [key, depth] = part.split(':'); return { key, depth: Number(depth) }; }));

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

function treeOf(store, maxDepth, refuse, sets) {
  return createTreeReorder({ store, onDestroy() {} }, {
    key: 'rows', draft: 'moving',
    set: (value, details) => answer(store, sets, refuse, { rows: value }, `${outline(value)}/${details.reason}/${details.key}/${details.parent ?? '-'}/${details.index}`),
    maxDepth: () => (maxDepth < 0 ? Infinity : maxDepth),
    disabled: (key) => key === 'b',
    label: (key) => `Row ${key}`,
    indent: () => 24,
  });
}

function rowElement(doc, rtl, shownRows, key) {
  const el = new FakeHTMLElement();
  Object.assign(el, {
    key, dir: rtl ? 'rtl' : 'ltr', ownerDocument: doc, isConnected: true, style: { setProperty() {}, removeProperty() {} },
    contains: () => false, querySelectorAll: () => [], focus() {}, setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => false,
    getBoundingClientRect: () => { const top = shownRows().findIndex((r) => r.key === key) * 20; return { left: 0, top, right: 200, bottom: top + 20, width: 200, height: 20 }; },
  });
  return el;
}

function run(start, hidden, maxDepth, rtl, refuse, ops) {
  const doc = fakeDocument();
  const store = createStore({ rows: start, moving: null });
  const sets = [];
  const tree = treeOf(store, maxDepth, refuse, sets);
  const shownRows = () => tree.rows(store.get()).filter((r) => !hidden.includes(r.key));
  const els = new Map();
  const bindKey = (key) => { if (els.has(key) || hidden.includes(key)) return; const el = rowElement(doc, rtl, shownRows, key); els.set(key, el); tree.bind(el, key); };
  start.forEach((r) => bindKey(r.key));
  const steps = {
    ...sharedSteps(tree, els, doc),
    l: (args) => tree.place(Number(args[0]), Number(args[1])),
    v: (args) => tree.move(args[0], args[1] === '-' ? null : args[1], Number(args[2])),
    o: (args) => { const rows = parse(args.join(':')); rows.forEach((r) => bindKey(r.key)); store.set({ rows }); },
  };
  const line = () => { const draft = store.get().moving; return `${outline(tree.rows(store.get()))}|${draft ? draft.keys.join(',') : '-'}|${sets.join(';')}|${heard.slice(-1).join('/')}`; };
  return play(ops, steps, doc, sets, line);
}

const KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
const NAMES = ['Space', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab', 'Escape', 'x'];
function randomOutline(keys) {
  let depth = 0;
  return keys.map((key, i) => { depth = i === 0 ? 0 : int(0, depth + 1); return { key, depth }; });
}
const cases = [];
while (cases.length < 700) {
  const start = randomOutline(KEYS.slice(0, int(2, 10)));
  const hidden = chance(0.25) ? start.filter((r, i) => r.depth > 0 && i > 0 && chance(0.3)).map((r) => r.key) : [];
  const maxDepth = chance(0.3) ? int(0, 2) : -1;
  const rtl = chance(0.25);
  const refuse = chance(0.08);
  const ops = [];
  let rows = start;
  let held = '';
  let pressed = false;
  for (let n = int(3, 10); n > 0; n -= 1) {
    const any = () => (chance(0.92) && rows.length ? pick(rows).key : 'z');
    if (pressed && chance(0.85)) {
      const end = pick(['pm', 'pm', 'pm', 'pm', 'pm', 'pu', 'pu', 'pc', 'pe']);
      ops.push(end === 'pm' || end === 'pu' ? `${end}:${int(-60, 120)},${int(-10, rows.length * 20 + 10)}` : end);
      if (end !== 'pm') pressed = false;
      continue;
    }
    const roll = pick(['k', 'k', 'k', 'k', 'k', 'g', 'l', 'd', 'c', 'v', 'o', 'p', 'p']);
    if (roll === 'k') {
      const seen = rows.filter((r) => !hidden.includes(r.key));
      if (!held || hidden.includes(held) || !rows.some((r) => r.key === held)) held = seen.length ? pick(seen).key : 'a';
      ops.push(`k:${held}:${pick(NAMES)}:${chance(0.08) ? 1 : 0}`);
      if (chance(0.2)) held = '';
    } else if (roll === 'g') { held = any(); ops.push(`g:${held}`); }
    else if (roll === 'l') ops.push(`l:${int(-1, rows.length + 1)}:${int(-1, 4)}`);
    else if (roll === 'd') ops.push('d');
    else if (roll === 'c') ops.push('c');
    else if (roll === 'v') ops.push(`v:${any()}:${chance(0.2) ? '-' : any()}:${int(-1, 4)}`);
    else if (roll === 'o') {
      const kind = pick(['remove', 'add', 'swap']);
      if (kind === 'remove' && rows.length > 1) {
        const at = int(0, rows.length - 1);
        let end = at + 1;
        while (end < rows.length && rows[end].depth > rows[at].depth) end += 1;
        rows = [...rows.slice(0, at), ...rows.slice(end)];
        if (rows.length && rows[0].depth > 0) rows = rows.map((r, i) => (i === 0 ? { key: r.key, depth: 0 } : r));
      } else if (kind === 'add') {
        const key = ['k', 'm', 'n'].find((k) => !rows.some((r) => r.key === k)) ?? 'k';
        rows = rows.some((r) => r.key === key) ? rows : [...rows, { key, depth: 0 }];
      } else {
        rows = [...rows].reverse().map((r) => ({ key: r.key, depth: 0 }));
      }
      ops.push(`o:${outline(rows)}`);
    } else {
      const shownAt = rows.filter((r) => !hidden.includes(r.key));
      const key = any();
      const at = Math.max(0, shownAt.findIndex((r) => r.key === key));
      ops.push(`p:${key}:${int(5, 60)},${at * 20 + int(2, 18)}`);
      pressed = true;
    }
  }
  cases.push([outline(start), hidden.join(','), String(maxDepth), rtl ? '1' : '0', refuse ? '1' : '0', ops.join(' '), run(start, hidden, maxDepth, rtl, refuse, ops).join(' ~ ')]);
}

for (const ops of [['g:c', 'l:2:0', 'o:c:0,a:0,d:0'], ['k:c:Space:0', 'k:c:ArrowDown:0', 'o:c:0,a:0,d:0', 'k:c:Space:0'], ['p:c:30,50', 'pm:30,56', 'o:c:0,a:0,d:0', 'pu:30,56']]) {
  const start = parse('a:0,d:0,c:0');
  cases.push([outline(start), '', '-1', '0', '0', ops.join(' '), run(start, [], -1, false, false, ops).join(' ~ ')]);
}

writeCorpus(mode, 'test/tree-reorder/tree-reorder-corpus.json', { upstream: pins.upstream, columns: ['rows key:depth', 'rows not on screen', 'maxDepth, -1 for none', 'right to left', 'refuse changes', 'steps: k:row:key:modified, g:row grab, l:slot:depth place, d drop, c cancel, v:row:before:depth move, o:rows the owner sets, p:row:x,y press, pm:x,y move, pu:x,y lift, pc pointercancel, pe Escape; b cannot be picked up, indent 24', 'after each step: rows|moving keys|changes asked rows/reason/key/parent/index|the announcement the live region reads: the step\'s last, since upstream\'s announce replaces a text still waiting at the same priority'], cases }, 'tree-reorder:update');
console.log(`${cases.length} tree reorder sessions, answered by upstream's createTreeReorder`);
