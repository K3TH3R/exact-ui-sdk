import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('swipe-actions-corpus.mjs');
const { pins, src, done } = upstreamTree('swipe-actions', checkout);
class FakeNode {}
class FakeElement extends FakeNode {}
class FakeHTMLElement extends FakeElement {}
globalThis.Node = FakeNode;
globalThis.Element = FakeElement;
globalThis.HTMLElement = FakeHTMLElement;
globalThis.window = { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout, requestAnimationFrame: () => 0, cancelAnimationFrame() {} };
globalThis.document = {};
globalThis.getComputedStyle = (el) => ({ direction: el.dir ?? 'ltr' });
const { createSwipeActions } = await import(src('foundation/direct-manipulation/swipe-actions.ts'));
done();

const { pick, chance, int } = seeded(20261215);

function fakeDocument() {
  const listeners = new Map();
  const frames = [];
  const doc = {
    activeElement: null,
    defaultView: { requestAnimationFrame: (f) => { frames.push(f); return frames.length; }, cancelAnimationFrame: () => { frames.length = 0; }, setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} },
    pointerLockElement: null,
    addEventListener: (type, listener) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(listener); },
    removeEventListener: (type, listener) => listeners.get(type)?.delete(listener),
    dispatch: (type, event) => { for (const listener of [...(listeners.get(type) ?? [])]) listener(event); while (frames.length) frames.shift()(); },
  };
  return doc;
}

function element(doc, width, extra = {}) {
  const el = Object.assign(new FakeHTMLElement(), { ownerDocument: doc, dir: 'ltr', children: [], inert: false, getBoundingClientRect: () => ({ width }), contains: (node) => node === el || el.children.some((child) => child === node || child.contains?.(node)), setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => false, focus() { doc.activeElement = el; } }, extra);
  return el;
}

function mount(row) {
  const doc = fakeDocument();
  let state = { open: null, swiping: null };
  const store = { get: () => state, set: (patch) => { state = { ...state, ...patch }; } };
  let full = '-';
  let locked = false;
  const options = { key: 'open', draft: 'swiping', fullSwipe: () => row.fraction, disabled: () => locked };
  if (row.full) options.onFullSwipe = (key, side) => { full = side; return true; };
  const swipe = createSwipeActions({ store, onDestroy() {} }, options);
  const rowEl = element(doc, row.row, { dir: row.rtl ? 'rtl' : 'ltr' });
  const buttons = { start: [], end: [] };
  for (const side of ['start', 'end']) {
    const width = side === 'start' ? row.start : row.end;
    if (!width) continue;
    const actions = element(doc, width, { dir: row.rtl ? 'rtl' : 'ltr' });
    buttons[side] = Array.from({ length: row.buttons }, () => element(doc, 0));
    actions.children = buttons[side];
    actions.querySelectorAll = () => buttons[side];
    rowEl.children.push(actions);
    swipe.bindActions(actions, 'a', side);
  }
  swipe.bindRow(rowEl, 'a');
  if (row.openBefore !== '-') swipe.show('a', row.openBefore);
  return { doc, swipe, rowEl, buttons, get state() { return state; }, lock: () => { locked = true; }, get full() { return full; } };
}

const pointer = (x, y, t, extra = {}) => ({ clientX: x, clientY: y, timeStamp: t, pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1, defaultPrevented: false, target: null, preventDefault() {}, stopPropagation() {}, ...extra });
const openText = (open) => (open ? open.side : '-');

function runPointer(row) {
  const m = mount(row);
  let t = 1000;
  const [px, py] = row.press;
  m.swipe.pointerdown(pointer(px, py, t, { target: m.rowEl }), 'a', m.rowEl);
  const drafts = [];
  for (const [dx, dy, dt] of row.moves) {
    t += dt;
    m.doc.dispatch('pointermove', pointer(px + dx, py + dy, t, { button: -1 }));
    drafts.push(m.state.swiping ? `${m.state.swiping.x}${m.state.swiping.full ? '!' : ''}` : '-');
  }
  t += row.endAfter;
  if (row.lockAtEnd) m.lock();
  const [ex, ey] = row.moves.length ? [px + row.moves.at(-1)[0], py + row.moves.at(-1)[1]] : [px, py];
  m.doc.dispatch(row.finish === 'up' ? 'pointerup' : 'pointercancel', pointer(ex, ey, t, { buttons: 0 }));
  return [openText(m.state.open), m.full, drafts.join(',') || '-', String(m.swipe.offset(m.state, 'a'))].join(' | ');
}

