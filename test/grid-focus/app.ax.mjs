import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./grid-focus-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 50;
const SEATS = Array.from({ length: 18 }, (_, i) => `seats-${Math.floor(i / 6)}-${i % 6}`);
const OBSERVE = `(() => { window.__mutated = new Set(); const grid = document.querySelector('[data-testid="fan"]'); window.__observer = new MutationObserver((records) => { for (const record of records) { const node = record.target.nodeType === 1 ? record.target : record.target.parentElement; const cell = node?.closest('[data-testid^="fan-"]'); if (cell && /^fan-\\d+-\\d+$/.test(cell.dataset.testid)) window.__mutated.add(cell.dataset.testid); } }); window.__observer.observe(grid, { subtree: true, attributes: true, childList: true, characterData: true }); })()`;
const MUTATED = `new Promise((resolve) => setTimeout(() => { window.__observer.takeRecords(); window.__observer.disconnect(); resolve([...window.__mutated].sort()); }, 0))`;

const fanout = (n) => ({
  name: `Grid focus with each cell's state worked out where it renders writes only the cell a move leaves and the one it lands on, in a grid of ${n} cells`,
  async run({ tap, key, evaluate, focusedId, equal }) {
    await tap(`page-grid-fanout-${n}`);
    await tap('fan-0-0');
    await evaluate(OBSERVE);
    await key('fan-0-0', 'ArrowRight');
    equal(await focusedId(), 'fan-0-1', 'focus after ArrowRight');
    equal(await evaluate(MUTATED), ['fan-0-0', 'fan-0-1'], 'the cells whose elements changed');
    await evaluate(OBSERVE);
    await key('fan-0-1', 'ArrowDown');
    equal(await evaluate(MUTATED), n > 10 ? ['fan-0-1', 'fan-1-1'] : [], 'the cells whose elements changed after ArrowDown');
  },
});

