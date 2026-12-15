import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('viewport-corpus.mjs');
const { pins, src, done } = upstreamTree('viewport', checkout);
globalThis.window = { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout };
globalThis.document = {};
const { setAnnouncer } = await import(src('foundation/platform/announce.ts'));
const { createViewport } = await import(src('foundation/canvas/viewport.ts'));
done();

const { random, pick, chance, int } = seeded(20261201);
const heard = [];
setAnnouncer((text) => heard.push(text));
const cases = [];
const text = (value) => (Array.isArray(value) ? value.map(String).join(',') : String(value));
const add = (fields, answer) => cases.push([fields.map(text).join('\u001f'), String(answer)]);

function made(view, box, limits) {
  let state = { viewport: { x: view[0], y: view[1], zoom: view[2] } };
  const listeners = new Map();
  const surface = {
    clientHeight: box[3],
    ownerDocument: { defaultView: globalThis.window, addEventListener() {}, removeEventListener() {} },
    getBoundingClientRect: () => ({ left: box[0], top: box[1], width: box[2], height: box[3], right: box[0] + box[2], bottom: box[1] + box[3] }),
    setPointerCapture() {},
    toggleAttribute() {},
    addEventListener: (type, f) => listeners.set(type, f),
    removeEventListener: (type) => listeners.delete(type),
  };
  const api = createViewport({ store: { get: () => state, set: (next) => { state = { ...state, ...next }; } }, onDestroy() {} }, {
    key: 'viewport',
    surface: () => surface,
    ...(limits[0] === '-' ? {} : { minZoom: () => limits[0], maxZoom: () => limits[1] }),
  });
  return { api, fire: (type, event) => listeners.get(type)?.(event), get: () => state.viewport };
}
const shown = (v) => `${v.x},${v.y},${v.zoom}`;
const point = (p) => `${p.x},${p.y}`;
const rectText = (r) => `${r.left},${r.top},${r.right},${r.bottom}`;
const after = (changed, v) => (changed ? shown(v) : '-');

const coordinate = () => pick([0, 0, int(-400, 400), int(-2000, 2000), Number((random() * 800 - 400).toFixed(3)), Number((random() * 60 - 30).toFixed(1))]);
const zoomIn = (low, high) => Math.min(high, Math.max(low, pick([low, high, 1, 1, 0.5, 2, 1.25, 0.8, Number((low + random() * (high - low)).toFixed(4)), low + random() * (high - low)])));
const someBox = () => [pick([0, 0, int(0, 300), Number((random() * 200).toFixed(2))]), pick([0, 0, int(0, 300)]), pick([400, 800, 1200, int(200, 1400), Number((200 + random() * 900).toFixed(2))]), pick([300, 600, 720, int(150, 900)])];
const someLimits = () => (chance(0.7) ? ['-', '-'] : pick([[0.5, 2], [0.25, 8], [1, 1], [0.1, 4], [0.2, 3]]));
const zoomOf = (limits) => zoomIn(limits[0] === '-' ? 0.1 : limits[0], limits[0] === '-' ? 4 : limits[1]);
const someView = (limits) => [coordinate(), coordinate(), zoomOf(limits)];
const someRect = () => {
  const left = pick([0, int(-600, 1600), Number((random() * 1000 - 200).toFixed(2))]);
  const top = pick([0, int(-600, 1200), Number((random() * 800 - 200).toFixed(2))]);
  const width = pick([0, 0.5, 1, 40, 120, 800, 2400, int(1, 3000), Number((random() * 500).toFixed(2))]);
  const height = pick([0, 0.5, 1, 30, 90, 600, 1800, int(1, 2000), Number((random() * 400).toFixed(2))]);
  return [left, top, left + width, top + height];
};

function base(kind, view, box, limits) {
  return [kind, view, box, limits];
}

