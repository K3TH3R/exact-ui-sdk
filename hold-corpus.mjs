import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('hold-corpus.mjs');
const { pins, src, done } = upstreamTree('hold', checkout);
let micro = [];
globalThis.queueMicrotask = (f) => micro.push(f);
let now = 0;
let timers = [];
let nextId = 1;
const clock = {
  setTimeout: (f, ms = 0) => { const id = nextId++; timers.push({ id, at: now + ms, f }); return id; },
  clearTimeout: (id) => { timers = timers.filter((t) => t.id !== id); },
  advance: (ms) => {
    const end = now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at || a.id - b.id);
      const next = timers[0];
      if (!next || next.at > end) break;
      timers.shift();
      now = next.at;
      next.f();
      flush();
    }
    now = end;
  },
};
const flush = () => { while (micro.length) micro.shift()(); };
function target() {
  const listeners = [];
  return {
    listeners,
    addEventListener: (type, listener, options) => listeners.push({ type, listener, capture: options === true || !!options?.capture }),
    removeEventListener: (type, listener, options) => { const capture = options === true || !!options?.capture; const at = listeners.findIndex((l) => l.type === type && l.listener === listener && l.capture === capture); if (at >= 0) listeners.splice(at, 1); },
  };
}
globalThis.window = { ...target(), setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout };
globalThis.document = {};
const { bindHold } = await import(src('foundation/direct-manipulation/hold.ts'));
const { bindRepeat } = await import(src('foundation/direct-manipulation/repeat.ts'));
done();

const { pick, chance, int } = seeded(20261216);

function world() {
  now = 0;
  timers = [];
  micro = [];
  const view = { ...target(), setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout };
  const doc = { ...target(), defaultView: view, activeElement: null };
  const attrs = new Set();
  const el = { ...target(), ownerDocument: doc, style: { setProperty() {}, removeProperty() {} }, setAttribute: (n) => attrs.add(n), removeAttribute: (n) => attrs.delete(n), hasAttribute: (n) => attrs.has(n), getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 40 }), contains: (n) => n === el };
  const fire = (path, type, event) => {
    let stopped = false;
    const ev = { type, defaultPrevented: false, preventDefault() { ev.defaultPrevented = true; }, stopPropagation() { stopped = true; }, ...event };
    for (const [node, capture] of path) {
      if (stopped) break;
      for (const l of [...node.listeners]) if (l.type === type && l.capture === capture && node.listeners.includes(l)) l.listener(ev);
    }
    flush();
    return ev;
  };
  const onEl = (type, event) => fire([[doc, true], [el, false], [doc, false]], type, { target: el, ...event });
  const onDoc = (type, event) => fire([[doc, true], [doc, false]], type, { target: doc, ...event });
  el.click = () => onEl('click', { detail: 0, pointerId: -1 });
  el.focus = () => { doc.activeElement = el; };
  el.blur = () => { if (doc.activeElement === el) { doc.activeElement = null; fire([[el, false]], 'blur', { target: el }); } };
  return { view, doc, el, onEl, onDoc, attrs };
}

const pointer = (kind, x, y, extra = {}) => ({ pointerId: 1, pointerType: kind, isPrimary: true, button: 0, buttons: 1, clientX: x, clientY: y, ...extra });

function bind(w, row, log, state) {
  const refuse = (input) => row.refuse !== '-' && input === row.refuse;
  const common = { delay: row.delay, disabled: () => state.disabled, onPress: ({ input }) => { if (row.kind === 'hold') log.push(`p:${input}`); return refuse(input) ? false : undefined; } };
  if (row.keys === 'none') common.keys = [];
  if (row.kind === 'hold') bindHold(w.el, { ...common, repeat: row.repeat || undefined, tolerance: row.tolerance, onHold: ({ count }) => { log.push(`h${count}`); }, onEnd: ({ held, canceled }) => log.push(`e:${held ? 1 : 0}${canceled ? 1 : 0}`) });
  else bindRepeat(w.el, { ...common, repeat: row.repeat, onStep: ({ count, input }) => { log.push(`s${count}:${input}`); }, onEnd: ({ count, input }) => log.push(`E${count}:${input}`) });
}

function keyed(w, type, key, extra, clicks) {
  const event = w.onEl(type, { key: key === 'Space' ? ' ' : key, ...extra });
  if (!event.defaultPrevented && key === clicks && w.doc.activeElement === w.el) w.el.click();
}

function windowBlur(w) {
  for (const l of [...w.view.listeners]) if (l.type === 'blur') l.listener({ type: 'blur' });
  flush();
}

