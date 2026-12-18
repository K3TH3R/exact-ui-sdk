import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('selection-corpus.mjs');
const { pins, src, done } = upstreamTree('selection', checkout);
const { createStore } = await import(src('foundation/kernel/store.ts'));
const { createSelection } = await import(src('foundation/selection/selection-model.ts'));
done();

const { pick, chance, int, random } = seeded(20261205);
const KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const why = { reason: 'item-press' };
const sameSet = (a, b) => a.length === b.length && a.every((key) => b.includes(key));
const shuffled = (items) => items.map((item) => [random(), item]).sort((x, y) => x[0] - y[0]).map(([, item]) => item);

function run(order, multiple, locked, initial, steps) {
  const store = createStore({ value: initial }, []);
  let refuse = false;
  const selection = createSelection({ store, options: () => ({}), onDestroy: () => {} }, {
    key: 'value',
    set: (value) => (refuse ? false : (store.set({ value }), true)),
    order: () => order,
    multiple: () => multiple,
    selectable: (key) => !locked.includes(key),
  });
  return steps.map((step) => {
    refuse = step.startsWith('!');
    const [kind, ...rest] = step.replace(/^!/, '').split('.');
    if (kind === 'c') selection.choose(rest[0], why);
    else if (kind === 't') selection.toggle(rest[0], why);
    else if (kind === 'e') selection.extend(rest[0], { ...why, from: rest[1] === '-' ? null : rest[1], additive: rest[2] === '1' });
    else if (kind === 'a') selection.toggleAll(why);
    else if (kind === 's') selection.setAnchor(rest[0] === '-' ? null : rest[0]);
    else if (kind === 'o') store.set({ value: rest[0] === '' ? [] : rest[0].split(',') });
    refuse = false;
    return `${store.get().value.join(',')}|${selection.anchor() ?? '-'}`;
  });
}

const cases = [];
const seen = new Set();
const add = (order, multiple, locked, initial, steps) => {
  const row = [order.join(','), multiple ? '1' : '0', locked.join(','), initial.join(','), steps.join('~')];
  const key = row.join('\u001f');
  if (seen.has(key)) return;
  seen.add(key);
  cases.push([...row, run(order, multiple, locked, initial, steps).join('~')]);
};

add(['a', 'b', 'c', 'd', 'e'], true, ['d'], [], ['c.b', 't.c', 't.b', 'a', 'a']);
add(['a', 'b', 'c', 'd', 'e'], true, ['d'], [], ['c.a', 't.c', 'e.e.-.1', 'e.a.-.1', 'e.e.-.0']);
add(['a', 'b', 'c', 'd', 'e'], true, ['d'], [], ['c.a', 'o.e', '!c.b']);
add(['a', 'b', 'c', 'd', 'e'], false, ['d'], [], ['e.c.-.1', 'a', 't.c']);
add(['r1', 'r2', 'r3', 'r4', 'r5', 'r6'], true, [], [], ['t.r1', 's.r4', 'e.r5.-.1', 's.-']);
add(['a', 'b', 'c', 'd', 'e'], true, [], [], ['t.a', 't.b', 'o.b,a', 'e.e.-.1']);
add(['a', 'b', 'c'], true, [], [], ['e.c.a.1', 'e.a.-.1', '!t.b', 'e.c.-.1']);
add(['a', 'b', 'c'], true, [], ['b'], ['e.c.-.1', '!a', 'a', 'e.a.-.1']);

while (cases.length < 600) {
  const order = KEYS.slice(0, int(1, 8));
  const multiple = chance(0.75);
  const locked = order.filter(() => chance(0.15));
  const outsideKeys = chance(0.15) ? ['z'] : [];
  const initial = chance(0.6) ? [] : shuffled(order.filter(() => chance(0.3)));
  const history = [initial];
  const steps = [];
  let value = initial;
  for (let n = int(2, 9); n > 0; n -= 1) {
    const roll = int(0, 99);
    const refused = chance(0.15) ? '!' : '';
    const key = chance(0.08) ? 'z' : pick(order);
    let step;
    if (roll < 22) step = `${refused}c.${key}`;
    else if (roll < 46) step = `${refused}t.${key}`;
    else if (roll < 70) step = `${refused}e.${key}.${chance(0.5) ? '-' : pick(order)}.${chance(0.75) ? '1' : '0'}`;
    else if (roll < 80) step = `${refused}a`;
    else if (roll < 88) step = `s.${chance(0.2) ? '-' : pick(order)}`;
    else {
      const next = chance(0.4) && value.length > 1 ? shuffled(value) : shuffled([...order, ...outsideKeys].filter(() => chance(0.3)));
      if (!sameSet(next, value) && history.some((earlier) => sameSet(earlier, next))) continue;
      step = `o.${next.join(',')}`;
    }
    steps.push(step);
    if (step.startsWith('!')) {
      const asked = run(order, multiple, locked, initial, [...steps.slice(0, -1), step.slice(1)]).at(-1).split('|')[0];
      history.push(asked === '' ? [] : asked.split(','));
    }
    const after = run(order, multiple, locked, initial, steps).at(-1).split('|')[0];
    value = after === '' ? [] : after.split(',');
    if (!history.some((earlier) => sameSet(earlier, value))) history.push(value);
  }
  add(order, multiple, locked, initial, steps);
}

writeCorpus(mode, 'test/selection/selection-corpus.json', { upstream: pins.upstream, columns: ['order', 'multiple', 'keys that cannot be selected', 'initial value', 'steps', 'value|anchor after each step'], cases }, 'selection:update');
console.log(`${cases.length} selection sequences, answered by upstream's createSelection`);
