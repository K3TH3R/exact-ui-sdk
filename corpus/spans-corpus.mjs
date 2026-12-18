import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('spans-corpus.mjs');
const { pins, src, done } = upstreamTree('spans', checkout);
class FakeElement {}
globalThis.Element = FakeElement;
globalThis.window = { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout, requestAnimationFrame: () => 0, cancelAnimationFrame() {} };
globalThis.document = {};
globalThis.getComputedStyle = (el) => ({ direction: el.dir ?? 'ltr' });
const { definePrimitive } = await import(src('index.ts'));
const { setAnnouncer } = await import(src('foundation/platform/announce.ts'));
const { createSpans, isSpanFree, spansMessage } = await import(src('foundation/direct-manipulation/spans.ts'));
done();

const { pick, chance, int } = seeded(20261217);
let heard = [];
setAnnouncer((text) => heard.push(text));

function fakeDocument() {
  const listeners = new Map();
  const frames = [];
  return {
    defaultView: { requestAnimationFrame: (f) => { frames.push(f); return frames.length; }, cancelAnimationFrame: () => { frames.length = 0; }, setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} },
    pointerLockElement: null,
    activeElement: null,
    addEventListener: (type, listener) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(listener); },
    removeEventListener: (type, listener) => listeners.get(type)?.delete(listener),
    dispatch: (type, event) => { for (const listener of [...(listeners.get(type) ?? [])]) listener(event); while (frames.length) frames.shift()(); },
  };
}

const text = (spans) => spans.map((s) => `${s.id}:${s.track}:${s.start}:${s.end}`).join(',');
const TRACKS = ['mon', 'tue', 'wed'];

function calendar(row, said) {
  let made = 0;
  return definePrimitive({
    name: 'cal',
    options: { events: 'value' },
    state: (o) => ({ events: o.events, draft: null }),
    sync: (o) => ({ events: o.events }),
    api: (context) => {
      const options = {
        key: 'events',
        draft: 'draft',
        set: (value, details) => { said.last = `${details.reason}:${details.action}:${details.id}`; context.store.set({ events: value }); return true; },
        min: () => row.min,
        max: () => row.max,
        step: () => row.step,
        axis: row.axis,
        overlap: row.overlap,
        createAutoScroll: false,
        create: (span) => ({ ...span, id: `new-${++made}` }),
      };
      for (const name of ['minSize', 'maxSize', 'size']) if (row[name]) options[name] = () => row[name];
      if (row.ordered) options.tracks = () => TRACKS;
      return { spans: createSpans(context, options) };
    },
    slots: (slot) => ({ span: slot({ props: { value: 'string' } }) }),
  });
}

const spanPointer = (x, y, extra = {}) => ({ clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, movementX: 0, movementY: 0, defaultPrevented: false, preventDefault() {}, stopPropagation() {}, ...extra });

function pressTarget(a, trackEls) {
  if (a.edge) return Object.assign(new FakeElement(), { closest: (q) => (q === '[data-span-edge]' ? { dataset: { spanEdge: a.edge } } : null) });
  if (a.on === 'track') return trackEls[a.track];
  return Object.assign(new FakeElement(), { closest: (q) => (q === '[data-span-edge]' ? null : {}) });
}

function ended(doc, a) {
  const [ex, ey] = a.moves.at(-1) ?? [a.px, a.py];
  if (a.end === 'up') doc.dispatch('pointerup', spanPointer(ex, ey, { buttons: 0 }));
  else if (a.end === 'cancel') doc.dispatch('pointercancel', spanPointer(ex, ey, { buttons: 0, button: -1 }));
  else doc.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {} });
}

function pressed(instance, doc, a, trackEls) {
  const { spans } = instance.api;
  const target = pressTarget(a, trackEls);
  if (a.on === 'track') spans.trackPointerdown(spanPointer(a.px, a.py, { target }), a.track);
  else spans.spanPointerdown(spanPointer(a.px, a.py, { target }), a.id);
  for (const [x, y] of a.moves) doc.dispatch('pointermove', spanPointer(x, y, { button: -1 }));
  const d = instance.get().draft;
  let draft = d ? `${d.action}:${d.id}:${text(d.spans)}` : '-';
  if (a.owner) {
    instance.setOptions({ id: 'c', events: a.owner });
    const after = instance.get().draft;
    draft += after ? ` > ${after.action}:${after.id}:${text(after.spans)}` : ' > -';
  }
  ended(doc, a);
  return draft;
}

