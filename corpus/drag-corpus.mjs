import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('drag-corpus.mjs');
const { pins, src, done } = upstreamTree('drag', checkout);
globalThis.window = { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout, requestAnimationFrame: () => 0, cancelAnimationFrame() {} };
const { bindDrag, dragThreshold } = await import(src('foundation/drag-and-drop/pointer.ts'));
done();

const { pick, chance, int } = seeded(20261210);

function fakeDocument() {
  const listeners = new Map();
  const frames = [];
  const view = {
    requestAnimationFrame: (f) => { frames.push(f); return frames.length; },
    cancelAnimationFrame: () => { frames.length = 0; },
    setTimeout,
    clearTimeout,
    addEventListener() {},
    removeEventListener() {},
  };
  return {
    defaultView: view,
    pointerLockElement: null,
    addEventListener: (type, listener) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(listener); },
    removeEventListener: (type, listener) => listeners.get(type)?.delete(listener),
    dispatch: (type, event) => { for (const listener of [...(listeners.get(type) ?? [])]) listener(event); while (frames.length) frames.shift()(); },
  };
}

const pointer = (x, y, extra = {}) => ({ clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, movementX: 0, movementY: 0, defaultPrevented: false, preventDefault() {}, stopPropagation() {}, ...extra });

function run(threshold, check, escape, kind, press, events) {
  const doc = fakeDocument();
  const el = { ownerDocument: doc, setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => false };
  let heard = [];
  let swallow = false;
  const options = {
    threshold,
    cancelOnEscape: escape,
    onMove: (s) => heard.push(`m${s.x},${s.y},${s.movementX},${s.movementY}`),
    onEnd: (_e, canceled) => heard.push(canceled ? 'e1' : 'e0'),
  };
  if (check !== 'none') options.onStart = () => { heard.push('s'); return check === 'refuse' ? false : undefined; };
  const add = doc.addEventListener;
  doc.addEventListener = (type, listener, capture) => { if (type === 'click') swallow = true; return add(type, listener, capture); };
  bindDrag(el, pointer(press[0], press[1], { pointerType: kind }), options);
  return events.map((event) => {
    heard = [];
    swallow = false;
    if (event[0] === 'move') doc.dispatch('pointermove', pointer(event[1], event[2], { pointerType: kind, pointerId: event[3], buttons: event[4], button: -1 }));
    else if (event[0] === 'up') doc.dispatch('pointerup', pointer(event[1], event[2], { pointerType: kind, pointerId: event[3], buttons: 0 }));
    else if (event[0] === 'cancel') doc.dispatch('pointercancel', pointer(event[1], event[2], { pointerType: kind, pointerId: event[3], buttons: 0, button: -1 }));
    else doc.dispatch('keydown', { key: event[1], preventDefault() {}, stopPropagation() {} });
    return `${heard.join(' ') || '-'}${swallow ? '!' : ''}`;
  });
}

const cases = [];
while (cases.length < 600) {
  const threshold = pick([0, 0, dragThreshold, dragThreshold, 4, 10]);
  const check = pick(['none', 'none', 'accept', 'refuse']);
  const escape = chance(0.6);
  const kind = pick(['mouse', 'mouse', 'touch', 'pen']);
  const press = [int(0, 200), int(0, 200)];
  const events = [];
  let at = press;
  for (let n = int(1, 6); n > 0; n -= 1) {
    const kindOf = pick(['move', 'move', 'move', 'move', 'escape', 'up', 'cancel', 'key']);
    const id = chance(0.1) ? 2 : 1;
    if (kindOf === 'move') {
      at = chance(0.4) ? [at[0] + int(-4, 4), at[1] + int(-4, 4)] : [int(-20, 240), int(-20, 240)];
      events.push(['move', at[0], at[1], id, kind === 'mouse' && chance(0.08) ? 0 : 1]);
    } else if (kindOf === 'escape') events.push(['key', 'Escape']);
    else if (kindOf === 'key') events.push(['key', 'Enter']);
    else events.push([kindOf, at[0], at[1], id]);
  }
  const text = events.map((e) => e.join(',')).join(' ');
  cases.push([String(threshold), check, escape ? '1' : '0', kind, press.join(','), text, run(threshold, check, escape, kind, press, events).join(' ~ ')]);
}

writeCorpus(mode, 'test/drag/drag-corpus.json', { upstream: pins.upstream, columns: ['threshold', 'onStart: none, accept or refuse', 'cancelOnEscape', 'pointer type', 'press', 'events: move,x,y,pointer,buttons, up,x,y,pointer, cancel,x,y,pointer or key,name', 'what each event reported: s onStart, m x,y,movementX,movementY onMove, e0 or e1 onEnd and whether it was canceled, ! a click swallowed, - nothing'], cases }, 'drag:update');
console.log(`${cases.length} pointer drags, answered by upstream's bindDrag`);
