import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./cell-range-corpus.json', import.meta.url), 'utf8'));
const OBSERVE = `(() => { window.__mutated = new Set(); const grid = document.querySelector('[data-testid="fan"]'); window.__observer = new MutationObserver((records) => { for (const record of records) { const node = record.target.nodeType === 1 ? record.target : record.target.parentElement; const cell = node?.closest('[data-testid^="fan-"]'); if (cell && /^fan-\\d+-\\d+$/.test(cell.dataset.testid)) window.__mutated.add(cell.dataset.testid); } }); window.__observer.observe(grid, { subtree: true, attributes: true, childList: true, characterData: true }); })()`;
const MUTATED = `new Promise((resolve) => setTimeout(() => { window.__observer.takeRecords(); window.__observer.disconnect(); resolve([...window.__mutated].sort()); }, 0))`;
const selectedCells = (evaluate, grid) => evaluate(`[...document.querySelectorAll('[data-testid="${grid}"] [aria-selected="true"]')].map((el) => el.dataset.testid)`);
const feed = (evaluate, testId, value) => evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="${testId}"]'), ${JSON.stringify(value)})`);
const center = async (boxOf, testId) => { const box = await boxOf(testId); return [box.x + box.width / 2, box.y + box.height / 2]; };
const sorted = (cells) => [...cells].sort();
const fanCells = (rows, cols) => rows.flatMap((r) => cols.map((c) => `fan-${r}-${c}`));

const fanout = (n) => ({
  name: `Cell range with each cell's marks worked out where it renders writes only the cells a move leaves and lands on, the row a range grows into and the row that was its bottom edge, in a grid of ${n} cells`,
  async run({ tap, key, evaluate, equal }) {
    await tap(`page-cell-range-fanout-${n}`);
    await tap('fan-0-0');
    await evaluate(OBSERVE);
    await key('fan-0-0', 'ArrowRight');
    equal(await evaluate(MUTATED), ['fan-0-0', 'fan-0-1'], 'the cells whose elements changed as an arrow moved the active cell with no range');
    await key('fan-0-1', 'Shift+ArrowRight');
    await key('fan-0-1', 'Shift+ArrowRight');
    equal(sorted(await selectedCells(evaluate, 'fan')), sorted(fanCells([0], [1, 2, 3])), 'the cells of the range after Shift+Right twice');
    await evaluate(OBSERVE);
    await key('fan-0-1', 'Shift+ArrowDown');
    equal(await evaluate(MUTATED), sorted(fanCells([0, 1], [1, 2, 3])), 'the cells whose elements changed as the range grew a row');
    await evaluate(OBSERVE);
    await key('fan-0-1', 'ArrowDown');
    equal(await evaluate(MUTATED), sorted(fanCells([0, 1], [1, 2, 3])), 'the cells whose elements changed as an arrow dropped the range and moved down');
  },
});

