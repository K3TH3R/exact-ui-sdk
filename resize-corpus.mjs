import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('resize-corpus.mjs');
const { pins, src, done } = upstreamTree('resize', checkout);
globalThis.window = { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout, requestAnimationFrame: () => 0, cancelAnimationFrame() {} };
const { setAnnouncer } = await import(src('foundation/platform/announce.ts'));
const { createResize, resizeCursors } = await import(src('foundation/direct-manipulation/resize.ts'));
done();

const { pick, chance, int } = seeded(20261213);
let heard = [];
setAnnouncer((text) => heard.push(text));

function fakeDocument() {
  const listeners = new Map();
  const frames = [];
  return {
    defaultView: { requestAnimationFrame: (f) => { frames.push(f); return frames.length; }, cancelAnimationFrame: () => { frames.length = 0; }, setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} },
    pointerLockElement: null,
    addEventListener: (type, listener) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(listener); },
    removeEventListener: (type, listener) => listeners.get(type)?.delete(listener),
    dispatch: (type, event) => { for (const listener of [...(listeners.get(type) ?? [])]) listener(event); while (frames.length) frames.shift()(); },
  };
}

const pointer = (x, y, extra = {}) => ({ clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, movementX: 0, movementY: 0, defaultPrevented: false, shiftKey: false, target: null, preventDefault() {}, stopPropagation() {}, ...extra });
const HANDLES = ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw', 'move'];
const boxText = (b) => (b ? `${b.x}:${b.y}:${b.width}:${b.height}` : '-');

function resizeOptions(row, store, said) {
  const { limits, step, largeStep, scale } = row;
  const options = {
    boxes: (s) => s.boxes,
    draft: 'draft',
    set: (value, details) => { said.reason = details.reason; store.set({ boxes: value }); return true; },
    step: () => step,
    scale: () => scale,
    label: () => 'Frame',
  };
  for (const name of ['min', 'max', 'bounds', 'aspect']) if (limits[name]) options[name] = () => limits[name];
  if (largeStep > 0) options.largeStep = () => largeStep;
  return options;
}

function dragged(resize, store, args) {
  const doc = fakeDocument();
  const el = { ownerDocument: doc, setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => false };
  resize.pointerdown(pointer(args.px, args.py), 'a', args.handle, el);
  doc.dispatch('pointermove', pointer(args.mx, args.my, { button: -1, shiftKey: args.shift }));
  const shown = store.get().draft;
  const draft = shown ? `${shown.handle}:${boxText(shown.box)}` : '-';
  if (args.end === 'up') doc.dispatch('pointerup', pointer(args.mx, args.my, { buttons: 0 }));
  else doc.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {} });
  return draft;
}

function run(row) {
  const { kind, args } = row;
  let state = { boxes: { a: row.box }, draft: null };
  const store = { get: () => state, set: (patch) => { state = { ...state, ...patch }; } };
  const said = { reason: '-' };
  const resize = createResize({ store, onDestroy() {} }, resizeOptions(row, store, said));
  heard = [];
  let handled = '-';
  let draft = '-';
  if (kind === 'by') resize.resizeBy('a', args.handle, args.dx, args.dy);
  else if (kind === 'key') handled = String(resize.keydown({ key: args.key, shiftKey: args.shift, altKey: args.alt, metaKey: false, ctrlKey: false, target: null, preventDefault() {} }, 'a', args.handle));
  else draft = dragged(resize, store, args);
  return [boxText(state.boxes.a), heard.join(' ') || '-', said.reason, handled, draft].join(' | ');
}