const handlers = {
  d: (w, s, [a, b, c]) => { s.kind = a; s.at = [Number(b), Number(c)]; w.onEl('pointerdown', pointer(s.kind, s.at[0], s.at[1])); },
  r: (w, s) => w.onEl('pointerdown', pointer('mouse', s.at[0], s.at[1], { button: 2 })),
  m: (w, s, [a, b, c]) => { s.at = [Number(a), Number(b)]; w.onDoc('pointermove', pointer(s.kind, s.at[0], s.at[1], { buttons: Number(c), button: -1 })); },
  u: (w, s) => w.onDoc('pointerup', pointer(s.kind, s.at[0], s.at[1], { buttons: 0 })),
  c: (w, s) => w.onDoc('pointercancel', pointer(s.kind, s.at[0], s.at[1], { buttons: 0, button: -1 })),
  k: (w, s, [a, b]) => keyed(w, 'keydown', a, { repeat: b === 'r', altKey: false, ctrlKey: false, metaKey: false }, 'Enter'),
  ku: (w, s, [a]) => keyed(w, 'keyup', a, {}, 'Space'),
  e: (w) => w.onDoc('keydown', { key: 'Escape' }),
  bl: (w) => w.el.blur(),
  wb: (w) => windowBlur(w),
  w: (w, s, [a]) => clock.advance(Number(a)),
  x: (w) => w.onEl('click', { detail: 0, pointerId: -1 }),
  dis: (w, s) => { s.disabled = true; },
  en: (w, s) => { s.disabled = false; },
};

function play(row) {
  const w = world();
  const log = [];
  const state = { disabled: false, kind: 'mouse', at: [10, 10] };
  w.el.addEventListener('click', () => log.push('C'));
  bind(w, row, log, state);
  w.el.focus();
  return row.events.map((event) => {
    const before = log.length;
    const [name, ...args] = event.split(':');
    handlers[name](w, state, args);
    return log.slice(before).join(',') || '-';
  });
}

const pointerScript = (kindOf, repeat) => {
  const events = [`d:${kindOf}:${int(10, 90)}:${int(5, 35)}`];
  for (let n = int(1, 6); n > 0; n -= 1) {
    const e = pick(['w', 'w', 'w', 'm', 'm', 'u', 'c', 'e', 'bl', 'wb', 'dis', 'en', 'x', 'r']);
    if (e === 'x' && repeat) continue;
    if (e === 'w') events.push(`w:${pick([50, 100, 200, 299, 300, 400, 450, 500, 600])}`);
    else if (e === 'm') events.push(`m:${pick([int(0, 100), int(-50, 200)])}:${pick([int(0, 40), int(-30, 80)])}:${kindOf === 'mouse' && chance(0.1) ? 0 : 1}`);
    else events.push(e);
    if (e === 'u' || e === 'c') break;
  }
  events.push(`w:${pick([50, 300, 500])}`);
  if (chance(0.5)) events.push('x');
  return events;
};
const keyScript = () => {
  const key = pick(['Space', 'Enter']);
  const events = [`k:${key}`];
  for (let n = int(0, 4); n > 0; n -= 1) {
    const e = pick(['w', 'w', 'w', 'kr', 'dis']);
    if (e === 'w') events.push(`w:${pick([50, 100, 200, 300, 400, 500, 600])}`);
    else if (e === 'kr') events.push(`k:${key}:r`);
    else events.push(e);
  }
  const ending = pick(['ku', 'ku', 'e', 'bl', 'wb']);
  events.push(ending === 'ku' ? `ku:${key}` : ending);
  if (chance(0.4)) events.push(`w:${pick([50, 300])}`);
  if (ending !== 'ku' && ending !== 'bl' && chance(0.5)) events.push(`ku:${key}`);
  if (chance(0.4)) events.push('x');
  return events;
};

const cases = [];
while (cases.length < 600) {
  const kind = chance(0.5) ? 'hold' : 'repeat';
  const row = { kind, delay: kind === 'hold' ? pick([300, 500, 800]) : pick([300, 400]), repeat: kind === 'hold' ? pick([0, 0, 50, 100]) : pick([50, 60, 100]), tolerance: pick([10, 10, 25]), keys: chance(0.15) ? 'none' : 'default', refuse: pick(['-', '-', '-', 'mouse', 'touch', 'keyboard']) };
  const input = pick(['mouse', 'mouse', 'touch', 'pen', 'keyboard', 'keyboard', 'click']);
  row.events = input === 'keyboard' ? keyScript() : input === 'click' ? ['x', ...(chance(0.5) ? ['w:500'] : [])] : pointerScript(input, kind === 'repeat');
  cases.push([kind, String(row.delay), String(row.repeat), String(row.tolerance), row.keys, row.refuse, row.events.join(' '), play(row).join(' ~ ')]);
}

writeCorpus(mode, 'test/hold/hold-corpus.json', { upstream: pins.upstream, columns: ['kind: hold or repeat', 'delay', 'repeat, 0 for none', 'tolerance, hold only', 'keys: default or none', 'input onPress refuses, - for none', 'events: d:kind:x:y press, r a right-button press, m:x:y:buttons, u lift, c cancel, k:key[:r] keydown, ku:key keyup, e Escape, bl the button\'s blur, wb the window\'s blur, w:ms, x a click with no press, dis and en the caller\'s disabled', 'what each event caused: p:input onPress, hN onHold, e:held canceled onEnd, sN:input onStep, EN:input onEnd, C a click on the button, - nothing'], cases }, 'hold:update');
console.log(`${cases.length} presses, answered by upstream's bindHold and bindRepeat`);
