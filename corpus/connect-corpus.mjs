import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('connect-corpus.mjs');
const { pins, src, done } = upstreamTree('connect', checkout);
globalThis.window = { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout };
globalThis.document = {};
const { setAnnouncer } = await import(src('foundation/platform/announce.ts'));
const { createConnect, connectMessage } = await import(src('foundation/canvas/connect.ts'));
done();

const { random, pick, chance, int } = seeded(20261202);
const heard = [];
setAnnouncer((text) => heard.push(text));
const cases = [];
const add = (fields, answer) => cases.push([fields.map(String).join('\u001f'), String(answer)]);

function fakeDocument() {
  const listeners = new Map();
  const frames = [];
  const view = { requestAnimationFrame: (f) => { frames.push(f); return frames.length; }, cancelAnimationFrame: () => {}, addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout };
  return {
    defaultView: view,
    pointerLockElement: null,
    addEventListener: (type, listener) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(listener); },
    removeEventListener: (type, listener) => listeners.get(type)?.delete(listener),
    dispatch: (type, event) => { for (const listener of [...(listeners.get(type) ?? [])]) listener(event); while (frames.length) frames.shift()(); },
  };
}

const draftText = (d) => (d ? `${d.from}>${d.to ?? ''}@${d.x},${d.y}${d.keyboard ? 'k' : 'p'}` : '-');
const portsText = (ports) => ports.map((p) => `${p.key}:${p.rect.join(':')}`).join(',');

function board(ports, allowed, accept, radius) {
  const doc = fakeDocument();
  const els = ports.map((port, index) => ({ isConnected: true, index, ownerDocument: doc, setPointerCapture() {}, hasPointerCapture: () => false, compareDocumentPosition: (later) => (later.index > index ? 4 : 2), getBoundingClientRect: () => ({ left: port.rect[0], top: port.rect[1], width: port.rect[2], height: port.rect[3], right: port.rect[0] + port.rect[2], bottom: port.rect[1] + port.rect[3] }) }));
  let state = { connecting: null };
  const calls = [];
  const api = createConnect({ store: { get: () => state, set: (next) => { state = { ...state, ...next }; } }, onDestroy() {}, parts: () => ports.map((port, i) => ({ slot: 'port', key: port.key, el: els[i], props: {} })) }, {
    slot: 'port',
    draft: 'connecting',
    canConnect: (from, to) => allowed(from, to),
    ...(radius === undefined ? {} : { radius: () => radius }),
    connect: (from, to, details) => { calls.push(`${from}>${to}:${details.reason}`); return accept; },
  });
  return { api, doc, els, calls, get: () => state.connecting, put: (d) => { state = { connecting: d }; } };
}

const kinds = ['a', 'b', 'c', 'd', 'e', 'f'];
function someBoard() {
  const count = int(2, 9);
  const names = [];
  const ports = [];
  for (let i = 0; i < count; i += 1) {
    const node = kinds[int(0, kinds.length - 1)];
    const side = pick(['out', 'in', 'in']);
    let key = `${node}.${side}`;
    if (names.includes(key)) key = `${key}${i}`;
    if (chance(0.05)) key = `${node} ${side}/${i}`;
    names.push(key);
    const size = pick([8, 8, 12, 16]);
    ports.push({ key, rect: [pick([int(0, 600), int(0, 60) * 10, Number((random() * 500).toFixed(2))]), pick([int(0, 400), int(0, 40) * 10]), size, size] });
  }
  const rule = pick(['out-in', 'out-in', 'any', 'none', 'pairs', 'other-node']);
  const pairs = new Set(names.flatMap((a) => names.filter((b) => a !== b && chance(0.4)).map((b) => `${a}>${b}`)));
  const allowed = (from, to) => rule === 'any' ? true : rule === 'none' ? false : rule === 'pairs' ? pairs.has(`${from}>${to}`) : rule === 'other-node' ? from.split(/[. ]/)[0] !== to.split(/[. ]/)[0] : from.includes('out') && to.includes('in');
  return { ports, allowed };
}
const reachable = (ports, allowed, from) => ports.filter((p) => p.key !== from && allowed(from, p.key)).map((p) => p.key).join(',');
const centre = (p) => [p.rect[0] + p.rect[2] / 2, p.rect[1] + p.rect[3] / 2];

function keyboardRun() {
  const { ports, allowed } = someBoard();
  const accept = chance(0.75);
  const b = board(ports, allowed, accept);
  const from = pick(ports).key;
  const head = (kind, d, extra) => [kind, portsText(ports), reachable(ports, allowed, d?.from ?? from), accept ? 1 : 0, draftText(d), ...extra];
  heard.length = 0;
  const started = b.api.start(from);
  add([...head('start', null, [from])], `${started ? 1 : 0}|${draftText(b.get())}|${heard.join('/') || '-'}`);
  if (!started) return;
  for (let step = 0; step < int(1, 7) && b.get(); step += 1) {
    const before = b.get();
    heard.length = 0;
    b.calls.length = 0;
    if (chance(0.15)) {
      const to = pick([...ports.map((p) => p.key), null]);
      const ok = b.api.target(to);
      add([...head('target', before, [to ?? '-'])], `${ok ? 1 : 0}|${draftText(b.get())}|${heard.join('/') || '-'}`);
      continue;
    }
    if (chance(0.1)) {
      const key = pick(ports).key;
      add([...head('role', before, [key])], b.api.role({ connecting: before }, key) ?? '-');
      continue;
    }
    const key = pick(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'Enter', ' ', 'Escape', 'Tab', 'a']);
    let prevented = false;
    const handled = b.api.keydown({ key, preventDefault: () => { prevented = true; } });
    add([...head('key', before, [key])], `${handled ? 1 : 0}|${prevented ? 1 : 0}|${draftText(b.get())}|${b.calls.join('/') || '-'}|${heard.join('/') || '-'}`);
  }
  if (b.get()) {
    const before = b.get();
    heard.length = 0;
    b.calls.length = 0;
    if (chance(0.5)) {
      const ok = b.api.commit();
      add([...head('commit', before, [])], `${ok ? 1 : 0}|${draftText(b.get())}|${b.calls.join('/') || '-'}|${heard.join('/') || '-'}`);
    } else {
      b.api.cancel();
      add([...head('cancel', before, [])], `${draftText(b.get())}|${heard.join('/') || '-'}`);
    }
  }
}

