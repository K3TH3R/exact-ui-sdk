import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('area-corpus.mjs');
const { pins, src, done } = upstreamTree('area', checkout);
class FakeElement {}
globalThis.Element = FakeElement;
globalThis.window = { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout, requestAnimationFrame: () => 0, cancelAnimationFrame() {} };
globalThis.document = {};
globalThis.getComputedStyle = (el) => ({ direction: el.dir ?? 'ltr' });
const { createArea } = await import(src('foundation/direct-manipulation/area.ts'));
done();

const { random, pick, chance, int } = seeded(20261214);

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
const axisText = (a) => (a ? `${a.min ?? ''}:${a.max ?? ''}:${a.step ?? ''}:${a.label ?? ''}` : '');
const AXES = [undefined, undefined, { min: 0, max: 100, step: 1, label: 'Warmth' }, { min: 0, max: 100, step: 5, label: 'Energy' }, { step: 0.1, label: 'Saturation' }, { min: -50, max: 50, step: 0.5, label: 'Pan' }, { min: 10, max: 20, step: 0.25 }, { min: 0, max: 360, step: 15, label: 'Hue' }];

function run(row) {
  const { x, y, value, rtl, kind, args } = row;
  let state = { value };
  const store = { get: () => state, set: (patch) => { state = { ...state, ...patch }; }, subscribe: () => () => {} };
  const changes = [];
  const commits = [];
  const options = {
    value: (s) => s.value,
    set: (next, { reason }) => { changes.push(reason); state = { ...state, value: next }; return true; },
    onCommit: (_value, { reason }) => commits.push(reason),
  };
  if (x) options.x = () => x;
  if (y) options.y = () => y;
  const area = createArea({ store, onDestroy() {} }, options);
  if (kind === 'key') {
    const target = Object.assign(new FakeElement(), { dir: rtl ? 'rtl' : 'ltr' });
    area.keydown({ key: args.key, shiftKey: args.shift, altKey: args.alt, ctrlKey: false, metaKey: false, defaultPrevented: false, target, preventDefault() {} });
  } else if (kind === 'set') area.set({ x: args.x, y: args.y });
  else {
    const doc = fakeDocument();
    const el = { ownerDocument: doc, dir: rtl ? 'rtl' : 'ltr', getBoundingClientRect: () => ({ left: args.left, top: args.top, width: args.width, height: args.height }), querySelector: () => null, setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => false };
    area.pointerdown(pointer(args.cx, args.cy), el);
    if (kind === 'drag') doc.dispatch('pointermove', pointer(args.mx, args.my, { button: -1 }));
    doc.dispatch('pointerup', pointer(args.mx ?? args.cx, args.my ?? args.cy, { buttons: 0 }));
  }
  const attrs = area.thumbAttrs(state);
  const f = area.fractions(state);
  return [`${state.value.x}:${state.value.y}`, changes.join(',') || '-', commits.join(',') || '-', attrs['aria-valuetext'], `${attrs['aria-valuemin']}:${attrs['aria-valuemax']}:${attrs['aria-valuenow']}`, area.thumbStyle(state), `${f.x}:${f.y}`].join(' | ');
}

const cases = [];
while (cases.length < 500) {
  const x = pick(AXES);
  const y = pick(AXES);
  const lo = (a) => a?.min ?? 0;
  const hi = (a) => a?.max ?? 1;
  const somewhere = (a) => lo(a) + (hi(a) - lo(a)) * pick([0, 1, 0.5, Math.round(random() * 1000) / 1000, int(0, 100) / 100]);
  const value = { x: somewhere(x), y: somewhere(y) };
  const rtl = chance(0.25);
  const kind = pick(['key', 'key', 'key', 'press', 'drag', 'drag', 'set']);
  let args;
  if (kind === 'key') args = { key: pick(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Enter']), shift: chance(0.3), alt: chance(0.08) };
  else if (kind === 'set') args = { x: lo(x) + (hi(x) - lo(x)) * (int(-20, 120) / 100), y: lo(y) + (hi(y) - lo(y)) * (int(-20, 120) / 100) };
  else {
    const width = pick([200, 160, 100, 0, 333]);
    const height = pick([100, 160, 120, 0, 77]);
    const left = int(0, 50);
    const top = int(0, 50);
    args = { left, top, width, height, cx: left + int(-20, width + 20), cy: top + int(-20, height + 20) };
    if (kind === 'drag') { args.mx = left + int(-30, width + 30); args.my = top + int(-30, height + 30); }
  }
  const argsText = kind === 'key' ? `${args.key};${args.shift ? 1 : 0};${args.alt ? 1 : 0}` : kind === 'set' ? `${args.x};${args.y}` : `${args.left};${args.top};${args.width};${args.height};${args.cx};${args.cy}${kind === 'drag' ? `;${args.mx};${args.my}` : ''}`;
  cases.push([kind, axisText(x), axisText(y), `${value.x}:${value.y}`, rtl ? '1' : '0', argsText, run({ x, y, value, rtl, kind, args })]);
}

writeCorpus(mode, 'test/area/area-corpus.json', { upstream: pins.upstream, columns: ['kind: key, press, drag or set', 'x axis: min:max:step:label, empty for the defaults, each part empty for its default', 'y axis, as x', 'value: x:y', 'right to left', 'key: key;shift;alt, set: x;y, press: left;top;width;height;pressX;pressY, drag: the same with moveX;moveY', 'value after | the reasons set heard | the reasons onCommit heard | aria-valuetext | aria-valuemin:aria-valuemax:aria-valuenow | thumbStyle | fractions x:y'], cases }, 'area:update');
console.log(`${cases.length} area changes, answered by upstream's createArea`);
