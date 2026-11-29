import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('input-history-corpus.mjs');
const { pins, src, done } = upstreamTree('input-history', checkout);
const { createInputHistory } = await import(src('foundation/text/input-history.ts'));
done();

const { pick, chance, int } = seeded(20261129);
const TEXTS = ['one', 'two', 'three', 'hello', 'ls -la', 'git push', '', 'draft', 'two!', 'four'];
const play = (keyed, initial, steps) => {
  let messages = initial.map(([id, text]) => ({ id, text }));
  let nextId = messages.length;
  let made = messages.map((m) => m.text);
  const removed = [];
  let text = '';
  let shown = { id: 'typed', text: '' };
  let edge = true;
  let cancel = false;
  const history = createInputHistory({
    entries: () => (keyed ? messages.map((m) => ({ ...m })) : made),
    read: () => (keyed ? shown : text),
    write: (next) => {
      if (cancel) return false;
      if (keyed) { shown = next; text = next.text; } else text = next;
    },
    atEdge: () => edge,
    ...(keyed ? { getEntryKey: (m) => m.id } : {}),
  });
  const answers = [];
  for (const step of steps) {
    const [kind, ...rest] = step.split('.');
    if (kind === 'k') {
      const [key, modified, composing, atEdge, refused] = rest;
      edge = atEdge === '1';
      cancel = refused === '1';
      let prevented = false;
      const moved = history.keydown({ key, altKey: modified === '1', ctrlKey: false, metaKey: false, shiftKey: false, isComposing: composing === '1', defaultPrevented: false, target: null, preventDefault: () => { prevented = true; } });
      answers.push(`${moved ? 1 : 0}${prevented ? 1 : 0}:${text}`);
      cancel = false;
      continue;
    }
    if (kind === 't') {
      text = rest.join('.');
      shown = { id: 'typed', text };
    } else if (kind === 'a') {
      messages = [...messages, { id: `m${nextId++}`, text: rest.join('.') }];
      made = messages.map((m) => m.text);
    } else if (kind === 'r') {
      made = [...made];
    } else if (kind === 'x') {
      const at = Number(rest[0]);
      messages = messages.map((m, i) => (i === at ? { ...m, text: rest.slice(1).join('.') } : m));
      made = messages.map((m) => m.text);
    } else if (kind === 'd') {
      const at = Number(rest[0]);
      removed.push([at, messages[at]]);
      messages = messages.filter((_, i) => i !== at);
      made = messages.map((m) => m.text);
    } else if (kind === 'u') {
      const [at, message] = removed.pop();
      messages = [...messages.slice(0, at), message, ...messages.slice(at)];
      made = messages.map((m) => m.text);
    } else {
      history.reset();
    }
    answers.push(`00:${text}`);
  }
  return [keyed ? '1' : '0', initial.map(([id, t]) => `${id}=${t}`).join('|'), steps.join('~'), answers.join('~')];
};
const cases = [];
while (cases.length < 400) {
  const keyed = chance(0.4);
  const initial = Array.from({ length: int(0, 4) }, (_, k) => [`m${k}`, pick(TEXTS)]);
  let count = initial.length;
  let removals = 0;
  const steps = [];
  for (let k = int(2, 10); k > 0; k -= 1) {
    const roll = int(0, 99);
    if (roll < 55) {
      const key = chance(0.55) ? 'ArrowUp' : chance(0.85) ? 'ArrowDown' : 'Enter';
      steps.push(['k', key, chance(0.08) ? '1' : '0', chance(0.05) ? '1' : '0', chance(0.08) ? '0' : '1', chance(0.07) ? '1' : '0'].join('.'));
    } else if (roll < 72) {
      steps.push(`t.${pick(TEXTS)}`);
    } else if (roll < 82) {
      steps.push(`a.${pick(TEXTS)}`);
      count += 1;
    } else if (roll < 85) {
      steps.push('r');
    } else if (roll < 90 && count) {
      steps.push(`x.${int(0, count - 1)}.${pick(TEXTS)}`);
    } else if (roll < 94 && count) {
      steps.push(`d.${int(0, count - 1)}`);
      count -= 1;
      removals += 1;
    } else if (roll < 97 && removals) {
      steps.push('u');
      count += 1;
      removals -= 1;
    } else {
      steps.push('z');
    }
  }
  cases.push(play(keyed, initial, steps));
}
const arrow = (key) => `k.${key}.0.0.1.0`;
for (const keyed of [true, false]) {
  cases.push(play(keyed, [['m0', 'one'], ['m1', 'two']], [arrow('ArrowUp'), 'd.1', arrow('ArrowDown'), 'u', arrow('ArrowUp')]));
  cases.push(play(keyed, [['m0', 'one'], ['m1', 'two'], ['m2', 'three']], [arrow('ArrowUp'), arrow('ArrowUp'), 'd.1', arrow('ArrowDown'), 'u', arrow('ArrowUp'), arrow('ArrowDown')]));
  cases.push(play(keyed, [['m0', 'one'], ['m1', 'two']], [arrow('ArrowUp'), arrow('ArrowUp'), 't.edited', 'a.three', 'k.ArrowUp.0.0.1.1', 'd.2', arrow('ArrowDown'), arrow('ArrowDown')]));
}
const fieldOf = (localName, type, value, start, end, sameRow) => ({
  localName, type, value, selectionStart: start, selectionEnd: end, readOnly: false, isConnected: true,
  getAttribute: () => null, hasAttribute: () => false, setSelectionRange: () => {},
  createValueRange: (offset) => ({ getBoundingClientRect: () => ({ x: 0, y: offset === start || sameRow ? 10 : 30, width: 0, height: 10 }) }),
});
const edgeKey = (key, target) => ({ key, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, isComposing: false, keyCode: 0, defaultPrevented: false, target, preventDefault: () => {} });
const recalls = (up, target) => {
  let value = '';
  const history = createInputHistory({ entries: () => ['one', 'two', 'three'], read: () => value, write: (next) => { value = next; } });
  history.keydown(edgeKey('ArrowUp', null));
  return history.keydown(edgeKey(up ? 'ArrowUp' : 'ArrowDown', target)) ? '1' : '0';
};
const edge = seeded(20261130);
const TYPES = ['text', 'search', 'url', 'tel', 'number', 'email', 'password', 'date', 'range'];
const LINES = ['', 'hello', 'one\ntwo', 'a\n', '\nb', 'first line\nsecond\nthird', 'a long line that wraps', '\n\n'];
const edges = [];
while (edges.length < 300) {
  const up = edge.chance(0.5);
  if (edge.chance(0.3)) {
    const type = edge.pick(TYPES);
    edges.push(['input', type, up ? 'up' : 'down', '', '', '', '', recalls(up, fieldOf('input', type, 'hello', 5, 5, true))]);
    continue;
  }
  const value = edge.pick(LINES);
  const start = edge.int(0, value.length);
  const end = edge.chance(0.15) ? edge.int(start, value.length) : start;
  const sameRow = edge.chance(0.6);
  edges.push(['textarea', '', up ? 'up' : 'down', value, String(start), String(end), sameRow ? '1' : '0', recalls(up, fieldOf('textarea', 'textarea', value, start, end, sameRow))]);
}
writeCorpus(mode, 'test/input-history/input-history-corpus.json', { upstream: pins.upstream, columns: ['keyed', 'entries', 'steps', 'moved prevented:value'], cases, edges: { columns: ['field', 'type', 'direction', 'value', 'start', 'end', 'same row', 'recalls'], cases: edges } }, 'input-history:update');
console.log(`${cases.length} sequences of keys, typing and changed entries, and ${edges.length} fields at or away from their edge, answered by upstream's createInputHistory`);
