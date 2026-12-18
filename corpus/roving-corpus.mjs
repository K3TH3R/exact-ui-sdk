import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('roving-corpus.mjs');
const { pins, src, done } = upstreamTree('roving', checkout);
let rtl = false;
globalThis.window = {};
globalThis.document = {};
globalThis.getComputedStyle = () => ({ direction: rtl ? 'rtl' : 'ltr' });
const { createRovingFocus } = await import(src('foundation/focus/roving-focus.ts'));
const { rovingStop } = await import(src('foundation/focus/collection.ts'));
done();

class Item {
  constructor(doc, at) { this.ownerDocument = doc; this.at = at; this.isConnected = true; this.parentNode = null; }
  addEventListener() {}
  removeEventListener() {}
  focus() { this.ownerDocument.activeElement = this; }
  compareDocumentPosition(other) { return other.at > this.at ? 4 : 2; }
}
const keydown = (items, from, key, orientation, loop, alt, mod, meta) => {
  let state = { stop: null };
  const store = { get: () => state, set: (next) => { state = { ...state, ...next }; }, subscribe: () => () => {} };
  const group = createRovingFocus({ store, onDestroy: () => {} }, {
    slot: 'item', key: 'stop', orientation: () => orientation, loop: () => loop,
    disabled: ({ props }) => props.disabled, focusable: ({ props }) => props.focusable, preferred: ({ props }) => props.preferred,
  });
  const doc = { activeElement: null, body: null };
  const els = new Map(items.map((item, at) => [item.key, new Item(doc, at)]));
  for (const item of items) group.bind(els.get(item.key), { key: item.key, props: item });
  const el = els.get(from) ?? new Item(doc, items.length);
  doc.activeElement = el;
  const event = { key, altKey: alt, ctrlKey: mod && !meta, metaKey: mod && meta, shiftKey: false, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  return group.keydown(event, el)?.key;
};
const { pick, chance, int } = seeded(20261129);
const KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageDown', 'Enter', 'a', 'Tab'];
const itemText = (item) => `${item.key}.${item.disabled ? 'd' : ''}${item.focusable ? '' : 'h'}${item.preferred ? 'p' : ''}`;
const cases = [];
while (cases.length < 600) {
  const items = Array.from({ length: int(0, 8) }, (_, k) => ({ key: `i${k}`, disabled: chance(0.2), focusable: !chance(0.15), preferred: chance(0.15) }));
  const keys = items.map((item) => item.key);
  const remembered = chance(0.4) ? pick([...keys, 'gone', '']) : '';
  const from = chance(0.9) && keys.length ? pick(keys) : 'gone';
  const key = pick(KEYS);
  const orientation = pick(['vertical', 'horizontal', 'both']);
  rtl = chance(0.3);
  const loop = chance(0.4);
  const alt = chance(0.06);
  const mod = chance(0.08);
  cases.push([items.map(itemText).join(','), remembered, rovingStop(items, remembered || null) ?? '', from, key, orientation, rtl ? '1' : '0', loop ? '1' : '0', alt ? '1' : '0', mod ? '1' : '0', keydown(items, from, key, orientation, loop, alt, mod, cases.length % 2 === 1) ?? '']);
}
writeCorpus(mode, 'test/roving/roving-corpus.json', { upstream: pins.upstream, columns: ['items', 'remembered', 'stop', 'from', 'key', 'orientation', 'rtl', 'loop', 'alt', 'mod', 'to'], cases }, 'roving:update');
console.log(`${cases.length} groups and key presses, answered by upstream's createRovingFocus keydown and rovingStop`);
