import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('cell-range-corpus.mjs');
const { pins, src, done } = upstreamTree('cell-range', checkout);
let rtl = false;
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.document = { addEventListener() {}, removeEventListener() {} };
globalThis.Element = class {};
globalThis.getComputedStyle = () => ({ direction: rtl ? 'rtl' : 'ltr' });
globalThis.queueMicrotask = () => {};
const { setAnnouncer } = await import(src('foundation/platform/announce.ts'));
const { createGridFocus } = await import(src('foundation/focus/grid-focus.ts'));
const { cellRangeMessage, cellsToText, createCellRange, textToCells } = await import(src('foundation/selection/cell-range.ts'));
done();

const { pick, chance, int } = seeded(20261207);
const KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', ' ', 'a', 'A', 'Escape', 'Enter', 'Tab'];
const cellText = (cell) => (cell ? `${cell.row}:${cell.col}` : '-');
const rangeText = (range) => (range ? `${cellText(range.anchor)}>${cellText(range.end)}` : '-');
const boundsText = (b) => (b ? `${b.top},${b.left},${b.bottom},${b.right}` : '-');
const heard = [];
setAnnouncer((text) => heard.push(text));

function sheet(rows, cols, disabled, page, start, range) {
  let state = { active: start, range };
  const store = { get: () => state, set: (next) => { state = { ...state, ...next }; }, subscribe: () => () => {} };
  const context = { store, options: () => ({}), parts: () => [], onDestroy: () => {} };
  const grid = createGridFocus(context, { key: 'active', rows: () => rows, cols: () => cols, pageSize: () => page, disabled: (cell) => disabled.some((d) => d.row === cell.row && d.col === cell.col) });
  const cells = createCellRange(context, { key: 'range', grid, rows: () => rows, cols: () => cols });
  return { cells, state: () => state };
}

const modsText = (m) => `${m.ctrlKey || m.metaKey ? 'c' : ''}${m.altKey ? 'a' : ''}${m.shiftKey ? 's' : ''}`;
const cases = [];
while (cases.length < 700) {
  const rows = int(1, 7);
  const cols = int(1, 6);
  const disabled = [];
  const share = pick([0, 0, 0, 0.1, 0.3]);
  for (let row = 0; row < rows; row += 1) for (let col = 0; col < cols; col += 1) if (chance(share)) disabled.push({ row, col });
  const page = pick([10, 2, 3]);
  rtl = chance(0.2);
  const start = chance(0.15) ? null : { row: int(0, rows - 1), col: int(0, cols - 1) };
  const { cells, state } = sheet(rows, cols, disabled, page, start, null);
  const steps = [];
  const answers = [];
  for (let n = int(1, 8); n > 0; n -= 1) {
    const roll = int(0, 99);
    heard.length = 0;
    let said = '';
    if (roll < 70) {
      const m = chance(0.45) ? { shiftKey: true, ctrlKey: chance(0.2), metaKey: false, altKey: chance(0.05) } : chance(0.4) ? { shiftKey: chance(0.2), ctrlKey: chance(0.6), metaKey: chance(0.3), altKey: chance(0.1) } : { shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };
      const k = pick(KEYS);
      let prevented = false;
      const handled = cells.keydown({ key: k, ...m, defaultPrevented: false, target: new Element(), preventDefault: () => { prevented = true; } });
      steps.push(`k.${k === ' ' ? 'Space' : k}.${modsText(m)}`);
      said = `${handled ? 1 : 0}${prevented ? 1 : 0}`;
    } else if (roll < 78) {
      const a = { row: int(-2, rows + 1), col: int(-2, cols + 1) };
      const e = { row: int(-2, rows + 1), col: int(-2, cols + 1) };
      const range = chance(0.15) ? null : { anchor: a, end: e };
      said = cells.select(range) ? '1' : '0';
      steps.push(`s.${rangeText(range)}`);
    } else if (roll < 84) {
      said = cells.selectAll() ? '1' : '0';
      steps.push('all');
    } else if (roll < 92) {
      const from = int(0, rows - 1);
      const to = chance(0.5) ? from : int(0, rows - 1);
      said = cells.selectRows(from, to) ? '1' : '0';
      steps.push(`rows.${from}.${to}`);
    } else {
      const from = int(0, cols - 1);
      const to = chance(0.5) ? from : int(0, cols - 1);
      said = cells.selectColumns(from, to) ? '1' : '0';
      steps.push(`cols.${from}.${to}`);
    }
    const now = state();
    answers.push(`${said}:${cellText(now.active)}:${rangeText(now.range)}:${boundsText(cells.bounds(now))}:${heard.join('/')}`);
  }
  const now = state();
  const marks = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const attrs = cells.cellAttrs(now, { row, col });
      marks.push(attrs['aria-selected'] === 'true' ? (attrs['data-range-edge'] ?? '*') : (cells.contains(now, { row, col }) ? '+' : '.'));
    }
  }
  const values = Array.from({ length: rows }, (_, row) => Array.from({ length: cols }, (_, col) => `${row}${col}${(row + col) % 3 === 0 ? '\t"' : ''}`));
  const text = cells.text(now, ({ row, col }) => values[row][col]);
  cases.push([String(rows), String(cols), disabled.map(cellText).join(','), String(page), rtl ? '1' : '0', cellText(start), steps.join('~'), answers.join('~'), marks.join(','), text]);
}

