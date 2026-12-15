import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('typeahead-corpus.mjs');
const { pins, src, done } = upstreamTree('typeahead', checkout);

let now = 0;
let timers = [];
let nextTimer = 1;
globalThis.setTimeout = (run, ms) => { const id = nextTimer++; timers.push({ id, due: now + ms, run }); return id; };
globalThis.clearTimeout = (id) => { timers = timers.filter((timer) => timer.id !== id); };
const advance = (to) => {
  for (;;) {
    const due = timers.filter((timer) => timer.due <= to).sort((a, b) => a.due - b.due || a.id - b.id)[0];
    if (!due) break;
    timers = timers.filter((timer) => timer !== due);
    now = due.due;
    due.run();
  }
  now = to;
};

const { createTypeahead, isTypeaheadKey, labelOf } = await import(src('foundation/text/typeahead.ts'));
const { setMatchLocale } = await import(src('foundation/text/match.ts'));
setMatchLocale('en-US');

const { random, pick, chance, int } = seeded(20261129);
const WORDS = ['Apple', 'Pear', 'Plum', 'Peach', 'Lamp', 'Lock', 'Loop', 'llama', 'Note', 'New York', 'New Delhi', 'Newark', 'Share', 'Show sidebar', 'Date', 'Delete', 'Bar', 'Car', 'Bat', 'Open file', 'Open recent', 'Copy', 'Cut', 'Paste', 'Zoom', 'zebra', '  Indented', 'Item 1', 'Item 10', 'Item 2', 'a', 'aa', 'aaa', 'ab', '', 'Файл', 'Журнал', 'Правка', 'Вид', 'Окно', 'Отмена', 'Sp ace', 'Space bar'];
const KEYS = ['Enter', 'ArrowDown', 'Tab', 'Escape', 'Shift', 'F1'];
const play = (labels, timeout, start, steps) => {
  now = 0;
  timers = [];
  const search = createTypeahead(timeout);
  let index = start;
  const answers = steps.map(({ key, time }) => {
    advance(time);
    const found = search(key, labels, index);
    if (found !== -1) index = found;
    return `${found}/${index}/${search.active() ? 1 : 0}`;
  });
  return [labels.join('|'), String(labels.length), String(timeout), String(start), steps.map(({ key, time }) => `${encodeURIComponent(key)}@${time}`).join(','), answers.join(',')];
};
const cases = [];
while (cases.length < 400) {
  const labels = Array.from({ length: int(0, 9) }, () => pick(WORDS));
  const timeout = pick([500, 500, 500, 1500, 120]);
  const start = labels.length && chance(0.6) ? int(-1, labels.length - 1) : -1;
  const steps = [];
  let time = int(0, 3000);
  const typed = labels.filter((label) => label.trim()).join('').toLowerCase();
  for (let k = int(1, 8); k > 0; k -= 1) {
    const roll = random();
    const key = roll < 0.08 ? pick(KEYS) : roll < 0.18 ? ' ' : roll < 0.28 && steps.length ? steps[steps.length - 1].key : roll < 0.36 ? pick(['A', 'P', 'L', 'Ж', 'N', 'Z']) : roll < 0.4 ? pick(['x', 'q', '1', '#']) : typed ? typed[int(0, typed.length - 1)] : 'a';
    time += pick([0, 16, 100, 250, 499, 500, 501, 700, 1499, 1500, 2000]);
    steps.push({ key, time });
  }
  cases.push(play(labels, timeout, start, steps));
}
const GREEK = [
  [['ΩΣ'], ['Ω', 'Σ']],
  [['ΩΣ'], ['ω', 'σ']],
  [['ΩΣ'], ['Ω', 'ς']],
  [['ΟΔΟΣ', 'ΟΔΟΙ'], ['Ο', 'Δ', 'Ο', 'Σ']],
  [['Οδος', 'ΟΔΟΣ'], ['ο', 'δ', 'ο', 'σ']],
  [['λογος', 'ΛΟΓΟΣ'], ['λ', 'ο', 'γ', 'ο', 'ς']],
  [['ΣΑΣ ΣΑΣ', 'Σας'], ['Σ', 'Α', 'Σ', ' ', 'Σ']],
  [['ας', 'ΑΣ'], ['α', 'σ']],
];
for (const [labels, keys] of GREEK) cases.push(play(labels, 500, -1, keys.map((key, k) => ({ key, time: 100 * (k + 1) }))));

const keyRows = [];
for (const key of ['a', 'A', ' ', '1', 'Enter', 'ArrowDown', 'Ж', '😀', 'é', 'Shift', 'Dead']) {
  for (const [ctrlKey, metaKey, altKey] of [[false, false, false], [true, false, false], [false, true, false], [false, false, true]]) {
    keyRows.push([encodeURIComponent(key), ctrlKey ? '1' : '0', metaKey ? '1' : '0', altKey ? '1' : '0', isTypeaheadKey({ key, ctrlKey, metaKey, altKey }) ? '1' : '0']);
  }
}

const labelRows = [];
const PIECES = ['Copy', ' ', '  ', '\t', '\n', 'now', 'Delete', '⌘C', '', 'a b', ' '];
const BREAKS = [...PIECES, '\r', '\r\n', '\f', '\r\r', 'Paste'];
const SPACES = [...PIECES, '\v', '\u1680', '\u2000', '\u2003', '\u2007', '\u200a', '\u2028', '\u2029', '\u202f', '\u205f', '\u3000', '\ufeff', '\u200b', '\u0085', '\u180e'];
while (labelRows.length < 200) {
  const text = Array.from({ length: int(0, 5) }, () => pick(labelRows.length < 80 ? PIECES : labelRows.length < 140 ? BREAKS : SPACES)).join('');
  const aria = pick(['', 'Delete', 'Close dialog']);
  const el = { childNodes: [], textContent: text, hasAttribute: () => false, getAttribute: (name) => (name === 'aria-label' && aria ? aria : null) };
  globalThis.document = { createTreeWalker: () => { let done = false; return { nextNode: () => (done ? false : (done = true)), currentNode: { textContent: text, parentElement: { closest: () => null } } }; } };
  globalThis.NodeFilter = { SHOW_TEXT: 4 };
  labelRows.push([encodeURIComponent(text), encodeURIComponent(aria), encodeURIComponent(labelOf(el))]);
}
done();

writeCorpus(mode, 'test/typeahead/typeahead-corpus.json', { upstream: pins.upstream, columns: ['labels', 'count', 'timeout', 'start', 'keys', 'found/current/active'], cases, keyColumns: ['key', 'ctrl', 'meta', 'alt', 'typeahead'], keys: keyRows, labelColumns: ['text', 'aria-label', 'label'], labels: labelRows }, 'typeahead:update');
console.log(`${cases.length} typeahead sequences, ${keyRows.length} keys and ${labelRows.length} labels, answered by upstream's typeahead`);