function runKey(row) {
  const m = mount(row);
  const target = row.focus === -1 ? m.rowEl : (m.state.open ? m.buttons[m.state.open.side][row.focus] : m.rowEl);
  const handled = m.swipe.keydown({ key: row.key, shiftKey: row.shift, altKey: false, ctrlKey: false, metaKey: false, defaultPrevented: false, target, preventDefault() {} }, 'a');
  const active = m.doc.activeElement;
  const where = active === m.rowEl ? 'row' : active === null ? '-' : String(m.state.open ? m.buttons[m.state.open.side].indexOf(active) : [...m.buttons.start, ...m.buttons.end].indexOf(active));
  return [String(handled), openText(m.state.open), where].join(' | ');
}

const cases = [];
while (cases.length < 600) {
  const rowWidth = pick([400, 320, 360]);
  const start = pick([0, 0, 80, 120]);
  const end = pick([160, 160, 0, 100, 240]);
  const row = { row: rowWidth, start, end, rtl: chance(0.25), full: chance(0.4), fraction: pick([0.6, 0.6, 0.5, 0.4]), buttons: pick([1, 2, 2, 3]), openBefore: '-' };
  if (chance(0.3)) row.openBefore = pick([start ? 'start' : 'end', end ? 'end' : 'start']);
  const kind = chance(0.7) ? 'pointer' : 'key';
  if (kind === 'pointer') {
    row.press = [int(40, rowWidth - 40), 30];
    row.moves = [];
    let dx = 0;
    for (let n = int(0, 5); n > 0; n -= 1) {
      const vertical = chance(0.12);
      dx += vertical ? int(-3, 3) : pick([int(-70, 70), int(-12, 12), int(-200, 200)]);
      row.moves.push([dx, vertical ? int(-40, 40) : int(-4, 4), pick([5, 10, 16, 16, 30, 50, 80])]);
    }
    row.endAfter = pick([1, 5, 16, 30, 60]);
    row.finish = chance(0.85) ? 'up' : 'cancel';
    row.lockAtEnd = chance(0.08);
    const events = row.moves.map(([x, y, dt]) => `${x},${y},${dt}`).join(' ');
    cases.push(['pointer', `${row.start};${row.end};${row.row}`, row.rtl ? '1' : '0', row.full ? '1' : '0', String(row.fraction), String(row.buttons), row.openBefore, `${row.press[0]},${row.press[1]};${events};${row.endAfter};${row.finish};${row.lockAtEnd ? 1 : 0}`, runPointer(row)]);
  } else {
    row.key = pick(['ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'Escape', 'Enter']);
    row.shift = chance(0.08);
    row.focus = row.openBefore === '-' ? -1 : pick([-1, 0, 0, 1, 2]);
    if (row.focus >= row.buttons) row.focus = row.buttons - 1;
    cases.push(['key', `${row.start};${row.end};${row.row}`, row.rtl ? '1' : '0', row.full ? '1' : '0', String(row.fraction), String(row.buttons), row.openBefore, `${row.key};${row.shift ? 1 : 0};${row.focus}`, runKey(row)]);
  }
}

writeCorpus(mode, 'test/swipe-actions/swipe-actions-corpus.json', { upstream: pins.upstream, columns: ['kind: pointer or key', 'widths: start actions;end actions;row', 'right to left', 'onFullSwipe given, accepting', 'fullSwipe fraction', 'buttons in each side\'s actions', 'side open before, - for none', 'pointer: pressX,pressY;moves dx,dy,ms after the last event;ms to the end;up or cancel;disabled at the end, key: key;shift;focused button, -1 for the row', 'pointer: open after | full swipe run | the draft after each move, ! while past fullSwipe | offset after, key: handled | open after | focus: row, a button\'s index or -'], cases }, 'swipe-actions:update');
console.log(`${cases.length} swipes, answered by upstream's createSwipeActions`);