const cases = [];
while (cases.length < 600) {
  const box = { x: int(0, 200), y: int(0, 150), width: int(10, 160), height: int(10, 120) };
  if (chance(0.15)) box.x += 0.5;
  const limits = {};
  if (chance(0.7)) limits.min = { width: int(1, 60), height: int(1, 60) };
  if (chance(0.4)) limits.max = { width: int(80, 300), height: int(60, 250) };
  if (chance(0.6)) limits.bounds = { left: int(-20, 20), top: int(-20, 20), right: int(300, 420), bottom: int(220, 320) };
  if (chance(0.35)) limits.aspect = pick([2, 16 / 9, 1, 0.75, 4 / 3]);
  const step = pick([1, 1, 1, 2, 4, 10]);
  const largeStep = pick([0, 0, 16, 50]);
  const scale = pick([1, 1, 1, 0.75, 2]);
  const kind = pick(['by', 'by', 'key', 'key', 'drag', 'drag', 'drag']);
  const handle = pick(HANDLES);
  let args;
  if (kind === 'by') args = { handle, dx: int(-200, 200) / pick([1, 1, 2]), dy: int(-200, 200) / pick([1, 1, 2]) };
  else if (kind === 'key') args = { handle, key: pick(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home']), shift: chance(0.4), alt: chance(0.1) };
  else {
    const px = int(0, 300);
    const py = int(0, 300);
    args = { handle, px, py, mx: px + (chance(0.1) ? int(-2, 2) : int(-160, 160)), my: py + (chance(0.1) ? int(-2, 2) : int(-160, 160)), shift: chance(0.3), end: pick(['up', 'up', 'up', 'escape']) };
  }
  const limitsText = [limits.min ? `${limits.min.width}:${limits.min.height}` : '', limits.max ? `${limits.max.width}:${limits.max.height}` : '', limits.bounds ? `${limits.bounds.left}:${limits.bounds.top}:${limits.bounds.right}:${limits.bounds.bottom}` : '', limits.aspect ? String(limits.aspect) : ''].join(';');
  const argsText = kind === 'by' ? `${args.handle};${args.dx};${args.dy}` : kind === 'key' ? `${args.handle};${args.key};${args.shift ? 1 : 0};${args.alt ? 1 : 0}` : `${args.handle};${args.px};${args.py};${args.mx};${args.my};${args.shift ? 1 : 0};${args.end}`;
  cases.push([kind, boxText(box), limitsText, String(step), String(largeStep), String(scale), argsText, run({ box, limits, step, largeStep, scale, kind, args })]);
}
function setTo(box, key, next) {
  let state = { boxes: { a: box }, draft: null };
  const store = { get: () => state, set: (patch) => { state = { ...state, ...patch }; } };
  const said = { reason: '-' };
  const resize = createResize({ store, onDestroy() {} }, resizeOptions({ limits: {}, step: 1, largeStep: 0, scale: 1 }, store, said));
  heard = [];
  resize.resizeTo(key, next);
  return [Object.entries(state.boxes).map(([k, b]) => `${k}=${boxText(b)}`).join(','), heard.join(' ') || '-', said.reason, '-', '-'].join(' | ');
}
while (cases.length < 640) {
  const box = { x: int(0, 200), y: int(0, 150), width: int(10, 160), height: int(10, 120) };
  const key = pick(['a', 'b', 'b']);
  const next = chance(0.15) ? { ...box } : { x: int(0, 200), y: int(0, 150), width: int(10, 160), height: int(10, 120) };
  cases.push(['to', boxText(box), ';;;', '1', '0', '1', `${key};${boxText(next)}`, setTo(box, key, next)]);
}
const cursors = HANDLES.map((h) => `${h}:${resizeCursors[h]}`).join(' ');

writeCorpus(mode, 'test/resize/resize-corpus.json', { upstream: pins.upstream, columns: ['kind: by, key, drag or to', 'box: x:y:width:height', 'limits: min w:h;max w:h;bounds left:top:right:bottom;aspect, each empty when not given', 'step', 'largeStep, 0 for ten steps', 'scale', 'by: handle;dx;dy, key: handle;key;shift;alt, drag: handle;pressX;pressY;moveX;moveY;shift held on the move;up or escape, to: key;x:y:width:height', 'box after, for to every key=box | what was announced | the reason set heard | whether keydown handled the key | the draft after the move: handle:box'], cursors, cases }, 'resize:update');
console.log(`${cases.length} resizes, answered by upstream's createResize`);
