import { corpusArgs, seeded, upstreamTree, writeCorpus } from './upstream-source.mjs';

const { mode, checkout } = corpusArgs('grid-focus-corpus.mjs');
const { pins, src, done } = upstreamTree('grid-focus', checkout);
let rtl = false;
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.document = { addEventListener() {}, removeEventListener() {} };
globalThis.Element = class {};
globalThis.getComputedStyle = () => ({ direction: rtl ? 'rtl' : 'ltr' });
globalThis.queueMicrotask = () => {};
const { createGridFocus } = await import(src('foundation/focus/grid-focus.ts'));
done();

const { pick, chance, int } = seeded(20261129);
const KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Enter', 'a', 'Tab'];
const cellText = (cell) => (cell ? `${cell.row}:${cell.col}` : '-');
const cases = [];
while (cases.length < 500) {
  const rows = chance(0.05) ? 0 : int(1, 14);
  const cols = chance(0.05) ? 0 : int(1, 9);
  const disabled = [];
  const share = pick([0, 0, 0.1, 0.3, 0.6, 1]);
  for (let row = -1; row <= rows; row += 1) for (let col = -1; col <= cols; col += 1) if (chance(share * (row < 0 || col < 0 || row >= rows || col >= cols ? 0.2 : 1))) disabled.push({ row, col });
  const page = pick([10, 10, 1, 3, 6, 0, 20]);
  rtl = chance(0.2);
  const start = chance(0.3) ? null : { row: int(0, Math.max(0, rows - 1)), col: int(0, Math.max(0, cols - 1)) };
  let state = { active: start };
  const moves = [];
  const grid = createGridFocus({ store: { get: () => state, set: (next) => { state = { ...state, ...next }; } }, options: () => ({}), parts: () => [] }, {
    key: 'active', rows: () => rows, cols: () => cols, pageSize: () => page,
    disabled: (cell) => disabled.some((d) => d.row === cell.row && d.col === cell.col),
    onMove: (cell, details) => moves.push(`${cellText(details.from)}>${cellText(cell)}${details.shift ? '+' : ''}`),
  });
  const first = cellText((() => { for (let row = 0; row < rows; row += 1) for (let col = 0; col < cols; col += 1) if (grid.tabIndex({ active: null }, { row, col }) === '0') return { row, col }; return null; })());
  const steps = Array.from({ length: int(1, 8) }, () => {
    const modifiers = chance(0.3) ? { ctrlKey: chance(0.5), metaKey: chance(0.3), altKey: chance(0.2), shiftKey: chance(0.4) } : {};
    return { key: pick(KEYS), ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...modifiers };
  });
  const answers = steps.map((step) => {
    let prevented = false;
    moves.length = 0;
    grid.keydown({ ...step, defaultPrevented: false, target: new Element(), preventDefault: () => { prevented = true; } });
    return `${prevented ? 1 : 0}:${cellText(state.active)}:${moves.join(';')}`;
  });
  const flags = (s) => `${s.ctrlKey || s.metaKey ? 'c' : ''}${s.altKey ? 'a' : ''}${s.shiftKey ? 's' : ''}`;
  cases.push([String(rows), String(cols), disabled.map(cellText).join(','), String(page), rtl ? '1' : '0', cellText(start), steps.map((s) => `${s.key}.${flags(s)}`).join(','), first, answers.join(',')]);
}
writeCorpus(mode, 'test/grid-focus/grid-focus-corpus.json', { upstream: pins.upstream, columns: ['rows', 'cols', 'disabled', 'page', 'rtl', 'active', 'keys', 'first stop', 'prevented:active:moves'], cases }, 'grid-focus:update');
console.log(`${cases.length} key sequences on generated grids, answered by upstream's createGridFocus`);