export default [
  {
    name: 'Grid focus Shift with a press extends the range from the anchor to the pressed seat',
    async run({ tap, tapWith, text, focusedId, evaluate, equal }) {
      await tap('page-grid-focus');
      await tap('seats-0-0');
      await tapWith('seats-1-2', ['Shift']);
      const selected = await evaluate('[...document.querySelectorAll("[data-testid=seats] [aria-selected=true]")].map((el) => el.id)');
      equal([await text('seats-moves'), await focusedId(), selected], ['0:0>1:2+', 'seats-1-2', ['seats-0-0', 'seats-0-1', 'seats-0-2', 'seats-1-0', 'seats-1-1', 'seats-1-2']], 'the move Shift reported, focus and the range from the anchor');
      await tap('seats-2-5');
      equal(await text('seats-moves'), '1:2>2:5', 'a press without Shift');
    },
  },
  {
    name: 'Grid focus moves the tab stop when the disabled cells of a mounted grid change, and the arrows start from the new stop',
    async run({ tap, attribute, focus, key, focusedId, equal }) {
      await tap('page-grid-focus');
      const stops = async () => { const out = []; for (let r = 0; r < 3; r += 1) for (let c = 0; c < 4; c += 1) if ((await attribute(`options-${r}-${c}`, 'tabindex')) === '0') out.push(`${r}:${c}`); return out; };
      equal(await stops(), ['1:0'], 'the stop past a first row of taken seats');
      await tap('options-change');
      equal(await stops(), ['0:3'], 'the stop once the first three seats of two rows are taken');
      await focus('options-0-3');
      await key('options-0-3', 'ArrowDown');
      equal(await focusedId(), 'options-1-3', 'focus after ArrowDown from the new stop');
    },
  },
  {
    name: 'Grid focus helpers answer upstream\'s examples: the first cell\'s stop, arrows, Home, End and pages, Command as Control, a disabled first cell or row, one stop over half a grid disabled, and Shift reported',
    async run({ tap, text, equal }) {
      await tap('page-grid-focus');
      equal((await text('grid-examples')).split(' | '), ['1:0:1 1:0:3 1:10:3 1:99:3 1:0:0 1:0:0', '1:99:3 1:0:0', '0:1 1:0:1 1:0:2', '1:0 0:3 1:1:3', '50:0', '1:2:2+'], 'each example\'s handled keys and active cells');
    },
  },
  {
    name: 'Grid focus tab stops, handled keys, active cells and moves follow upstream\'s createGridFocus over every key sequence in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-grid-focus-corpus');
      const wrong = [];
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="grid-focus-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 7).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="grid-focus-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${JSON.stringify(chunk[0].slice(0, 7))}`);
        chunk.forEach((row, i) => { const expected = `${row[7]},${row[8]}`; if (got[i] !== expected) wrong.push(`${row.slice(0, 7).join(' / ')} gave ${got[i]}, expected ${expected}`); });
      }
      equal(wrong, [], `sequences that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Grid focus range from the anchor marks every cell between it and the active cell selected, and none outside it',
    async run({ tap, key, attribute, equal }) {
      await tap('page-grid-focus');
      await tap('seats-0-0');
      await key('seats-0-0', 'Shift+ArrowDown');
      await key('seats-1-0', 'Shift+ArrowRight');
      const selected = [];
      for (const id of SEATS) if ((await attribute(id, 'aria-selected')) === 'true') selected.push(id);
      equal(selected, ['seats-0-0', 'seats-0-1', 'seats-1-0', 'seats-1-1'], 'the selected seats');
    },
  },
  {
    name: 'Grid focus keeps every cell\'s tab stop and mark current through moves in and out of the grid, so no cell misses a change',
    async run({ tap, key, attribute, equal }) {
      await tap('page-grid-focus');
      const stops = async () => { const out = []; for (const id of SEATS) if ((await attribute(id, 'tabindex')) === '0') out.push(id); return out; };
      equal(await stops(), ['seats-0-0'], 'the tab stop before the grid is entered');
      await tap('seats-1-1');
      equal(await stops(), ['seats-1-1'], 'the tab stop once a press enters the grid');
      await key('seats-1-1', 'ArrowRight');
      equal(await stops(), ['seats-1-2'], 'the tab stop after a move');
      await key('seats-1-2', 'Tab');
      await tap('seats-2-4');
      equal(await stops(), ['seats-2-4'], 'the tab stop after leaving the grid and pressing another seat');
    },
  },
  fanout(10),
  fanout(500),
  fanout(2000),
  {
    name: 'Grid focus page exposes each grid, its rows and named cells, the taken seats disabled, with no findings',
    async run({ tap, ax, attribute, findings, equal }) {
      await tap('page-grid-focus');
      equal([(await ax('seats'))?.role, (await ax('seats'))?.name, (await ax('seats-0-0'))?.role, (await ax('seats-0-0'))?.name, await attribute('seats-0-1', 'aria-disabled'), await attribute('seats-0-0', 'aria-disabled')], ['grid', 'Seats', 'gridcell', 'A1', 'true', 'false'], 'the seat grid, its first cell and a taken seat');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Grid focus page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-grid-focus');
      equal(await largestText('the grid focus page'), [], 'largest text size findings on the grid focus page');
    },
  },
  {
    name: 'WebKit: grid focus moves by row and column, skips a taken seat and reaches the grid\'s corner with Control+End',
    engine: 'webkit',
    async run({ pageAt, click, key, focusedId, equal }) {
      const page = await pageAt('page-grid-focus');
      await click(page, 'seats-0-0');
      await key(page, 'ArrowRight');
      equal(await focusedId(page), 'seats-0-2', 'focus after ArrowRight past a taken seat');
      await key(page, 'ArrowDown');
      equal(await focusedId(page), 'seats-1-2', 'focus after ArrowDown');
      await key(page, 'Control+End');
      equal(await focusedId(page), 'seats-2-5', 'focus after Control+End');
    },
  },
];