const spanCalls = {
  key: (spans, row, a) => { spans.keydown({ key: a.key, shiftKey: a.shift, altKey: false, ctrlKey: false, metaKey: false, defaultPrevented: false, target: Object.assign(new FakeElement(), { dir: row.rtl ? 'rtl' : 'ltr', tagName: 'DIV', isContentEditable: false }), preventDefault() {} }, a.id); },
  update: (spans, row, a) => { spans.update(a.id, a.patch); },
  remove: (spans, row, a) => { spans.remove(a.id); },
  value: (spans, row, a) => String(spans.valueAt(a.track, a.x, a.y)),
  style: (spans, row, a) => spans.spanStyle(row.spans[0], a.lanes ? { lane: a.lane, lanes: a.lanes } : undefined),
};

function run(row) {
  const doc = fakeDocument();
  const said = { last: '-' };
  const instance = calendar(row, said)({ id: 'c', events: row.spans });
  const { spans } = instance.api;
  const box = (left, top, width, height) => Object.assign(new FakeElement(), { ownerDocument: doc, dir: row.rtl ? 'rtl' : 'ltr', isConnected: true, getBoundingClientRect: () => ({ left, top, width, height, right: left + width, bottom: top + height }), setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => false, closest: () => null, tagName: 'DIV', focus() {}, contains: () => false });
  const trackEls = Object.fromEntries(TRACKS.map((track, i) => [track, Object.assign(box(...row.frames[i]), { order: i, compareDocumentPosition(other) { return other.order > this.order ? 4 : 2; } })]));
  for (const track of TRACKS) spans.bindTrack(trackEls[track], track);
  for (const s of row.spans) spans.bindSpan(box(0, 0, 10, 10), s.id);
  heard = [];
  let draft = '-';
  if (row.kind === 'drag') draft = pressed(instance, doc, row.args, trackEls);
  else { const answer = spanCalls[row.kind](spans, row, row.args); if (answer !== undefined) said.last = answer; }
  return [text(instance.get().events), heard.join(' ') || '-', said.last, draft].join(' | ');
}

function randomSpans(row, count) {
  const spans = [];
  const span = row.max - row.min;
  for (let i = 0; i < count; i += 1) {
    const start = row.min + row.step * int(0, Math.floor(span / row.step) - 2) + (chance(0.1) ? row.step / 3 : 0);
    spans.push({ id: String.fromCharCode(97 + i), track: pick(TRACKS), start, end: Math.min(row.max, start + row.step * int(1, 6)) });
  }
  return spans;
}