const messages = [];
for (let n = 0; n < 60; n += 1) {
  const top = int(0, 4);
  const left = int(0, 4);
  const b = { top, left, bottom: top + pick([0, 0, 1, 2, 7]), right: left + pick([0, 0, 1, 3, 9]) };
  messages.push([boundsText(b), cellRangeMessage(b)]);
}

const PIECES = ['a', 'b', 'Q', ' ', '\t', '\n', '\r', '\r\n', '"', '""', 'é', '山', '😀', ',', '\t\t', '\n\n'];
const texts = [];
const seen = new Set();
const addText = (text) => {
  if (seen.has(text)) return;
  seen.add(text);
  const rows = textToCells(text);
  texts.push([text, JSON.stringify(rows), cellsToText(rows)]);
};
['', 'one', '00\t01\n10\t"a ""b""\tc"', '1\t2\r\n3\t4\r\n', '"a\nb"\tc', '""', '""""', '"a"b', 'a"b', '"a"\t"b"\n', '\n', '\t', '"', '"\t"', 'x\r', '"\r\n"\r\n'].forEach(addText);
const CELLS = ['', 'a', 'a b', 'a\tb', 'line\nnext', 'say "hi"', '"', '""', '\r', 'é山', ' lead', 'trail '];
while (texts.length < 600) {
  if (chance(0.5)) {
    addText(Array.from({ length: int(0, 14) }, () => pick(PIECES)).join(''));
  } else {
    const grid = Array.from({ length: int(1, 4) }, () => Array.from({ length: int(1, 4) }, () => pick(CELLS)));
    addText(cellsToText(grid) + (chance(0.3) ? '\n' : chance(0.2) ? '\r\n' : ''));
  }
}

writeCorpus(mode, 'test/cell-range/cell-range-corpus.json', {
  upstream: pins.upstream,
  columns: ['rows', 'cols', 'disabled', 'page', 'rtl', 'active', 'steps', 'answer:active:range:bounds:announced after each step', 'cell marks: range edges, * inside, + the active cell alone, . outside', 'text of the range'],
  cases,
  messageColumns: ['top,left,bottom,right', 'cellRangeMessage'],
  messages,
  textColumns: ['text', 'textToCells as JSON', 'cellsToText of those cells'],
  texts,
}, 'cell-range:update');
console.log(`${cases.length} cell range sequences, ${messages.length} messages and ${texts.length} texts, answered by upstream's createCellRange, cellRangeMessage, textToCells and cellsToText`);