const makers = {
  canvas: ({ v, head, view, box, limits }) => {
    const at = [box[0] + coordinate(), box[1] + coordinate()];
    add([...head, at], point(v.api.toCanvas(at[0], at[1])));
  },
  screen: ({ v, head, view, box, limits }) => {
    const p = [coordinate(), coordinate()];
    add([...head, p], point(v.api.toScreen({ x: p[0], y: p[1] })));
  },
  rect: ({ v, head, view, box, limits }) => {
    const r = [box[0] + coordinate(), box[1] + coordinate(), pick([8, 24, 100, int(1, 400)]), pick([8, 24, 60, int(1, 300)])];
    add([...head, r], rectText(v.api.rectOf({ getBoundingClientRect: () => ({ left: r[0], top: r[1], right: r[0] + r[2], bottom: r[1] + r[3], width: r[2], height: r[3] }) })));
  },
  visible: ({ v, head, view, box, limits }) => {
    add(head, rectText(v.api.visible()));
  },
  set: ({ v, head, view, box, limits }) => {
    const next = chance(0.15) ? [...view] : [coordinate(), coordinate(), pick([zoomOf(limits), 0.01, 0.05, 6, 100, view[2]])];
    add([...head, next], after(v.api.setViewport({ x: next[0], y: next[1], zoom: next[2] }), v.get()));
  },
  pan: ({ v, head, view, box, limits }) => {
    const d = chance(0.1) ? [0, 0] : [coordinate(), coordinate()];
    add([...head, d], after(v.api.panBy(d[0], d[1]), v.get()));
  },
  zoomTo: ({ kind, v, head, view, box, limits }) => {
    const amount = kind === 'zoomTo' ? pick([zoomOf(limits), 100, 0.001, view[2], 1, 2.5]) : pick([1.25, 0.8, 1, 2, 0.5, 10, 0.01, Number((0.5 + random() * 2).toFixed(3))]);
    const at = chance(0.5) ? ['-', '-'] : [box[0] + coordinate(), box[1] + coordinate()];
    const where = at[0] === '-' ? undefined : { x: at[0], y: at[1] };
    add([...head, amount, at], after(kind === 'zoomTo' ? v.api.zoomTo(amount, where) : v.api.zoomBy(amount, where), v.get()));
  },
  zoomBy: (made) => makers.zoomTo(made),
  fit: ({ v, head, view, box, limits }) => {
    const r = someRect();
    const options = [pick(['-', 0, 16, 32, 48, 300]), pick(['-', 1, 2, 0.5, 4, 10])];
    const given = { ...(options[0] === '-' ? {} : { padding: options[0] }), ...(options[1] === '-' ? {} : { maxZoom: options[1] }) };
    add([...head, r, options], after(v.api.fit({ left: r[0], top: r[1], right: r[2], bottom: r[3] }, given), v.get()));
  },
  reveal: ({ v, head, view, box, limits }) => {
    const seen = v.api.visible();
  const near = () => {
      const w = pick([10, 40, 120, 500, 3000, int(1, 900)]);
      const h = pick([10, 30, 90, 400, 2000, int(1, 700)]);
      const left = pick([seen.left, seen.right - w, seen.left - w / 2, seen.right - w / 3, seen.left + int(-200, 600) / view[2], int(-1500, 2500)]);
      const top = pick([seen.top, seen.bottom - h, seen.top - h / 2, seen.bottom - h / 4, seen.top + int(-200, 500) / view[2], int(-1500, 2000)]);
      return [left, top, left + w, top + h];
    };
    const r = chance(0.2) ? someRect() : near();
    const padding = pick(['-', 0, 16, 24, 48]);
    add([...head, r, padding], after(v.api.reveal({ left: r[0], top: r[1], right: r[2], bottom: r[3] }, padding === '-' ? {} : { padding }), v.get()));
  },
  wheel: ({ v, head, view, box, limits }) => {
    const at = [box[0] + coordinate(), box[1] + coordinate()];
    const deltas = [pick([0, 0, 3, -3, 40, -120, Number((random() * 30 - 15).toFixed(2))]), pick([0, 4, -4, 100, -100, 53, -53, 240, -1.5, Number((random() * 200 - 100).toFixed(2))])];
    const modes = pick([0, 0, 0, 1, 2]);
    const keys = pick([[false, false], [false, false], [true, false], [false, true], [true, true]]);
    let prevented = false;
    v.api.wheel({ clientX: at[0], clientY: at[1], deltaX: deltas[0], deltaY: deltas[1], deltaMode: modes, ctrlKey: keys[0], metaKey: keys[1], preventDefault: () => { prevented = true; } });
    const answer = shown(v.get()) === shown({ x: view[0], y: view[1], zoom: view[2] }) ? '-' : shown(v.get());
    add([...head, at, deltas, modes, keys.map(Number)], `${answer}|${prevented ? 1 : 0}`);
  },
  key: ({ v, head, view, box, limits }) => {
    const key = pick(['+', '=', '-', '_', '0', '0', 'a', 'Enter', 'ArrowUp', '1', '+', '-']);
    const mods = pick([[0, 0, 0], [0, 0, 0], [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]]);
    heard.length = 0;
    let prevented = false;
    const handled = v.api.keydown({ key, altKey: !!mods[0], ctrlKey: !!mods[1], metaKey: !!mods[2], preventDefault: () => { prevented = true; } });
    const moved = shown(v.get()) !== shown({ x: view[0], y: view[1], zoom: view[2] });
    add([...head, key, mods], `${handled ? 1 : 0}|${prevented ? 1 : 0}|${moved ? shown(v.get()) : '-'}|${heard.join('/') || '-'}`);
  },
  drag: ({ v, head, view, box, limits }) => {
    const down = [box[0] + int(0, box[2]), box[1] + int(0, box[3])];
    const button = pick([0, 0, 0, 1, 2]);
    const moves = Array.from({ length: int(1, 5) }, () => [down[0] + int(-300, 300), down[1] + pick([0, int(-200, 200), Number((random() * 50).toFixed(2))])]);
    v.api.pointerdown({ pointerId: 1, pointerType: 'mouse', button, clientX: down[0], clientY: down[1], preventDefault() {} });
    const seen = moves.map(([x, y]) => { v.fire('pointermove', { pointerId: 1, clientX: x, clientY: y }); return shown(v.get()); });
    v.fire('pointerup', { pointerId: 1 });
    add([...head, down, button, moves.map(([x, y]) => `${x}:${y}`).join(';')], seen.join(';'));
  },
  style: ({ kind, v, view }) => {
    add([kind, view], v.api.style({ viewport: { x: view[0], y: view[1], zoom: view[2] } }));
  },
};