function dragRun() {
  const { ports, allowed } = someBoard();
  const accept = chance(0.75);
  const radius = pick([28, 28, 48, 12]);
  const b = board(ports, allowed, accept, radius === 28 && chance(0.5) ? undefined : radius);
  const index = int(0, ports.length - 1);
  const from = ports[index].key;
  const targets = ports.filter((p) => p.key !== from && allowed(from, p.key));
  const [sx, sy] = centre(ports[index]);
  const moves = Array.from({ length: int(0, 5) }, () => {
    if (targets.length && chance(0.5)) {
      const [tx, ty] = centre(pick(targets));
      return [tx + pick([0, int(-radius, radius), radius, radius + 1]), ty + pick([0, int(-20, 20)])];
    }
    return [sx + int(-300, 300), sy + int(-200, 200)];
  });
  const end = pick(['up', 'up', 'up', 'cancel', 'escape', 'released']);
  heard.length = 0;
  const pointer = (x, y, extra = {}) => ({ clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, defaultPrevented: false, preventDefault() {}, stopPropagation() {}, ...extra });
  b.api.pointerdown(pointer(sx, sy), from, b.els[index]);
  const drafts = [draftText(b.get())];
  for (const [x, y] of moves) { b.doc.dispatch('pointermove', pointer(x, y)); drafts.push(draftText(b.get())); }
  const [lx, ly] = moves.at(-1) ?? [sx, sy];
  if (end === 'up') b.doc.dispatch('pointerup', pointer(lx, ly, { buttons: 0 }));
  else if (end === 'cancel') b.doc.dispatch('pointercancel', pointer(lx, ly, { buttons: 0 }));
  else if (end === 'escape') b.doc.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {} });
  else b.doc.dispatch('pointermove', pointer(lx, ly, { buttons: 0 }));
  add(['drag', portsText(ports), reachable(ports, allowed, from), accept ? 1 : 0, from, radius, `${sx}:${sy}`, moves.map(([x, y]) => `${x}:${y}`).join(';'), end], `${drafts.join(';')}|${draftText(b.get())}|${b.calls.join('/') || '-'}|${heard.join('/') || '-'}`);
}

for (let n = 0; n < 260; n += 1) keyboardRun();
for (let n = 0; n < 220; n += 1) dragRun();

{
  const ports = [{ key: 'a.out', rect: [96, 46, 8, 8] }, { key: 'b.in', rect: [296, 46, 8, 8] }, { key: 'c.in', rect: [96, 196, 8, 8] }];
  const allowed = (_from, to) => to.endsWith('.in');
  const b = board(ports, allowed, true);
  const head = (kind, extra) => [kind, portsText(ports), reachable(ports, allowed, 'a.out'), 1, draftText(b.get()), ...extra];
  heard.length = 0;
  add(head('start', ['a.out']), `${b.api.start('a.out') ? 1 : 0}|${draftText(b.get())}|${heard.join('/') || '-'}`);
  for (const key of ['ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter']) {
    const before = head('key', [key]);
    heard.length = 0;
    b.calls.length = 0;
    let prevented = false;
    const handled = b.api.keydown({ key, preventDefault: () => { prevented = true; } });
    add(before, `${handled ? 1 : 0}|${prevented ? 1 : 0}|${draftText(b.get())}|${b.calls.join('/') || '-'}|${heard.join('/') || '-'}`);
  }
}

const label = (key) => `Port ${key.toUpperCase()}`;
for (const [type, from, to] of [['start', 'a.out', ''], ['target', 'a.out', 'b.in'], ['connect', 'a.out', 'b.in'], ['cancel', 'a.out', ''], ['start', 'x y/1', ''], ['connect', 'synth', 'ch3']]) {
  add(['message', type, from, to], connectMessage(to ? { type, from, to } : { type, from }, label));
}

writeCorpus(mode, 'test/connect/connect-corpus.json', {
  upstream: pins.upstream,
  columns: ['inputs: a kind and its fields, joined by U+001F. start, target, key, role, commit and cancel: the ports key:left:top:width:height in client px in document order, the keys the draft\'s source can connect to, 1 when connect accepts, the draft before (from>to@x,y and k for the keyboard or p for a pointer, - for none), then start: the port; target: the port or - for none; key: the key; role: the port; drag: the ports, the keys the source can connect to, 1 when connect accepts, the source, the radius, the press x:y, the moves x:y and how it ends: up, cancel, escape or a move with no button down (released); message: the type, from and to, with labels Port and the key in capitals', 'answer: start and target: whether it went, the draft after and what it announced; key: handled, prevented, the draft after, the connect call from>to:reason and what it announced; role: the role or -; commit: what it returned, the draft, the call and what it announced; cancel: the draft and what it announced; drag: the draft after the press and each move, the draft at the end, the call and what it announced; message: the text'],
  cases,
}, 'node connect-corpus.mjs --write <checkout>');
console.log(`${cases.length} cases, answered by upstream's createConnect and connectMessage`);