export default [
  {
    name: 'Cell range Shift with the arrows grows the range from the active cell, which keeps focus, flips around it, and with Control reaches the grid\'s edge',
    async run({ tap, key, text, focusedId, evaluate, equal }) {
      await tap('page-cell-range');
      await tap('sheet-1-1');
      equal(await text('sheet-total'), '10', 'the total of the active cell alone');
      equal(await selectedCells(evaluate, 'sheet'), [], 'no cell is selected with only an active cell');
      await key('sheet-1-1', 'Shift+ArrowRight');
      await key('sheet-1-1', 'Shift+ArrowDown');
      equal(await text('sheet-range'), '1:1>2:2', 'the range after Shift+Right and Shift+Down');
      equal(await focusedId(), 'sheet-1-1', 'focus stays on the active cell');
      await key('sheet-1-1', 'Shift+ArrowLeft');
      await key('sheet-1-1', 'Shift+ArrowLeft');
      equal(await text('sheet-range'), '1:1>2:0', 'the range once it passes back over its anchor');
      equal(await text('sheet-active'), '1:1', 'the active cell');
      equal(await text('sheet-total'), '48', 'the total of A2 to B3');
      await key('sheet-1-1', 'Control+Shift+ArrowDown');
      equal(await text('sheet-range'), '1:1>4:0', 'the range after Control+Shift+Down');
    },
  },
  {
    name: 'Cell range an arrow alone moves the active cell and drops the range, and Escape drops it and says so',
    async run({ tap, key, text, focusedId, wait, equal }) {
      await tap('page-cell-range');
      await tap('sheet-1-1');
      await key('sheet-1-1', 'Shift+ArrowRight');
      await key('sheet-1-1', 'ArrowDown');
      equal(await focusedId(), 'sheet-2-1', 'focus after ArrowDown');
      equal(await text('sheet-range'), '-', 'no range after ArrowDown');
      await key('sheet-2-1', 'Shift+ArrowRight');
      await key('sheet-2-1', 'Escape');
      equal(await text('sheet-range'), '-', 'no range after Escape');
      equal(await text('sheet-active'), '2:1', 'the active cell after Escape');
      await wait(150);
      equal(await text('sheet-announcements-polite'), '1 cell selected', 'what Escape announced');
    },
  },
  {
    name: 'Cell range Space with Shift takes the range\'s rows, with Control its columns, and Control+A every cell, announcing each',
    async run({ tap, key, text, wait, equal }) {
      await tap('page-cell-range');
      await tap('sheet-1-1');
      await key('sheet-1-1', 'Shift+ArrowDown');
      await key('sheet-1-1', 'Shift+ ');
      equal(await text('sheet-range'), '1:0>2:3', 'the range after Shift+Space');
      await wait(150);
      equal(await text('sheet-announcements-polite'), '2 rows by 4 columns selected', 'what Shift+Space announced');
      await key('sheet-1-1', 'Escape');
      await key('sheet-1-1', 'Control+ ');
      equal(await text('sheet-range'), '0:1>4:1', 'the range after Control+Space');
      await key('sheet-1-1', 'Meta+a');
      equal(await text('sheet-range'), '0:0>4:3', 'the range after Meta+A');
      equal(await text('sheet-active'), '1:1', 'the active cell after Meta+A');
      await key('sheet-1-1', 'Escape');
      await key('sheet-1-1', 'Control+a');
      await wait(150);
      equal(await text('sheet-announcements-polite'), '5 rows by 4 columns selected', 'what Control+A announced');
    },
  },
  {
    name: 'Cell range cells say whether they are selected and which sides of the range they sit on, and a range past the grid stays inside it',
    async run({ tap, attribute, text, evaluate, equal }) {
      await tap('page-cell-range-code');
      equal(await attribute('code-1-1', 'aria-selected'), 'false', 'a cell before any range');
      await tap('code-block');
      equal([await attribute('code-1-1', 'aria-selected'), await attribute('code-1-1', 'data-selected'), await attribute('code-1-1', 'data-range-edge')], ['true', '', 'top left'], 'the top left cell of B2 to C3');
      equal(await attribute('code-2-2', 'data-range-edge'), 'right bottom', 'the bottom right cell');
      equal(await attribute('code-2-1', 'data-range-edge'), 'bottom left', 'the bottom left cell');
      equal([await attribute('code-0-1', 'aria-selected'), await attribute('code-0-1', 'data-selected'), await attribute('code-0-1', 'data-range-edge')], ['false', null, null], 'a cell outside the range');
      await tap('code-past');
      equal(await text('code-name'), 'B1:E4', 'the range asked for past the grid');
      equal((await selectedCells(evaluate, 'code-grid')).length, 16, 'the cells of B1 to E4');
    },
  },
  {
    name: 'Cell range selects a column, rows, a block, every cell and none from code without a change when nothing moves',
    async run({ tap, text, equal }) {
      await tap('page-cell-range-code');
      await tap('code-column');
      equal(await text('code-name'), 'B1:B4', 'the range of column B');
      equal(await text('code-over'), '1', 'values over 10 in column B');
      await tap('code-rows');
      equal(await text('code-name'), 'A1:E2', 'the range of rows 1 and 2');
      await tap('code-all');
      equal(await text('code-name'), 'A1:E4', 'every cell');
      const changes = await text('code-changes');
      await tap('code-all');
      equal(await text('code-changes'), changes, 'no change for the same range');
      await tap('code-clear');
      equal(await text('code-name'), 'none', 'no range after Clear');
    },
  },
  {
    name: 'Cell range a drag paints the range to the cell under the pointer, and Shift with a press stretches it from the active cell',
    async run({ tap, tapWith, boxOf, mouseAt, text, focusedId, equal }) {
      await tap('page-cell-range');
      const [x, y] = await center(boxOf, 'sheet-0-0');
      const to = await center(boxOf, 'sheet-2-2');
      await mouseAt(x, y, { to, steps: 6 });
      equal(await text('sheet-range'), '0:0>2:2', 'the range after a drag from A1 to C3');
      equal(await text('sheet-active'), '0:0', 'the active cell after the drag');
      equal(await focusedId(), 'sheet-0-0', 'focus after the drag');
      await tapWith('sheet-4-1', ['Shift']);
      equal(await text('sheet-range'), '0:0>4:1', 'the range after Shift+click on B5');
      equal(await text('sheet-active'), '0:0', 'the active cell after Shift+click');
      await tap('sheet-3-3');
      equal(await text('sheet-range'), '-', 'a click alone drops the range');
      equal(await text('sheet-active'), '3:3', 'and makes its cell active');
    },
  },
  {
    name: 'Cell range a touch on a cell drops the range and makes the cell active, and Shift+Space from the keyboard selects its row without a pointer',
    async run({ tap, touchTap, key, text, equal }) {
      await tap('page-cell-range');
      await tap('sheet-1-1');
      await key('sheet-1-1', 'Shift+ArrowDown');
      await touchTap('sheet-1-0');
      equal(await text('sheet-range'), '-', 'no range after a touch');
      equal(await text('sheet-active'), '1:0', 'the active cell after a touch');
      await key('sheet-1-0', 'ArrowUp');
      equal(await text('sheet-active'), '0:0', 'the active cell after ArrowUp');
      await key('sheet-0-0', 'Shift+ ');
      equal(await text('sheet-range'), '0:0>0:3', 'the range after Shift+Space from the keyboard');
    },
  },
  {
    name: 'Cell range copies the selected cells as tab-separated text and pastes rows of text from the top left cell, stopping at the grid\'s edges',
    async run({ tap, key, type, text, equal }) {
      await tap('page-cell-range');
      await tap('sheet-0-0');
      await key('sheet-0-0', 'Shift+ArrowRight');
      await key('sheet-0-0', 'Shift+ArrowDown');
      await type('sheet-0-0', { clipboard: 'copy' });
      equal(await text('sheet-copied'), '0\t3\n7\t10', 'the text the copy of A1 to B2 handed copyText');
      await tap('sheet-3-2');
      await type('sheet-3-2', { clipboard: 'paste', text: 'x\t"two\nlines"\r\ny\tz\tw\r\n' });
      equal([await text('sheet-3-2'), await text('sheet-3-3'), await text('sheet-4-2'), await text('sheet-4-3')], ['x', 'two\nlines', 'y', 'z'], 'the cells after pasting two rows at C4, the third column cut at the edge');
      equal(await text('sheet-2-2'), '0', 'a cell above the paste');
    },
  },
  {
    name: 'Cell range makes the cell keyboard focus enters active, so a paste there lands in it',
    async run({ tap, focus, type, text, equal }) {
      await tap('page-cell-range');
      await focus('sheet-0-0');
      equal(await text('sheet-active'), '0:0', 'the cell focus entered is active');
      await type('sheet-0-0', { clipboard: 'paste', text: '37' });
      equal(await text('sheet-0-0'), '37', 'the paste landed in it');
    },
  },
  {
    name: 'Cell range in a right-to-left grid grows with Shift+ArrowLeft toward the end of the row',
    async run({ tap, key, text, equal }) {
      await tap('page-cell-range');
      await tap('rtl-sheet-0-0');
      await key('rtl-sheet-0-0', 'Shift+ArrowLeft');
      equal(await text('rtl-sheet-range'), '0:0>0:1', 'the range after Shift+ArrowLeft');
      await key('rtl-sheet-0-0', 'Control+Shift+ArrowLeft');
      equal(await text('rtl-sheet-range'), '0:0>0:2', 'the range after Control+Shift+ArrowLeft');
    },
  },
  {
    name: 'Cell range keeps every cell\'s marks current through each change in a sequence of ranges, so no cell misses one',
    async run({ tap, evaluate, equal }) {
      await tap('page-cell-range-code');
      const marks = (b) => Array.from({ length: 20 }, (_, i) => { const r = Math.floor(i / 5); const c = i % 5; if (!b || r < b[0] || r > b[2] || c < b[1] || c > b[3]) return 'false:-'; const edges = [r === b[0] && 'top', c === b[3] && 'right', r === b[2] && 'bottom', c === b[1] && 'left'].filter(Boolean).join(' '); return `true:${edges || '-'}`; });
      const read = () => evaluate(`Array.from({ length: 20 }, (_, i) => { const el = document.querySelector('[data-testid="code-' + Math.floor(i / 5) + '-' + (i % 5) + '"]'); return el.getAttribute('aria-selected') + ':' + (el.getAttribute('data-range-edge') ?? '-'); })`);
      const steps = [['code-column', [0, 1, 3, 1]], ['code-rows', [0, 0, 1, 4]], ['code-block', [1, 1, 2, 2]], ['code-all', [0, 0, 3, 4]], ['code-past', [0, 1, 3, 4]], ['code-block', [1, 1, 2, 2]], ['code-clear', null], ['code-column', [0, 1, 3, 1]]];
      for (const [button, bounds] of steps) {
        await tap(button);
        equal(await read(), marks(bounds), `every cell's marks after ${button}`);
      }
    },
  },
  fanout(10),
  fanout(500),
  fanout(2000),
  {
    name: 'Cell range keys, selections from code, bounds, cell marks, announcements and text answer as upstream\'s createCellRange over every sequence in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-cell-range-corpus');
      const wrong = [];
      const CHUNK = 100;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await feed(evaluate, 'cell-range-corpus', chunk.map((row) => row.slice(0, 7).join('\u001f')).join('\u001c'));
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="cell-range-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row.slice(7).join('\u001f')) wrong.push(`${JSON.stringify(row.slice(0, 7))}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(row.slice(7).join('\u001f'))}`); });
      }
      equal(wrong, [], `sequences that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Cell text textToCells, cellsToText and cellRangeMessage answer as upstream\'s over every text and range in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-cell-range-text-corpus');
      const safe = (t) => t.replaceAll('\\', '\\\\').replaceAll('\r', '\\R');
      const rowsText = (rows) => rows.map((r) => r.map((v) => safe(v).replaceAll('|', '\\p').replaceAll('\u001e', '\\r')).join('|')).join('\u001e');
      const wrong = [];
      const CHUNK = 150;
      for (let at = 0; at < CORPUS.texts.length; at += CHUNK) {
        const chunk = CORPUS.texts.slice(at, at + CHUNK);
        await feed(evaluate, 'cell-text-corpus', chunk.map((row) => row[0].replaceAll('\r', '\u001d')).join('\u001c'));
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="cell-text-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { const want = `${rowsText(JSON.parse(row[1]))}\u001f${safe(row[2])}`; if (got[i] !== want) wrong.push(`${JSON.stringify(row[0])}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(want)}`); });
      }
      await feed(evaluate, 'cell-message-corpus', CORPUS.messages.map((row) => row[0]).join('\u001c'));
      const said = await evaluate(`[...document.querySelectorAll('[data-testid^="cell-message-corpus-"]')].map((el) => el.textContent)`);
      CORPUS.messages.forEach((row, i) => { if (said[i] !== row[1]) wrong.push(`message ${row[0]}: ${said[i]} where upstream gives ${row[1]}`); });
      equal(wrong, [], `texts and messages that differ from upstream's, of ${CORPUS.texts.length} and ${CORPUS.messages.length}`);
    },
  },
  {
    name: 'Cell range pages have no findings, and no layout finding at the largest text size',
    async run({ tap, key, findings, largestText, equal }) {
      await tap('page-cell-range');
      await tap('sheet-1-1');
      await key('sheet-1-1', 'Shift+ArrowRight');
      equal(await findings(), [], 'findings on the sheet page');
      equal(await largestText('the cell range sheet page'), [], 'largest text size findings on the sheet page');
    },
  },
  {
    name: 'WebKit: Cell range grows with Shift+ArrowRight and Shift+click',
    engine: 'webkit',
    async run({ pageAt, click, key, equal }) {
      const page = await pageAt('page-cell-range');
      const range = () => page.locator('[data-testid="sheet-range"]').textContent();
      await click(page, 'sheet-1-1');
      await key(page, 'Shift+ArrowRight');
      equal(await range(), '1:1>1:2', 'the range after Shift+ArrowRight');
      await click(page, 'sheet-3-0', { modifiers: ['Shift'] });
      equal(await range(), '1:1>3:0', 'the range after Shift+click');
    },
  },
];