const cases = [];
while (cases.length < 700) {
  const axis = chance(0.6) ? 'y' : 'x';
  const row = { axis, rtl: axis === 'x' && chance(0.3), overlap: chance(0.5), ordered: chance(0.6), ...(axis === 'y' ? { min: 0, max: 1440, step: pick([15, 15, 30, 60]) } : { min: 540, max: 1020, step: pick([30, 30, 15]) }) };
  if (chance(0.3)) row.minSize = row.step * pick([1, 2, 4]);
  if (chance(0.3)) row.maxSize = row.step * pick([4, 6, 12]);
  if (chance(0.5)) row.size = row.step * pick([2, 4]);
  row.frames = TRACKS.map((_, i) => (axis === 'y' ? [i * 100, 0, 100, pick([1440, 1440, 720])] : [0, i * 40, 480, 40]));
  if (axis === 'y' && row.frames.some((f) => f[3] !== row.frames[0][3])) row.frames = row.frames.map((f) => [f[0], 0, 100, row.frames[0][3]]);
  row.spans = randomSpans(row, int(1, 4));
  const kind = pick(['key', 'key', 'key', 'move', 'move', 'resize', 'draw', 'draw', 'click', 'update', 'remove', 'free', 'style', 'value', 'owner']);
  const target = pick(row.spans);
  const size = axis === 'y' ? row.frames[0][3] : 480;
  const at = (v) => ((v - row.min) / (row.max - row.min)) * size;
  const pointAt = (track, v) => { const i = TRACKS.indexOf(track); const p = at(v); return axis === 'y' ? [i * 100 + int(5, 95), p] : [row.rtl ? 480 - p : p, i * 40 + int(5, 35)]; };
  let args;
  let realKind = kind;
  if (kind === 'key') args = { id: target.id, key: pick(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Delete', 'Backspace', 'Enter']), shift: chance(0.35) };
  else if (kind === 'update') { const patch = {}; if (chance(0.6)) patch.start = target.start + row.step * int(-3, 3); if (chance(0.6)) patch.end = target.end + row.step * int(-3, 3); if (chance(0.2)) patch.track = pick(TRACKS); args = { id: target.id, patch }; }
  else if (kind === 'remove') args = { id: chance(0.9) ? target.id : 'zz' };
  else if (kind === 'value') { const track = pick(TRACKS); const [x, y] = pointAt(track, row.min + (row.max - row.min) * (int(-10, 110) / 100)); args = { track, x, y }; }
  else if (kind === 'style') args = chance(0.6) ? { lane: int(0, 2), lanes: 3 } : {};
  else if (kind === 'free') { realKind = 'free'; args = { span: { id: pick(['x', target.id]), track: pick(TRACKS), start: target.start + row.step * int(-3, 3), end: target.end + row.step * int(-3, 3) } }; }
  else {
    const on = kind === 'draw' || kind === 'click' ? 'track' : 'span';
    const track = on === 'track' ? pick(TRACKS) : target.track;
    const pressValue = on === 'track' ? row.min + (row.max - row.min) * (int(5, 95) / 100) : target.start + (target.end - target.start) * (int(10, 90) / 100);
    const [px, py] = pointAt(track, pressValue);
    const moves = [];
    if (kind !== 'click') for (let n = int(1, 2); n > 0; n -= 1) { const toTrack = kind === 'move' && chance(0.5) ? pick(TRACKS) : track; moves.push(pointAt(toTrack, pressValue + row.step * int(-8, 8) + int(-10, 10))); }
    else if (chance(0.3)) moves.push([px + 1, py + 1]);
    args = { on, id: target.id, track, px, py, moves, edge: kind === 'resize' ? pick(['start', 'end']) : undefined, end: kind === 'click' ? 'up' : pick(['up', 'up', 'up', 'cancel', 'escape']) };
    if (kind === 'owner') {
      args.edge = undefined;
      args.end = 'up';
      const other = { id: 'z', track: pick(TRACKS), start: row.min + row.step * int(0, 10), end: row.min + row.step * int(11, 14) };
      args.owner = pick([[...row.spans, other], row.spans.filter((s) => s.id !== target.id), row.spans.map((s) => (s.id === target.id ? s : { ...s, start: s.start + row.step, end: s.end + row.step }))]);
      realKind = 'move';
    }
  }
  const head = [realKind, axis, row.rtl ? '1' : '0', row.overlap ? '1' : '0', row.ordered ? '1' : '0', `${row.min}:${row.max}:${row.step}:${row.minSize ?? 0}:${row.maxSize ?? 0}:${row.size ?? 0}`, row.frames.map((f) => f.join(':')).join(','), text(row.spans)];
  if (realKind === 'free') { cases.push([...head, `${args.span.id}:${args.span.track}:${args.span.start}:${args.span.end}`, String(isSpanFree(row.spans, args.span))]); continue; }
  const argsText = realKind === 'key' ? `${args.id};${args.key};${args.shift ? 1 : 0}` : realKind === 'update' ? `${args.id};${args.patch.start ?? ''};${args.patch.end ?? ''};${args.patch.track ?? ''}` : realKind === 'remove' ? args.id : realKind === 'value' ? `${args.track};${args.x};${args.y}` : realKind === 'style' ? `${args.lane ?? 0};${args.lanes ?? 0}` : `${args.on};${args.id};${args.track};${args.px},${args.py};${args.moves.map((m) => m.join(',')).join(' ')};${args.edge ?? ''};${args.end};${args.owner ? text(args.owner) : '-'}`;
  cases.push([...head, argsText, run({ ...row, kind: realKind === 'move' || realKind === 'resize' || realKind === 'draw' || realKind === 'click' ? 'drag' : realKind, args })]);
}
const messages = ['draw', 'move', 'resize', 'delete', 'cancel'].map((type) => spansMessage({ type, label: 'Standup' })).join(' ');

writeCorpus(mode, 'test/spans/spans-corpus.json', { upstream: pins.upstream, columns: ['kind: key, move, resize, draw, click, update, remove, value, style or free', 'axis', 'right to left', 'overlap allowed', 'tracks given in order', 'min:max:step:minSize:maxSize:size, 0 when not given', 'track frames left:top:width:height for mon, tue and wed', 'spans: id:track:start:end', 'key: id;key;shift, update: id;start;end;track, each empty when not given, remove: id, value: track;x;y, style: lane;lanes, 0 lanes for none, a pointer: on;id;track;pressX,pressY;moves x,y;edge;up, cancel or escape;the owner\'s spans set after the moves, free: the proposed span', 'spans after | what was announced | reason:action:id the set heard, the value or the style | the draft after the moves, > the draft after the owner\'s change; free: isSpanFree'], messages, cases }, 'spans:update');
console.log(`${cases.length} span changes, answered by upstream's createSpans and isSpanFree`);
