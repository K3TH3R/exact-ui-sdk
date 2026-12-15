import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('move-corpus.mjs');
const { pins, src, done } = upstreamTree('move', checkout);
globalThis.window = { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout, requestAnimationFrame: () => 0, cancelAnimationFrame() {} };
const { setAnnouncer } = await import(src('foundation/platform/announce.ts'));
const { createMove, moveMessage } = await import(src('foundation/direct-manipulation/move.ts'));
done();

const { pick, chance, int } = seeded(20261212);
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

const pointer = (x, y, extra = {}) => ({ clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, movementX: 0, movementY: 0, defaultPrevented: false, preventDefault() {}, stopPropagation() {}, ...extra });
const KEYS = ['a', 'b', 'c', 'd', 'e'];
const coordinate = () => (chance(0.15) ? int(-40, 40) / 2 : int(-20, 300));
const text = (points) => Object.entries(points).map(([key, p]) => `${key}:${p.x}:${p.y}`).join(',');

function run(row) {
  const { points, bounds, step, largeStep, scale, disabled, selected, kind, args } = row;
  let state = { positions: points, moving: null };
  const store = { get: () => state, set: (patch) => { state = { ...state, ...patch }; } };
  let reason = '-';
  let draft = '-';
  const options = {
    key: 'positions',
    draft: 'moving',
    set: (value, details) => { reason = details.reason; state = { ...state, positions: value }; return true; },
    step: () => step,
    scale: () => scale,
    group: (key) => (selected.includes(key) ? selected : [key]),
    disabled: (key) => disabled.includes(key),
    bounds: (key) => bounds[key] ?? bounds['*'],
    label: (key) => `Card ${key}`,
  };
  if (largeStep > 0) options.largeStep = () => largeStep;
  const move = createMove({ store, onDestroy() {} }, options);
  heard = [];
  if (kind === 'by') move.moveBy(args.keys, args.dx, args.dy, { reason: args.reason });
  else if (kind === 'to') move.moveTo(args.key, { x: args.x, y: args.y });
  else if (kind === 'key') move.keydown({ key: args.arrow, altKey: args.alt, shiftKey: args.shift, preventDefault() {} }, args.key);
  else {
    const doc = fakeDocument();
    const el = { ownerDocument: doc, setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => false };
    move.pointerdown(pointer(args.px, args.py), args.key, el);
    doc.dispatch('pointermove', pointer(args.mx, args.my, { button: -1 }));
    if (state.moving) draft = `${state.moving.keys.join(',')}:${state.moving.dx}:${state.moving.dy}`;
    if (args.end === 'up') doc.dispatch('pointerup', pointer(args.mx, args.my, { buttons: 0 }));
    else if (args.end === 'cancel') doc.dispatch('pointercancel', pointer(args.mx, args.my, { buttons: 0, button: -1 }));
    else doc.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {} });
  }
  return [text(state.positions), heard.join(' ') || '-', reason, draft].join(' | ');
}

