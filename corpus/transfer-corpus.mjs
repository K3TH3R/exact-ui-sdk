import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('transfer-corpus.mjs');
const { pins, src, done } = upstreamTree('transfer', checkout);
class FakeNode {}
class FakeElement extends FakeNode {}
class FakeHTMLElement extends FakeElement {}
globalThis.window = { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout };
globalThis.document = { elementsFromPoint: () => [] };
globalThis.Node = FakeNode;
globalThis.Element = FakeElement;
globalThis.HTMLElement = FakeHTMLElement;
globalThis.getComputedStyle = (el) => ({ direction: el.dir ?? 'ltr', overflowX: 'visible', overflowY: 'visible', getPropertyValue: () => '' });
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};
const { setAnnouncer } = await import(src('foundation/platform/announce.ts'));
const { createTransfer } = await import(src('foundation/drag-and-drop/transfer.ts'));
done();

const { pick, chance, int } = seeded(20261214);
const heard = [];
setAnnouncer((text) => heard.push(text));

function fakeDocument() {
  const listeners = new Map();
  const frames = [];
  return {
    activeElement: null,
    body: { append() {} },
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
const text = (lists) => Object.entries(lists).map(([k, v]) => `${k}=${v.join(',')}`).join(';');
const parse = (t) => Object.fromEntries(t.split(';').map((part) => { const [k, v] = part.split('='); return [k, v === '' ? [] : v.split(',')]; }));

function makeElement(doc, rtl, rect) {
  const el = new FakeHTMLElement();
  Object.assign(el, {
    dir: rtl ? 'rtl' : 'ltr', ownerDocument: doc, isConnected: true, style: { setProperty() {}, removeProperty() {} },
    contains: () => false, querySelectorAll: () => [], focus() {}, setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => false,
    getBoundingClientRect: rect, removeAttribute() {}, setAttribute() {},
    cloneNode() { return makeElement(doc, rtl, rect); }, matches: () => false, remove() {},
  });
  return el;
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

function transferOf(store, limit, refuse, sets) {
  return createTransfer({ store, onDestroy() {} }, {
    key: 'lists', draft: 'moving',
    set: (value, details) => answer(store, sets, refuse, { lists: value }, `${text(value)}/${details.reason}/${details.key}/${details.from}/${details.to}/${details.index}`),
    accepts: (key, list) => limit < 0 || (store.get().lists[list] ?? []).filter((k) => k !== key).length < limit,
    disabled: (key) => key === 'b',
    label: (key) => `Card ${key}`,
    listLabel: (list) => `List ${list}`,
    createAutoScroll: false,
  });
}

function cardRect(transfer, store, listLeft, key) {
  const lists = transfer.lists(store.get());
  const name = Object.keys(lists).find((n) => lists[n].includes(key));
  if (name === undefined) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  const top = 10 + lists[name].indexOf(key) * 40;
  return { left: listLeft(name), top, right: listLeft(name) + 100, bottom: top + 30, width: 100, height: 30 };
}

function run(start, limit, rtl, refuse, ops) {
  const doc = fakeDocument();
  globalThis.document.body = doc.body;
  const store = createStore({ lists: start, moving: null });
  const sets = [];
  const names = Object.keys(start);
  const transfer = transferOf(store, limit, refuse, sets);
  const listLeft = (name) => (rtl ? (names.length - 1 - names.indexOf(name)) * 120 : names.indexOf(name) * 120);
  for (const name of names) transfer.bindList(makeElement(doc, rtl, () => ({ left: listLeft(name), top: 0, right: listLeft(name) + 100, bottom: 300, width: 100, height: 300 })), name);
  const els = new Map();
  const bindItem = (key) => { if (els.has(key)) return; const el = makeElement(doc, rtl, () => cardRect(transfer, store, listLeft, key)); els.set(key, el); transfer.bindItem(el, key); };
  Object.values(start).flat().forEach(bindItem);
  const steps = {
    ...sharedSteps(transfer, els, doc),
    t: (args) => transfer.moveTo(args[0], Number(args[1])),
    v: (args) => transfer.move(args[0], args[1], Number(args[2])),
    o: (args) => { const lists = parse(args.join(':')); Object.values(lists).flat().forEach(bindItem); store.set({ lists }); },
  };
  const line = () => { const draft = store.get().moving; return `${text(transfer.lists(store.get()))}|${draft ? `${draft.key}@${draft.from}` : '-'}|${sets.join(';')}|${heard.slice(-1).join('/')}`; };
  return play(ops, steps, doc, sets, line);
}

const NAMES = ['todo', 'doing', 'done', 'later'];
const KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const KEYNAMES = ['Space', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab', 'Escape', 'x'];
const cases = [];
while (cases.length < 700) {
  const names = NAMES.slice(0, int(2, 4));
  const keys = KEYS.slice(0, int(1, 8));
  const start = Object.fromEntries(names.map((n) => [n, []]));
  for (const k of keys) start[pick(names)].push(k);
  const limit = chance(0.35) ? int(1, 3) : -1;
  const rtl = chance(0.25);
  const refuse = chance(0.08);
  const ops = [];
  let lists = start;
  let held = '';
  let pressed = false;
  const all = () => Object.values(lists).flat();
  for (let n = int(3, 10); n > 0; n -= 1) {
    const any = () => (chance(0.92) && all().length ? pick(all()) : 'z');
    if (pressed && chance(0.85)) {
      const end = pick(['pm', 'pm', 'pm', 'pm', 'pm', 'pu', 'pu', 'pc', 'pe']);
      ops.push(end === 'pm' || end === 'pu' ? `${end}:${int(-30, names.length * 120 + 10)},${int(-10, 320)}` : end);
      if (end !== 'pm') pressed = false;
      continue;
    }
    const roll = pick(['k', 'k', 'k', 'k', 'k', 'g', 't', 'd', 'c', 'v', 'o', 'p', 'p']);
    if (roll === 'k') {
      if (!held || !all().includes(held)) held = any();
      ops.push(`k:${held}:${pick(KEYNAMES)}:${chance(0.08) ? 1 : 0}`);
      if (chance(0.2)) held = '';
    } else if (roll === 'g') { held = any(); ops.push(`g:${held}`); }
    else if (roll === 't') ops.push(`t:${pick(names)}:${int(-1, 4)}`);
    else if (roll === 'd') ops.push('d');
    else if (roll === 'c') ops.push('c');
    else if (roll === 'v') ops.push(`v:${any()}:${pick(names)}:${int(-1, 4)}`);
    else if (roll === 'o') {
      const kind = pick(['remove', 'add', 'move']);
      lists = Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, [...v]]));
      if (kind === 'remove' && all().length) { const k = pick(all()); for (const n of names) lists[n] = lists[n].filter((x) => x !== k); }
      else if (kind === 'add') { const k = ['i', 'j', 'k'].find((x) => !all().includes(x)); if (k) lists[pick(names)].push(k); }
      else if (all().length) { const k = pick(all()); for (const n of names) lists[n] = lists[n].filter((x) => x !== k); lists[pick(names)].unshift(k); }
      ops.push(`o:${text(lists)}`);
    } else {
      const key = any();
      const name = names.find((n) => lists[n].includes(key)) ?? names[0];
      const left = rtl ? (names.length - 1 - names.indexOf(name)) * 120 : names.indexOf(name) * 120;
      ops.push(`p:${key}:${left + int(5, 95)},${10 + Math.max(0, lists[name].indexOf(key)) * 40 + int(2, 28)}`);
      pressed = true;
    }
  }
  cases.push([text(start), String(limit), rtl ? '1' : '0', refuse ? '1' : '0', ops.join(' '), run(start, limit, rtl, refuse, ops).join(' ~ ')]);
}

const NEW_LIST = [
  ['todo=a,c;doing=d', -1, false, false, ['v:a:archive:0', 'k:c:Space:0', 'k:c:ArrowRight:0', 'k:c:ArrowRight:0', 'k:c:Space:0']],
  ['todo=a,c;doing=d', 1, false, false, ['v:c:later:5', 'v:a:later:0', 'k:a:Enter:0', 'k:a:ArrowRight:0', 'k:a:ArrowRight:0', 'k:a:Escape:0']],
  ['todo=a;doing=b', -1, false, true, ['v:a:archive:0', 'v:b:archive:3']],
  ['todo=a,c;doing=d', -1, true, false, ['v:a:archive:2', 'k:c:Space:0', 'k:c:ArrowLeft:0', 'k:c:ArrowLeft:0', 'k:c:Enter:0']],
  ['todo=a;doing=', 2, false, false, ['v:z:archive:0', 'v:a:archive:0', 'v:a:archive:1', 'v:a:todo:0']],
];
for (const [startText, limit, rtl, refuse, ops] of NEW_LIST) {
  cases.push([startText, String(limit), rtl ? '1' : '0', refuse ? '1' : '0', ops.join(' '), run(parse(startText), limit, rtl, refuse, ops).join(' ~ ')]);
}

writeCorpus(mode, 'test/transfer/transfer-corpus.json', { upstream: pins.upstream, columns: ['lists name=keys;…', 'a list takes an item while it holds fewer others than this, -1 for no limit', 'right to left', 'refuse changes', 'steps: k:item:key:modified, g:item grab, t:list:index moveTo, d drop, c cancel, v:item:list:index move, which makes a list it names that the lists lack, o:lists the owner sets, p:item:x,y press, pm:x,y move, pu:x,y lift, pc pointercancel, pe Escape; b cannot be picked up; lists 100 px wide every 120 px, cards 30 px tall every 40 px from 10', 'after each step: lists|moving item@from|changes asked lists/reason/key/from/to/index|the announcement the live region reads: the step\'s last, since upstream\'s announce replaces a text still waiting at the same priority'], cases }, 'transfer:update');
console.log(`${cases.length} transfer sessions, answered by upstream's createTransfer`);
