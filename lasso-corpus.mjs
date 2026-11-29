import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('lasso-corpus.mjs');
const { pins, src, done } = upstreamTree('lasso', checkout);
globalThis.window = { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout };
globalThis.document = {};
const { setAnnouncer } = await import(src('foundation/platform/announce.ts'));
const { createLasso } = await import(src('foundation/selection/lasso.ts'));
done();

const { pick, chance, int } = seeded(20261209);
const heard = [];
setAnnouncer((text) => heard.push(text));

function fakeDocument() {
  const listeners = new Map();
  const frames = [];
  const view = {
    requestAnimationFrame: (f) => { frames.push(f); return frames.length; },
    cancelAnimationFrame: () => {},
    addEventListener() {},
    removeEventListener() {},
    setTimeout,
    clearTimeout,
  };
  return {
    defaultView: view,
    pointerLockElement: null,
    addEventListener: (type, listener) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(listener); },
    removeEventListener: (type, listener) => listeners.get(type)?.delete(listener),
    dispatch: (type, event) => { for (const listener of [...(listeners.get(type) ?? [])]) listener(event); while (frames.length) frames.shift()(); },
  };
}

const pointer = (x, y, extra = {}) => ({ clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, shiftKey: false, defaultPrevented: false, movementX: 0, movementY: 0, preventDefault() {}, stopPropagation() {}, ...extra });

function run(origin, items, locked, selected, shift, refuse, down, moves, finish) {
  const doc = fakeDocument();
  const els = items.map((item, index) => ({ isConnected: true, index, ownerDocument: doc, compareDocumentPosition: (later) => (later.index > index ? 4 : 2), getBoundingClientRect: () => ({ left: origin[0] + item.left, top: origin[1] + item.top, right: origin[0] + item.left + item.width, bottom: origin[1] + item.top + item.height }) }));
  let state = { selected, lasso: null };
  const store = { get: () => state, set: (next) => { state = { ...state, ...next }; } };
  const lasso = createLasso({ store, onDestroy: () => {}, parts: () => items.map((item, i) => ({ slot: 'shape', key: item.key, el: els[i], props: {} })) }, {
    slot: 'shape', draft: 'lasso', selected: () => state.selected,
    set: (keys) => { if (refuse) return false; state = { ...state, selected: keys }; return true; },
    selectable: (key) => !locked.includes(key),
  });
  const surface = { ownerDocument: doc, getBoundingClientRect: () => ({ left: origin[0], top: origin[1] }), setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => false };
  heard.length = 0;
  lasso.pointerdown(pointer(origin[0] + down[0], origin[1] + down[1], { shiftKey: shift }), surface);
  const drafts = moves.map(([x, y]) => {
    doc.dispatch('pointermove', pointer(origin[0] + x, origin[1] + y, { buttons: 1, button: -1 }));
    const d = state.lasso;
    return d ? `${d.left},${d.top},${d.right},${d.bottom}=${d.keys.join(',')}` : '-';
  });
  if (finish === 'escape') doc.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {} });
  const last = moves.at(-1) ?? down;
  if (finish !== 'cancel') doc.dispatch('pointerup', pointer(origin[0] + last[0], origin[1] + last[1], { buttons: 0 }));
  else doc.dispatch('pointercancel', pointer(origin[0] + last[0], origin[1] + last[1], { buttons: 0 }));
  return [drafts.join('~'), state.lasso ? 'left' : '-', state.selected.join(','), heard.join('/')];
}

const KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
const cases = [];
while (cases.length < 500) {
  const origin = [int(0, 40), int(0, 40)];
  const items = KEYS.slice(0, int(1, 10)).map((key) => ({ key, left: int(0, 180), top: int(0, 120), width: int(4, 50), height: int(4, 40) }));
  const locked = items.map((i) => i.key).filter(() => chance(0.12));
  const selected = items.map((i) => i.key).filter(() => chance(0.2));
  const shift = chance(0.3);
  const refuse = chance(0.08);
  const down = [int(0, 200), int(0, 150)];
  const moves = [];
  let at = down;
  for (let n = int(0, 5); n > 0; n -= 1) {
    at = chance(0.2) ? [at[0] + int(-2, 2), at[1] + int(-2, 2)] : [int(-20, 240), int(-20, 180)];
    moves.push(at);
  }
  const finish = pick(['up', 'up', 'up', 'escape', 'cancel']);
  const row = [origin.join(','), items.map((i) => `${i.key}:${i.left},${i.top},${i.width},${i.height}`).join(' '), locked.join(','), selected.join(','), shift ? '1' : '0', refuse ? '1' : '0', down.join(','), moves.map((m) => m.join(',')).join(' '), finish];
  cases.push([...row, ...run(origin, items, locked, selected, shift, refuse, down, moves, finish)]);
}

writeCorpus(mode, 'test/lasso/lasso-corpus.json', { upstream: pins.upstream, columns: ['surface origin', 'items key:left,top,width,height from the surface', 'keys that cannot be selected', 'selected before', 'shift', 'refuse', 'press from the surface', 'moves', 'end', 'draft after each move', 'draft left after the end', 'selected after', 'announced'], cases }, 'lasso:update');
console.log(`${cases.length} rectangle drags, answered by upstream's createLasso`);