const cases = [];
while (cases.length < 500) {
  const keys = KEYS.slice(0, int(1, 5));
  const points = Object.fromEntries(keys.map((key) => [key, { x: coordinate(), y: coordinate() }]));
  const bounds = {};
  if (chance(0.5)) bounds['*'] = { minX: int(-20, 40), minY: int(-20, 40), maxX: int(100, 280), maxY: int(60, 200) };
  for (const key of keys) if (chance(0.2)) bounds[key] = { minX: int(0, 60), minY: int(0, 60), maxX: int(80, 200), maxY: int(80, 200) };
  const step = pick([1, 1, 2, 4, 5, 10, 20, 0.5]);
  const largeStep = pick([0, 0, 16, 50]);
  const scale = pick([1, 1, 1, 0.5, 2, 0.75]);
  const disabled = keys.filter(() => chance(0.15));
  const selected = chance(0.5) ? keys.filter(() => chance(0.6)) : [];
  const kind = pick(['by', 'by', 'to', 'key', 'key', 'drag', 'drag', 'drag']);
  const key = pick(keys);
  let args;
  if (kind === 'by') args = { keys: keys.filter(() => chance(0.6)).concat(chance(0.3) ? [] : [key]).filter((k, i, all) => all.indexOf(k) === i), dx: int(-80, 80) / pick([1, 1, 2, 4]), dy: int(-80, 80) / pick([1, 1, 2]), reason: pick(['imperative', 'drag']) };
  else if (kind === 'to') args = { key, x: coordinate(), y: coordinate() };
  else if (kind === 'key') args = { key, arrow: pick(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter']), alt: chance(0.8), shift: chance(0.4) };
  else args = { key, px: int(0, 200), py: int(0, 200), mx: 0, my: 0, end: pick(['up', 'up', 'up', 'cancel', 'escape']) };
  if (kind === 'drag') { args.mx = args.px + (chance(0.15) ? int(-2, 2) : int(-90, 90)); args.my = args.py + (chance(0.15) ? int(-2, 2) : int(-90, 90)); }
  const boundsText = Object.entries(bounds).map(([k, b]) => `${k}:${b.minX}:${b.minY}:${b.maxX}:${b.maxY}`).join(',');
  const argsText = kind === 'by' ? `${args.keys.join(',')};${args.dx};${args.dy};${args.reason}` : kind === 'to' ? `${args.key};${args.x};${args.y}` : kind === 'key' ? `${args.key};${args.arrow};${args.alt ? 1 : 0};${args.shift ? 1 : 0}` : `${args.key};${args.px};${args.py};${args.mx};${args.my};${args.end}`;
  const row = { points, bounds, step, largeStep, scale, disabled, selected, kind, args };
  cases.push([kind, text(points), boundsText, String(step), String(largeStep), String(scale), disabled.join(','), selected.join(','), argsText, run(row)]);
}
function membership() {
  const keys = KEYS.slice(0, int(1, 4));
  const points = Object.fromEntries(keys.map((key) => [key, { x: coordinate(), y: coordinate() }]));
  const bounds = chance(0.5) ? { '*': { minX: int(-20, 40), minY: int(-20, 40), maxX: int(100, 280), maxY: int(60, 200) } } : {};
  if (chance(0.4)) bounds.z = { minX: int(0, 60), minY: int(0, 60), maxX: int(80, 200), maxY: int(80, 200) };
  const kind = pick(['by', 'to']);
  const args = kind === 'by' ? { keys: keys.filter(() => chance(0.5)).concat(['z']), dx: int(-80, 80), dy: int(-80, 80), reason: pick(['imperative', 'drag']) } : { key: 'z', x: coordinate(), y: coordinate() };
  const boundsText = Object.entries(bounds).map(([k, v]) => `${k}:${v.minX}:${v.minY}:${v.maxX}:${v.maxY}`).join(',');
  const argsText = kind === 'by' ? `${args.keys.join(',')};${args.dx};${args.dy};${args.reason}` : `${args.key};${args.x};${args.y}`;
  const row = { points, bounds, step: 4, largeStep: 0, scale: 1, disabled: [], selected: [], kind, args };
  return [kind, text(points), boundsText, '4', '0', '1', '', '', argsText, run(row)];
}
while (cases.length < 540) cases.push(membership());
if (moveMessage({ keys: ['a', 'b'], label: 'Card a', at: { x: 1, y: 2 } }) !== '2 items moved to 1, 2.') throw new Error('moveMessage changed upstream');

writeCorpus(mode, 'test/move/move-corpus.json', { upstream: pins.upstream, columns: ['kind: by, to, key or drag', 'points: key:x:y', 'bounds: key:minX:minY:maxX:maxY, * for every key', 'step', 'largeStep, 0 for ten steps', 'scale', 'disabled keys', 'selected keys, the group a pressed selected key moves with', 'by: keys;dx;dy;reason, to: key;x;y, key: key;arrow;alt;shift, drag: key;pressX;pressY;moveX;moveY;up, cancel or escape', 'points after | what was announced | the reason set heard | the draft after the move: keys:dx:dy'], cases }, 'move:update');
console.log(`${cases.length} moves, answered by upstream's createMove`);