function one(kind) {
  const limits = someLimits();
  const view = someView(limits);
  const box = someBox();
  const v = made(view, box, limits);
  const head = base(kind, view, box, limits);
  makers[kind]({ kind, v, head, view, box, limits });
}

const kinds = ['canvas', 'screen', 'rect', 'visible', 'set', 'pan', 'zoomTo', 'zoomBy', 'fit', 'reveal', 'wheel', 'key', 'drag', 'style'];
for (const kind of kinds) for (let n = 0; n < (['wheel', 'key', 'fit', 'reveal', 'zoomTo', 'zoomBy'].includes(kind) ? 90 : 45); n += 1) one(kind);

{
  const v = made([0, 0, 1], [0, 0, 400, 300], ['-', '-']);
  v.api.setViewport({ x: 50, y: 20, zoom: 2 });
  add(['canvas', [50, 20, 2], [0, 0, 400, 300], ['-', '-'], [150, 120]], point(v.api.toCanvas(150, 120)));
  add(['screen', [50, 20, 2], [0, 0, 400, 300], ['-', '-'], [50, 50]], point(v.api.toScreen({ x: 50, y: 50 })));
  add(['visible', [50, 20, 2], [0, 0, 400, 300], ['-', '-']], rectText(v.api.visible()));
  const f = made([0, 0, 1], [0, 0, 400, 300], ['-', '-']);
  add(['fit', [0, 0, 1], [0, 0, 400, 300], ['-', '-'], [0, 0, 800, 600], [0, '-']], after(f.api.fit({ left: 0, top: 0, right: 800, bottom: 600 }, { padding: 0 }), f.get()));
  const r = made([0, 0, 1], [0, 0, 400, 300], ['-', '-']);
  add(['reveal', [0, 0, 1], [0, 0, 400, 300], ['-', '-'], [450, 10, 500, 40], 0], after(r.api.reveal({ left: 450, top: 10, right: 500, bottom: 40 }, { padding: 0 }), r.get()));
  const e = made([7.77, 0, 0.3], [0, 0, 400, 300], ['-', '-']);
  const seen = e.api.visible();
  const edge = [seen.left + 16 / 0.3, seen.top + 16 / 0.3, seen.right - 16 / 0.3, seen.top + 16 / 0.3 + 10];
  add(['reveal', [7.77, 0, 0.3], [0, 0, 400, 300], ['-', '-'], edge, 16], after(e.api.reveal({ left: edge[0], top: edge[1], right: edge[2], bottom: edge[3] }, { padding: 16 }), e.get()));
}

writeCorpus(mode, 'test/viewport/viewport-corpus.json', {
  upstream: pins.upstream,
  columns: ['inputs: a kind and its fields, joined by U+001F: the viewport x,y,zoom, the surface left,top,width,height, its minZoom,maxZoom (- for the defaults), then canvas: a client point; screen: a canvas point; rect: an element box left,top,width,height; set: the viewport asked for; pan: dx,dy; zoomTo and zoomBy: the zoom or factor and the client point (- for the centre); fit: the rect left,top,right,bottom and padding,maxZoom (- for the default); reveal: the rect and padding; wheel: the client point, deltaX,deltaY, deltaMode and ctrl,meta; key: the key and alt,ctrl,meta; drag: the press, its button and the moves x:y; style: the viewport alone', 'answer: the point or rect; the viewport after a change, x,y,zoom, or - when nothing changed; wheel: that and 1 when it prevented the scroll; key: handled, prevented, the viewport and what it announced; drag: the viewport after each move; style: the world style'],
  cases,
}, 'node viewport-corpus.mjs --write <checkout>');
console.log(`${cases.length} cases, answered by upstream's createViewport`);
