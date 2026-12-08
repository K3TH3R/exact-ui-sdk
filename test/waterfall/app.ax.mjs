import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./waterfall-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 25;
const chunks = (rows, size = CHUNK) => Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, i * size + size));
const feed = (evaluate, testId, text) => evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="${testId}"]'), ${JSON.stringify(text)})`);
const REPLAY = `(() => {
  const area = () => document.querySelector('[data-testid="waterfall-replay"]');
  const grid = () => document.querySelector('[data-testid="r"]');
  const seen = { v: '', e: '', h: '' };
  const log = (k) => document.querySelector('[data-testid="replay-log-' + k + '"]').textContent;
  const fresh = (k) => { const all = log(k); const added = all.slice(seen[k].length); seen[k] = all; return added.split(';').slice(0, -1); };
  const nameOf = (el) => { const id = el?.dataset?.testid ?? ''; const row = /^r-row-(.*)$/.exec(id); if (row) return decodeURIComponent(row[1]); const cell = /^r-cell-(.*)-(\\d+)$/.exec(id); return cell ? decodeURIComponent(cell[1]) + ':' + cell[2] : '-'; };
  const owned = (el) => nameOf(el) !== '-';
  window.__wfReset = (line) => { for (const value of ['', line]) { area().value = value; area().dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); } seen.v = log('v'); seen.e = log('e'); seen.h = log('h'); };
  window.__wfRead = (prevented) => {
    const v = fresh('v'); const e = fresh('e'); const h = fresh('h');
    const rows = [...grid().querySelectorAll('[role="row"][data-testid^="r-row-"]')];
    return [v.length ? (v.at(-1) || 'none') : '-', e.length ? e.at(-1) : '-', h.length ? h.join('+') : '-', nameOf(document.activeElement), [...grid().querySelectorAll('[tabindex="0"]')].map(nameOf).join('+'), prevented === null ? '-' : prevented ? '1' : '0', rows.map(nameOf).join('+')].join('/');
  };
  window.__wfCaller = (ev) => document.querySelector('[data-testid="' + (ev.split('/')[2] === 'all' ? 'replay-all' : 'replay-none') + '"]').click();
  window.__wfRun = (events) => events.map((ev) => {
    const [, kind, name = '', extra = ''] = ev.split('/');
    const by = (id) => document.querySelector('[data-testid="' + id + '"]');
    const part = encodeURIComponent(name);
    if (kind === 'tab') { const stop = grid().querySelector('[tabindex="0"]'); if (!stop) return 'x'; stop.focus(); return window.__wfRead(null); }
    if (kind === 'out') { by('replay-outside').focus(); return window.__wfRead(null); }
    if (kind === 'k') {
      if (!owned(document.activeElement)) return 'x';
      const event = new KeyboardEvent('keydown', { key: name === 'Space' ? ' ' : name, shiftKey: extra.includes('S'), altKey: extra.includes('A'), ctrlKey: extra.includes('C'), metaKey: extra.includes('M'), bubbles: true, cancelable: true });
      document.activeElement.dispatchEvent(event);
      return window.__wfRead(event.defaultPrevented);
    }
    if (!by('r-row-' + part)) return 'x';
    const el = kind === 'p' ? (extra === '0' ? by('r-row-' + part) : by('r-cell-' + part + '-' + extra)) : by('r-indicator-' + part);
    el.focus();
    el.click();
    return window.__wfRead(null);
  });
})()`;
const EXACT = { exact: true };
const NAMES = [["text", "key", "value"], ["next", "item", "index"], ["e", "id", "open"], ["query", "sizes", "top"], ["left", "items", "expanded"], ["row", "cell", "stop"], ["label", "format", "direction"], ["wfR", "wfFocus", "wfRow"], ["wfKey", "wfSight", "wfEvent"], ["wfTo", "wfName", "wfPart"], ["select", "change", "highlight"], ["onSelect", "onToggle", "onMove"], ["s", "x", "n"], ["store", "toggle", "move"], ["prefix", "template", "rtl"], ["pressed", "keyed", "focused"], ["indicated", "cellRow", "cellCol"], ["onValueChange", "onExpandedChange", "onHighlight"], ["k", "ats", "t"]];
const row = (value, id = 'requests') => `${id}-row-${encodeURIComponent(value)}`;
const cell = (value, column, id = 'requests') => `${id}-cell-${encodeURIComponent(value)}-${column}`;
const indicator = (value, id = 'requests') => `${id}-indicator-${encodeURIComponent(value)}`;
const bar = (value, id = 'requests') => cell(value, 3, id);
const shown = ({ evaluate }, id = 'requests') => evaluate(`[...document.querySelectorAll('[data-testid="${id}"] [role="row"][data-testid]')].map((el) => el.querySelector('[role="rowheader"]').textContent.replace(/[▸▾]/g, ''))`);
const stops = ({ evaluate }, id = 'requests') => evaluate(`[...document.querySelectorAll('[data-testid="${id}"] [tabindex="0"]')].map((el) => el.dataset.testid)`);
const variable = ({ evaluate }, testId, name) => evaluate(`getComputedStyle(document.querySelector('[data-testid=${JSON.stringify(testId)}]')).getPropertyValue(${JSON.stringify(name)}).trim()`);
const enter = async ({ focus, keyAtFocus }) => {
  await focus('before');
  await keyAtFocus('Tab');
};
const keys = async ({ keyAtFocus, focusedId }, list) => {
  const seen = [];
  for (const key of list) {
    await keyAtFocus(key);
    seen.push(await focusedId());
  }
  return seen;
};

export default [
  {
    name: 'Waterfall is a treegrid named by its label whose spans start collapsed, with only the top-level rows showing, each with its level and whether it expands',
    async run(t) {
      const { tap, one, attribute, equal } = t;
      await tap('page-waterfall');
      equal(await one('treegrid', 'Requests', EXACT), 'requests', 'the treegrid named Requests');
      equal([await attribute(row('document'), 'aria-expanded'), await attribute(row('font'), 'aria-expanded'), await attribute(row('document'), 'aria-level'), await attribute(row('document'), 'role')], ['false', null, '1', 'row'], 'aria-expanded on GET / and GET /font.woff2, and the level and role of GET /');
      equal(await Promise.all(['document', 'font'].map(async (k) => [await attribute(row(k), 'aria-posinset'), await attribute(row(k), 'aria-setsize')])), [['1', '2'], ['2', '2']], 'aria-posinset and aria-setsize on top-level rows');
      equal(await shown(t), ['GET /', 'GET /font.woff2'], 'the rows that show');
    },
  },
  {
    name: 'Waterfall a click on a span\'s indicator expands it without selecting it, reports the expansion and focuses its row',
    async run(t) {
      const { tap, mouseClickOn, attribute, lastAction, focusedId, equal } = t;
      await tap('page-waterfall');
      await mouseClickOn(indicator('document'));
      equal([await attribute(row('document'), 'aria-expanded'), await attribute(row('document'), 'aria-selected'), await attribute(row('script'), 'aria-level'), await lastAction(), await focusedId()], ['true', null, '2', 'expanded document', row('document')], 'GET /, GET /app.js, the last action and the focus after a click on the indicator');
      equal(await Promise.all(['styles', 'script'].map(async (k) => [await attribute(row(k), 'aria-posinset'), await attribute(row(k), 'aria-setsize')])), [['1', '2'], ['2', '2']], 'aria-posinset and aria-setsize on expanded child rows');
      equal(await shown(t), ['GET /', 'GET /app.css', 'GET /app.js', 'GET /font.woff2'], 'the rows that show');
    },
  },
  {
    name: 'Waterfall a click on a row\'s cell selects the row and focuses the cell',
    async run(t) {
      const { tap, mouseClickOn, attribute, lastAction, focusedId, equal } = t;
      await tap('page-waterfall');
      await mouseClickOn(bar('font'));
      equal([await focusedId(), await attribute(row('font'), 'aria-selected'), await attribute(row('document'), 'aria-selected'), await lastAction()], [bar('font'), 'true', null, 'selected font'], 'the focus, the selection and the last action after a click on the bar of GET /font.woff2');
      await mouseClickOn(cell('document', 2));
      equal([await focusedId(), await attribute(row('document'), 'aria-selected'), await lastAction()], [cell('document', 2), 'true', 'selected document'], 'after a click on the status of GET /');
    },
  },
  {
    name: 'Waterfall whose caller refuses expanding a span keeps it collapsed',
    async run(t) {
      const { tap, mouseClickOn, attribute, focusedId, keyAtFocus, equal } = t;
      await tap('page-waterfall-cancel');
      await mouseClickOn(indicator('document'));
      equal(await attribute(row('document'), 'aria-expanded'), 'false', 'GET / after a click on its indicator, which the caller refuses');
      await keyAtFocus('ArrowRight');
      equal([await attribute(row('document'), 'aria-expanded'), await focusedId()], ['false', row('document')], 'GET / and the focus after ArrowRight, which the caller refuses too');
      await keyAtFocus('ArrowRight');
      equal([await attribute(row('document'), 'aria-expanded'), await focusedId()], ['false', row('document')], 'a refused expansion leaves ArrowRight asking to expand again, as upstream\'s does, rather than moving into the cells');
    },
  },
  {
    name: 'Waterfall caller expands every span with waterfallBranches, collapses them all, and reveals a span with waterfallAncestors, focusing its row',
    async run(t) {
      const { tap, press, focusedId, equal } = t;
      await tap('page-waterfall');
      await press('button', 'Expand all');
      equal(await shown(t), ['GET /', 'GET /app.css', 'GET /app.js', 'GET /api/user', 'GET /api/flags', 'GET /font.woff2'], 'the rows after Expand all');
      await press('button', 'Collapse all');
      equal(await shown(t), ['GET /', 'GET /font.woff2'], 'the rows after Collapse all');
      await press('button', 'Reveal flags');
      equal([await focusedId(), (await shown(t)).includes('GET /api/flags')], [row('flags'), true], 'the focus and GET /api/flags after Reveal flags');
    },
  },
  {
    name: 'Waterfall collapsing a span from its indicator moves focus from a cell inside it to the span\'s row',
    async run(t) {
      const { tap, mouseClickOn, focusedId, equal } = t;
      await tap('page-waterfall-nested');
      await mouseClickOn(bar('user'));
      equal(await focusedId(), bar('user'), 'the focus after a click on the bar of GET /api/user');
      await mouseClickOn(indicator('document'));
      equal([await focusedId(), await stops(t)], [row('document'), [row('document')]], 'the focus and the Tab stop after collapsing GET /');
    },
  },
  {
    name: 'Waterfall is one Tab stop, on its first row, and Tab leaves it',
    async run(t) {
      const { tap, keyAtFocus, focusedId, equal } = t;
      await tap('page-waterfall-expanded');
      equal(await stops(t), [row('document')], 'the elements with tabindex 0');
      await enter(t);
      equal(await focusedId(), row('document'), 'the focus after Tab from Before');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'after', 'the focus after Tab from GET /');
    },
  },
  {
    name: 'Waterfall Down and Up move between rows, Home and End to the first and last, and Page Down and Page Up ten rows, stopping at the ends',
    async run(t) {
      const { tap, equal } = t;
      await tap('page-waterfall-expanded');
      await enter(t);
      equal(await keys(t, ['ArrowDown', 'ArrowDown', 'ArrowUp', 'End', 'Home', 'PageDown', 'PageUp', 'ArrowUp']), [row('styles'), row('script'), row('styles'), row('font'), row('document'), row('font'), row('document'), row('document')], 'the focus after each key');
    },
  },
  {
    name: 'Waterfall Right expands a collapsed row, then moves into its cells and stops at the last',
    async run(t) {
      const { tap, focus, attribute, equal } = t;
      await tap('page-waterfall-expanded');
      await focus(row('script'));
      const seen = await keys(t, ['ArrowRight']);
      equal([await attribute(row('script'), 'aria-expanded'), ...seen], ['true', row('script')], 'GET /app.js and the focus after ArrowRight');
      equal(await keys(t, ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight']), [cell('script', 1), cell('script', 2), bar('script'), bar('script')], 'the focus after ArrowRight four more times');
    },
  },
  {
    name: 'Waterfall Left moves back through the cells to the row, then to the parent, then collapses it',
    async run(t) {
      const { tap, focus, attribute, equal } = t;
      await tap('page-waterfall-expanded');
      await focus(row('styles'));
      equal(await keys(t, ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft']), [cell('styles', 1), cell('styles', 2), cell('styles', 1), row('styles'), row('document')], 'the focus after each key');
      equal(await keys(t, ['ArrowLeft']), [row('document')], 'the focus after ArrowLeft on GET /');
      equal(await attribute(row('document'), 'aria-expanded'), 'false', 'GET / after ArrowLeft on it');
    },
  },
  {
    name: 'Waterfall Down and Up in a cell keep its column',
    async run(t) {
      const { tap, focus, equal } = t;
      await tap('page-waterfall-expanded');
      await focus(row('styles'));
      equal(await keys(t, ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'ArrowUp']), [cell('styles', 1), cell('styles', 2), cell('script', 2), cell('styles', 2), cell('document', 2)], 'the focus after each key');
    },
  },
  {
    name: 'Waterfall Home and End in a cell go to the row\'s ends, and with Control to the first and last row in the same column',
    async run(t) {
      const { tap, focus, equal } = t;
      await tap('page-waterfall-expanded');
      await focus(row('styles'));
      equal(await keys(t, ['ArrowRight', 'End', 'Home', 'ArrowRight', 'Control+End', 'Control+Home']), [cell('styles', 1), bar('styles'), cell('styles', 1), cell('styles', 2), cell('font', 2), cell('document', 2)], 'the focus after each key');
    },
  },
  {
    name: 'Waterfall a focused cell keeps the Tab stop',
    async run(t) {
      const { tap, focus, focusedId, keyAtFocus, equal } = t;
      await tap('page-waterfall-expanded');
      await focus(row('styles'));
      await keys(t, ['ArrowRight', 'ArrowRight']);
      equal(await stops(t), [cell('styles', 2)], 'the elements with tabindex 0 while the status of GET /app.css has focus');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'after', 'the focus after Tab');
      await keyAtFocus('Shift+Tab');
      equal(await focusedId(), cell('styles', 2), 'the focus after Shift+Tab back');
    },
  },
  {
    name: 'Waterfall a cell its caller hides by collapsing gives up the Tab stop to the collapsed span, and focus moves there',
    async run(t) {
      const { tap, focus, press, focusedId, equal } = t;
      await tap('page-waterfall-expanded');
      await press('button', 'Expand all');
      await focus(row('user'));
      equal(await keys(t, ['ArrowRight']), [cell('user', 1)], 'the focus after ArrowRight on GET /api/user');
      await focus(cell('user', 1));
      await press('button', 'Collapse all');
      equal(await stops(t), [row('document')], 'the Tab stop after Collapse all, pressed from outside the waterfall');
      await press('button', 'Expand all');
      equal(await stops(t), [row('document')], 'the Tab stop after Expand all again');
      await focus(row('user'));
      await keys(t, ['ArrowRight']);
      await t.evaluate(`document.querySelector('[data-testid="collapse-all"]').click()`);
      await t.wait(16);
      equal([await focusedId(), await stops(t)], [row('document'), [row('document')]], 'the focus and the Tab stop after a script collapses the span around the focused cell');
    },
  },
  {
    name: 'Waterfall Enter and Space select the focused row, from the row or a cell',
    async run(t) {
      const { tap, focus, keyAtFocus, attribute, lastAction, equal } = t;
      await tap('page-waterfall-expanded');
      await focus(row('styles'));
      await keyAtFocus('Enter');
      equal(await attribute(row('styles'), 'aria-selected'), 'true', 'GET /app.css after Enter');
      await keys(t, ['ArrowDown', 'ArrowRight', 'ArrowRight']);
      await keyAtFocus(' ');
      equal([await attribute(row('script'), 'aria-selected'), await attribute(row('styles'), 'aria-selected'), await lastAction()], ['true', null, 'selected script'], 'GET /app.js, GET /app.css and the last action after Space in a cell of GET /app.js');
    },
  },
  {
    name: 'Waterfall typing moves to the next row whose name starts with what was typed',
    async run(t) {
      const { tap, focus, equal } = t;
      await tap('page-waterfall-expanded');
      await focus(row('document'));
      const seen = await keys(t, ['G', 'E', 'T', ' ', '/', 'f']);
      equal(seen.at(-1), row('font'), 'the focus after typing GET /f');
    },
  },
  {
    name: 'Waterfall leaves Alt and Control with the arrows to the page, and moves with Shift as with the arrow alone',
    async run(t) {
      const { tap, focus, attribute, equal } = t;
      await tap('page-waterfall-expanded');
      await focus(row('styles'));
      equal(await keys(t, ['Alt+ArrowDown', 'Control+ArrowDown', 'Alt+ArrowLeft', 'Control+ArrowRight', 'Shift+ArrowDown']), [row('styles'), row('styles'), row('styles'), row('styles'), row('script')], 'the focus after each chord');
      equal(await attribute(row('document'), 'aria-expanded'), 'true', 'GET / after Alt+ArrowLeft on its child');
    },
  },
  {
    name: 'Waterfall reports each row the keyboard moves to with its place among the rows that show',
    async run(t) {
      const { tap, focus, text, equal } = t;
      await tap('page-waterfall-expanded');
      await focus(row('document'));
      await keys(t, ['ArrowDown', 'End', 'ArrowRight', 'Home', 'ArrowLeft', 'ArrowDown', 'ArrowLeft', 'Home', 'ArrowDown', 'ArrowLeft']);
      equal(await text('highlights'), 'styles@1,font@3,font@3,document@0,styles@1,document@0', 'the rows onHighlight heard, with their indexes: a move into or along the cells, and Left on a top-level row, report none, and a move that stays at the end reports the same row again');
    },
  },
  {
    name: 'Waterfall each row places its bar as a share of the range, and a range of the caller\'s moves every bar',
    async run(t) {
      const { tap, press, boxOf, equal } = t;
      await tap('page-waterfall-expanded');
      const place = async (value) => [await variable(t, row(value), '--waterfall-start'), await variable(t, row(value), '--waterfall-size')];
      equal([await place('document'), await place('styles'), await place('font')], [['0%', '50%'], ['6%', '17%'], ['50%', '50%']], 'the start and size of GET /, GET /app.css and GET /font.woff2');
      const drawn = await t.evaluate(`(() => { const cell = document.querySelector('[data-testid="${bar('font')}"]'); const fill = cell.firstElementChild; const a = cell.getBoundingClientRect(); const b = fill.getBoundingClientRect(); return [Math.round(((b.left - a.left) / a.width) * 100), Math.round((b.width / a.width) * 100)]; })()`);
      equal(drawn, [50, 50], 'where the bar of GET /font.woff2 is drawn, as percentages of its cell');
      await press('button', 'Zoom');
      equal([await place('styles'), await place('document')], [['0%', '0%'], ['0%', '100%']], 'GET /app.css and GET / after Zoom to 500 to 1000');
    },
  },
  {
    name: 'Waterfall each bar tells screen readers when its span starts and how long it lasts',
    async run(t) {
      const { tap, attribute, equal } = t;
      await tap('page-waterfall-expanded');
      equal([await attribute(bar('styles'), 'aria-label'), await attribute(bar('font'), 'aria-label')], ['Starts at 120 ms, lasts 340 ms', 'Starts at 1 sec, lasts 1 sec'], 'the labels of the bars of GET /app.css and GET /font.woff2');
    },
  },
  {
    name: 'Waterfall axis shows round times hidden from screen readers, and a mark the caller places',
    async run(t) {
      const { tap, evaluate, equal } = t;
      await tap('page-waterfall');
      const ticks = await evaluate(`[...document.querySelectorAll('[data-testid="requests"] [role="columnheader"] [aria-hidden="true"] *')].filter((el) => getComputedStyle(el).getPropertyValue('--waterfall-tick').trim() !== '' && !el.parentElement.closest('[style*="--waterfall-tick"]')).map((el) => [el.textContent, getComputedStyle(el).getPropertyValue('--waterfall-tick').trim()])`);
      equal(ticks, [['0 sec', '0%'], ['0.5 sec', '25%'], ['1 sec', '50%'], ['1.5 sec', '75%']], 'the ticks and their places');
      const mark = await evaluate(`(() => { const el = [...document.querySelectorAll('[data-testid="requests"] [role="columnheader"] *')].filter((node) => node.textContent === 'DOMContentLoaded' && node.style.getPropertyValue('--waterfall-mark') !== '')[0]; return getComputedStyle(el).getPropertyValue('--waterfall-mark').trim(); })()`);
      equal(mark, '41%', 'the place of the DOMContentLoaded mark');
      const drawn = await evaluate(`(() => { const header = [...document.querySelectorAll('[data-testid="requests"] [role="columnheader"]')].at(-1); const el = [...header.querySelectorAll('*')].filter((node) => node.textContent === 'DOMContentLoaded' && node.style.getPropertyValue('--waterfall-mark') !== '')[0]; const a = header.getBoundingClientRect(); return Math.round(((el.getBoundingClientRect().left - a.left) / a.width) * 100); })()`);
      equal(drawn, 41, 'where the mark is drawn, as a percentage of the timeline column');
    },
  },
  {
    name: 'Waterfall exposes a treegrid of a header row and rows of a row header, cells and a bar, named in order, with their level, expansion and selection, and the page has no accessibility findings',
    async run(t) {
      const { tap, elements, findings, equal } = t;
      await tap('page-waterfall-styles');
      const all = await elements();
      const grid = all.find((el) => el.role === 'treegrid');
      const under = (parent) => all.filter((el) => el.parent === parent.i && el.role !== 'generic' && el.role !== 'none' && el.role !== 'StaticText');
      const summary = under(grid).map((r) => [r.role, r.name, r.states.level ?? null, r.states.expanded ?? null, r.states.selected ?? null, under(r).map((c) => `${c.role} ${c.name}`)]);
      equal(summary, [
        ['row', 'Name Status Timeline', null, null, null, ['columnheader Name', 'columnheader Status', 'columnheader Timeline']],
        ['row', 'GET / 200 Starts at 0 ms, lasts 1 sec', 1, true, null, ['rowheader GET /', 'gridcell 200', 'gridcell Starts at 0 ms, lasts 1 sec']],
        ['row', 'GET /app.css 200 Starts at 120 ms, lasts 340 ms', 2, null, true, ['rowheader GET /app.css', 'gridcell 200', 'gridcell Starts at 120 ms, lasts 340 ms']],
        ['row', 'GET /app.js 200 Starts at 120 ms, lasts 480 ms', 2, false, null, ['rowheader GET /app.js', 'gridcell 200', 'gridcell Starts at 120 ms, lasts 480 ms']],
        ['row', 'GET /font.woff2 200 Starts at 1 sec, lasts 1 sec', 1, null, null, ['rowheader GET /font.woff2', 'gridcell 200', 'gridcell Starts at 1 sec, lasts 1 sec']],
      ], 'the treegrid\'s rows and their cells');
      equal(await findings(), [], 'accessibility findings');
    },
  },
  {
    name: 'Waterfall has no accessibility findings with every span collapsed',
    async run(t) {
      const { tap, findings, equal } = t;
      await tap('page-waterfall');
      equal(await findings(), [], 'accessibility findings with every span collapsed');
    },
  },
  {
    name: 'Waterfall selected from the start holds the Tab stop on the selected row, and has no accessibility findings with nested spans expanded, a span selected and a cell focused',
    async run(t) {
      const { tap, focus, findings, equal } = t;
      await tap('page-waterfall-user');
      equal(await stops(t), [row('user')], 'the elements with tabindex 0');
      await focus(row('user'));
      await keys(t, ['ArrowRight']);
      equal(await findings(), [], 'accessibility findings with GET /api/user selected and its row header focused');
    },
  },
  {
    name: 'Waterfall right to left by its own direction inside a left-to-right page: Left expands a span, then moves into its cells, Right moves back out, to the parent, and collapses it, and bars run from the right',
    async run(t) {
      const { tap, focus, attribute, equal } = t;
      await tap('page-waterfall-rtl');
      await focus(row('document'));
      equal(await keys(t, ['ArrowLeft']), [row('document')], 'the focus after ArrowLeft');
      equal(await attribute(row('document'), 'aria-expanded'), 'true', 'GET / after ArrowLeft');
      equal(await keys(t, ['ArrowLeft', 'ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowRight']), [cell('document', 1), cell('document', 2), cell('document', 1), row('document'), row('styles'), cell('styles', 1), row('styles'), row('document'), row('document')], 'the focus after each key');
      equal(await attribute(row('document'), 'aria-expanded'), 'false', 'GET / after the last ArrowRight');
      const drawn = await t.evaluate(`(() => { const cell = document.querySelector('[data-testid="${bar('font')}"]'); const fill = cell.firstElementChild; const a = cell.getBoundingClientRect(); const b = fill.getBoundingClientRect(); return [getComputedStyle(document.querySelector('[data-testid="requests"]')).direction, getComputedStyle(document.querySelector('[data-testid="page-root"]')).direction, Math.round(((a.right - b.right) / a.width) * 100), Math.round((b.width / a.width) * 100)]; })()`);
      equal(drawn, ['rtl', 'ltr', 50, 50], 'the waterfall\'s own direction inside a left-to-right page, and where the bar of GET /font.woff2 is drawn from the right');
    },
  },
  {
    name: 'Waterfall kitchen sink: every variant is named, shows its rows with one Tab stop and its first bar\'s label, the selected variant\'s stop is on its selection, the controller variant expands, collapses and reveals, and the right-to-left variant expands with Left',
    async run(t) {
      const { tap, evaluate, focus, focusedId, keyAtFocus, attribute, pageErrors, equal } = t;
      await tap('page-kitchen');
      const cards = await evaluate(`[...document.querySelectorAll('[data-testid^="variant-"]')].map((card) => { const grid = card.querySelector('[role="treegrid"]'); const rows = [...grid.querySelectorAll('[role="row"][data-testid]')]; return [card.dataset.testid.slice(8), grid.getAttribute('aria-label') !== '', rows.length, grid.querySelectorAll('[tabindex="0"]').length, rows[0].querySelector('[role="gridcell"][aria-label]').getAttribute('aria-label')]; })`);
      equal(cards, [
        ['default-rows', true, 2, 1, 'Starts at 0 ms, lasts 1 sec'],
        ['columns', true, 2, 1, 'Starts at 0 ms, lasts 1 sec'],
        ['expanded', true, 6, 1, 'Starts at 0 ms, lasts 1 sec'],
        ['selected', true, 6, 1, 'Starts at 0 ms, lasts 1 sec'],
        ['controller', true, 2, 1, 'Starts at 0 ms, lasts 1 sec'],
        ['range', true, 6, 1, 'Starts at 0 ms, lasts 1 sec'],
        ['format-function', true, 2, 1, 'Starts at 0.00 s, lasts 1.00 s'],
        ['format-options', true, 2, 1, 'Starts at 0ms, lasts 1,000ms'],
        ['bar-label', true, 2, 1, 'GET / took 1 sec'],
        ['locale', true, 2, 1, 'Starts at 0 ms, lasts 1 Sek.'],
        ['page-lang', true, 2, 1, 'Starts at 0 ms, lasts 1 s'],
        ['rtl', true, 4, 1, 'Starts at 0 ms, lasts 1 sec'],
      ], 'each variant: its name, rows, Tab stops and first bar\'s label');
      equal(await attribute(row('user', 'card-selected'), 'tabindex'), '0', 'the Tab stop of the selected variant');
      await tap('card-controller-expand');
      equal(await shown(t, 'card-controller'), ['GET /', 'GET /app.css', 'GET /app.js', 'GET /api/user', 'GET /api/flags', 'GET /font.woff2'], 'the controller variant after expandAll()');
      await tap('card-controller-collapse');
      equal(await shown(t, 'card-controller'), ['GET /', 'GET /font.woff2'], 'after collapseAll()');
      await tap('card-controller-reveal');
      equal(await focusedId(), row('flags', 'card-controller'), 'the focus after reveal(\'flags\')');
      await focus(row('script', 'card-rtl'));
      await keyAtFocus('ArrowLeft');
      equal([await attribute(row('script', 'card-rtl'), 'aria-expanded'), (await shown(t, 'card-rtl')).length], ['true', 6], 'GET /app.js in the right-to-left variant after ArrowLeft, and its rows');
      equal(await pageErrors(), [], 'console and page errors');
    },
  },
  {
    name: 'Waterfall network requests example: one Tab stop, Down to app.css, then into its bar, whose label is the caller\'s, under an axis of ticks',
    async run(t) {
      const { tap, focus, keyAtFocus, focusedId, attribute, evaluate, equal } = t;
      await tap('page-network');
      equal(await stops(t, 'network'), [row('document', 'network')], 'the Tab stop');
      await focus(row('document', 'network'));
      await keyAtFocus('ArrowDown');
      equal(await focusedId(), row('styles', 'network'), 'the focus after ArrowDown');
      await keyAtFocus('ArrowRight');
      await keyAtFocus('End');
      equal([await focusedId(), await attribute(bar('styles', 'network'), 'aria-label')], [bar('styles', 'network'), '8 kB, starts at 190 ms, takes 96 ms'], 'the focus and its label after ArrowRight and End');
      const ticks = await evaluate(`[...document.querySelectorAll('[data-testid="network"] [role="columnheader"] [aria-hidden="true"] *')].filter((el) => el.textContent !== '' && el.children.length === 0).map((el) => el.textContent)`);
      equal(ticks.length > 0 && ticks.length <= 5, true, `ticks, at most five: ${JSON.stringify(ticks)}`);
    },
  },
  {
    name: 'Waterfall checkout trace example: Right expands payments.charge, Enter selects gateway.capture, and Collapse All closes every span',
    async run(t) {
      const { tap, focus, keyAtFocus, text, equal } = t;
      await tap('page-trace');
      await focus(row('payment', 'trace'));
      await keyAtFocus('ArrowRight');
      equal((await shown(t, 'trace')).includes('gateway.capture'), true, 'gateway.capture shows after ArrowRight');
      await keyAtFocus('ArrowDown');
      await keyAtFocus('ArrowDown');
      await keyAtFocus('Enter');
      equal(await text('trace-log'), 'Selected gateway', 'what the example logged');
      await tap('trace-collapse');
      equal(await shown(t, 'trace'), ['POST /checkout'], 'the rows after Collapse All');
    },
  },
  {
    name: 'Waterfall dashboard example: Zoom In stretches the metrics span past the range\'s edge and shows smaller steps',
    async run(t) {
      const { tap, evaluate, equal } = t;
      await tap('page-zoom');
      const size = () => variable(t, row('metrics', 'dashboard'), '--waterfall-size');
      const ticks = () => evaluate(`[...document.querySelectorAll('[data-testid^="dashboard-tick-"]')].map((el) => el.textContent)`);
      const before = [await size(), await ticks()];
      await tap('zoom-in');
      await tap('zoom-in');
      const after = [await size(), await ticks()];
      equal(before[0] !== after[0], true, `the size of metrics changes: ${before[0]} then ${after[0]}`);
      equal([before[1], after[1]], [['0 sec', '0.2 sec', '0.4 sec', '0.6 sec', '0.8 sec', '1 sec'], ['450 ms', '500 ms', '550 ms', '600 ms', '650 ms', '700 ms']], 'the ticks before and after Zoom In twice');
    },
  },
  {
    name: 'Waterfall builds and runs around caller actions named after common words, its own old internal names and its parts\' props (text, key, value, next, item, index, e, id, open, query, sizes, top, left, items, expanded, row, cell, stop, label, format, direction, wfR, wfFocus, wfRow, wfKey, wfSight, wfEvent, wfTo, wfName, wfPart, select, change, highlight, onSelect, onToggle, onMove, s, x, n, store, toggle, move, prefix, template, rtl, pressed, keyed, focused, indicated, cellRow, cellCol, onValueChange, onExpandedChange, onHighlight, k, ats, t), so no name of its own, which all begin with wfall, captures one',
    async run(t) {
      const { tap, focus, keyAtFocus, mouseClickOn, text, equal } = t;
      await tap('page-names');
      const heard = [];
      const want = [];
      for (const [i, [v, e, h]] of NAMES.entries()) {
        await focus(`n${i}-row-font`);
        await keyAtFocus('Enter');
        heard.push(await text('names-heard')); want.push(`${v} font`);
        await focus(`n${i}-row-document`);
        await keyAtFocus('ArrowRight');
        heard.push(await text('names-heard')); want.push(`${e} document`);
        await keyAtFocus('ArrowDown');
        heard.push(await text('names-heard')); want.push(`${h} font 1`);
      }
      equal(heard, want, 'what each caller\'s action heard');
    },
  },
  {
    name: 'Waterfall time axis and row helpers answer as upstream\'s spanRange, percentAt, spanPlacement, tickTimes, waterfallTicks, formatTime and visibleWaterfallRows over every case in the recorded corpus',
    async run(t) {
      const { tap, evaluate, equal } = t;
      await tap('page-corpus');
      const wrong = [];
      for (const chunk of chunks(CORPUS.helpers, 200)) {
        await feed(evaluate, 'waterfall-helpers-corpus', chunk.map((row) => row.slice(0, -1).join(';')).join('\n'));
        const answers = await evaluate(`[...document.querySelectorAll('[data-testid^="waterfall-helpers-answer-"]')].map((el) => el.textContent)`);
        chunk.forEach((row, i) => { if (answers[i] !== row.at(-1)) wrong.push([row.slice(0, -1).join(';'), answers[i], row.at(-1)]); });
      }
      equal(wrong.slice(0, 20), [], `helper answers that differ from upstream's (${wrong.length} of ${CORPUS.helpers.length})`);
    },
  },
  {
    name: 'Waterfall focus, Tab stops, reported selection and expansion, highlights and prevented keys follow upstream\'s waterfall over every event sequence in the recorded corpus, driven through the component itself, apart from Space during a typed search, whose default Exact\'s host prevents on a pressable row',
    async run(t) {
      const { tap, evaluate, wait, equal } = t;
      await tap('page-replay');
      await evaluate(REPLAY);
      const typing = (ev) => { const [, kind, name = ''] = ev.split('/'); return kind === 'k' && (name.length === 1 || name === 'Space'); };
      const wrong = [];
      let spaces = 0;
      for (const c of CORPUS.cases) {
        await evaluate(`window.__wfReset(${JSON.stringify(c.slice(0, 3).join(';'))})`);
        await wait(16);
        const events = c[3].split(',');
        const got = [];
        let burst = [];
        const flush = async () => { if (burst.length) { got.push(...await evaluate(`window.__wfRun(${JSON.stringify(burst)})`)); burst = []; } };
        let before = 0;
        for (const [at, ev] of events.entries()) {
          const when = Number(ev.split('/')[0]);
          if (when - before >= 500) {
            await flush();
            if (events.slice(at).some(typing)) await wait(600);
          }
          before = when;
          if (ev.split('/')[1] === 'c') {
            await flush();
            await evaluate(`window.__wfCaller(${JSON.stringify(ev)})`);
            await wait(32);
            got.push(await evaluate('window.__wfRead(null)'));
          } else burst.push(ev);
        }
        await flush();
        const want = c[4].split(',');
        const hostSpace = (step, i) => events[i].split('/')[2] === 'Space' && want[i].split('/')[5] === '0' && step === want[i].split('/').map((x, k) => (k === 5 ? '1' : x)).join('/');
        spaces += got.filter(hostSpace).length;
        if (got.some((step, i) => step !== want[i] && !hostSpace(step, i)) || got.length !== want.length) wrong.push([c.slice(0, 4).join(';'), got.join(','), c[4]]);
      }
      equal(spaces > 0, true, 'Space while a search is being typed, which upstream leaves to the browser, shows as prevented in some sequences');
      equal(wrong.slice(0, 6).map(([a, b, c]) => [a.split(';').slice(1).join(';'), b.split(',').map((x, i) => x === c.split(',')[i] ? '=' : x + ' | ' + c.split(',')[i]).join(',')]), [], `sequences that differ from upstream's (${wrong.length} of ${CORPUS.cases.length})`);
    },
  },
  {
    name: 'Waterfall renders a trace of 6,000 spans, every one showing, and takes End, Home, Down, Enter and Right there, at its stated limit',
    async run(t) {
      const { tap, count, focus, keyAtFocus, focusedId, text, ownErrors, equal } = t;
      await tap('page-long-2000-open');
      equal(await count('[data-testid="long"] [role="row"]'), 6000, 'the rows that show');
      await focus('long-row-request-1');
      const seen = [];
      for (const key of ['End', 'Home', 'ArrowDown', 'Enter', 'ArrowRight']) { await keyAtFocus(key); seen.push(await focusedId()); }
      equal(seen, ['long-row-request-2000-body', 'long-row-request-1', 'long-row-request-1-dns', 'long-row-request-1-dns', 'long-cell-request-1-dns-1'], 'the focus after each key');
      equal([await text('last-action'), await ownErrors()], ['selected request-1-dns', []], 'the last action and the session\'s errors');
    },
  },
  {
    name: 'Waterfall app bundle, which uses the header row, the axis and marks, holds the tick and mark variables and the column header role that the waterfall-alone fixture looks for',
    async run({ evaluate, equal }) {
      const text = await evaluate(`(async () => { const url = [...document.scripts].map((s) => s.src).concat(performance.getEntriesByType('resource').map((e) => e.name)).find((u) => /\\/app-[^/]*\\.js$/.test(u)); return url ? (await fetch(url)).text() : ''; })()`);
      equal(['--waterfall-tick', '--waterfall-mark', 'columnheader'].map((pattern) => text.split(pattern).length - 1 > 0), [true, true, true], 'each pattern in the bundle');
    },
  },
  {
    name: 'Waterfall page with every span expanded, its header row, axis and mark, has no layout finding at the largest text size',
    async run({ tap, press, largestText, equal }) {
      await tap('page-waterfall-nested');
      await press('button', 'Expand all');
      equal(await largestText('the waterfall page with every span expanded'), [], 'largest text size findings');
    },
  },
  {
    name: 'Waterfall collapses and expands again within the evaluation budget with every span expanded, at 1,500 spans and at its stated limit of 6,000, by ArrowLeft and by an indicator',
    async run(t) {
      const { tap, focus, keyAtFocus, mouseClickOn, text, attribute, focusedId, equal } = t;
      for (const [page, n] of [['page-long-500-open', 500], ['page-long-2000-open', 2000]]) {
        if (n === 2000) await tap('page-back');
        await tap(page);
        await focus('long-row-request-3');
        await keyAtFocus('ArrowLeft');
        const left = [await text('last-action'), await attribute('long-row-request-3', 'aria-expanded')];
        await t.evaluate(`document.querySelector('[data-testid="long-indicator-request-2"]').scrollIntoView({ block: 'center' })`);
        await mouseClickOn('long-indicator-request-2');
        const pressed = [await text('last-action'), await attribute('long-row-request-2', 'aria-expanded')];
        await t.evaluate(`document.querySelector('[data-testid="long-indicator-request-2"]').scrollIntoView({ block: 'center' })`);
        await mouseClickOn('long-indicator-request-2');
        const again = [await text('last-action'), await attribute('long-row-request-2', 'aria-expanded'), await focusedId()];
        equal([left, pressed, again], [[`expanded ${n - 1}`, 'false'], [`expanded ${n - 2}`, 'false'], [`expanded ${n - 1}`, 'true', 'long-row-request-2']], `${n * 3} spans: after ArrowLeft on request 3 and two presses on the indicator of request 2`);
      }
    },
  },
  {
    name: 'Waterfall whose caller collapses around the selected row before anything had focus gives the Tab stop to the collapsed span, as upstream\'s remembered stop does, also when the caller selected the row from outside',
    async run(t) {
      const { tap, focus, keyAtFocus, focusedId, wait, equal } = t;
      const probeStops = () => t.evaluate(`[...document.querySelectorAll('[data-testid="w"] [tabindex="0"]')].map((el) => el.dataset.testid)`);
      await tap('page-probe-selc');
      const before = await probeStops();
      await tap('probe-collapse');
      await wait(100);
      const after = await probeStops();
      await focus('probe-before');
      await keyAtFocus('Tab');
      equal([before, after, await focusedId()], [['w-row-c'], ['w-row-b'], 'w-row-b'], 'the Tab stop before and after the collapse, and the focus after Tab');
      await tap('page-back');
      await tap('page-probe-open');
      const first = await probeStops();
      await tap('probe-select-c');
      await wait(100);
      const chosen = await probeStops();
      await tap('probe-collapse');
      await wait(100);
      equal([first, chosen, await probeStops()], [['w-row-a'], ['w-row-c'], ['w-row-b']], 'the Tab stop at first, after the caller selects Gamma and after it collapses Beta');
    },
  },
  {
    name: 'Waterfall leaves focus alone when the caller collapses around a row focus left for nothing 300 ms before, and still moves it when the collapse removed the focused row',
    async run(t) {
      const { tap, focus, focusedId, evaluate, mouseClickOn, wait, equal } = t;
      await tap('page-probe-open');
      await focus('w-row-c');
      await evaluate('document.activeElement.blur()');
      const blurred = await focusedId();
      await wait(300);
      await mouseClickOn('probe-collapse');
      await wait(200);
      const pressed = await focusedId();
      await tap('page-back');
      await tap('page-probe-open');
      await focus('w-row-c');
      await evaluate(`document.querySelector('[data-testid="probe-collapse"]').click()`);
      await wait(200);
      equal([blurred, pressed, await focusedId()], [null, 'probe-collapse', 'w-row-b'], 'the focus after a blur to nothing, after then pressing Collapse, and after a script collapses Beta while Gamma has focus');
    },
  },
  {
    name: 'Waterfall reports nothing for a press or Enter on the row already selected, or ArrowLeft on a top-level span without children',
    async run(t) {
      const { tap, mouseClickOn, focus, keyAtFocus, text, equal } = t;
      await tap('page-probe-selc');
      await mouseClickOn('w-cell-c-2');
      await mouseClickOn('w-row-c');
      await focus('w-row-c');
      await keyAtFocus('Enter');
      await focus('w-row-a');
      await keyAtFocus('ArrowLeft');
      equal(await text('probe-log'), '', 'what the caller heard');
    },
  },
  {
    name: 'Waterfall calls onHighlight before it moves focus, so a caller that moves focus as it hears the highlight is overruled, as upstream\'s is',
    async run(t) {
      const { tap, focus, keyAtFocus, focusedId, text, equal } = t;
      await tap('page-probe-steal');
      await focus('w-row-a');
      await keyAtFocus('ArrowDown');
      equal([await text('probe-log'), await focusedId()], ['|h:b@1', 'w-row-b'], 'what the caller heard and the focus after ArrowDown');
    },
  },
  {
    name: 'WebKit: Waterfall mounts without a console error, moves into a cell by keys, and moves focus to a span collapsed by its indicator or by its caller around the focused row',
    engine: 'webkit',
    async run(w) {
      const stopsOf = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid="w"] [tabindex="0"]')].map((el) => el.dataset.testid));
      await w.pageAt('page-probe-selc');
      const page = await w.pageAt('page-probe-open');
      await w.focus(page, 'w-row-b');
      await w.key(page, 'ArrowDown');
      await w.key(page, 'ArrowRight');
      w.equal(await w.focusedId(page), 'w-cell-c-1', 'the focus after ArrowDown and ArrowRight from Beta');
      await w.click(page, 'w-indicator-b');
      w.equal([await w.focusedId(page), await stopsOf(page)], ['w-row-b', ['w-row-b']], 'the focus and the Tab stop after the indicator collapses Beta');
      const again = await w.pageAt('page-probe-open');
      await w.focus(again, 'w-row-c');
      await again.evaluate(() => document.querySelector('[data-testid="probe-collapse"]').click());
      await again.waitForTimeout(300);
      w.equal([await w.focusedId(again), await stopsOf(again)], ['w-row-b', ['w-row-b']], 'the focus and the Tab stop after the caller collapses Beta around the focused Gamma');
    },
  },
  {
    name: 'Waterfall leaves focus alone through two collapses that follow focus leaving for nothing: a collapse around Beta, then one around Alpha, after focus left Gamma for the page',
    async run(t) {
      const { tap, focus, focusedId, evaluate, wait, equal } = t;
      await tap('page-probe-nested');
      await focus('w-row-c');
      await evaluate('document.activeElement.blur()');
      await wait(300);
      await evaluate(`document.querySelector('[data-testid="probe-only-a"]').click()`);
      await wait(200);
      const first = await focusedId();
      await evaluate(`document.querySelector('[data-testid="probe-collapse"]').click()`);
      await wait(200);
      const stops = await evaluate(`[...document.querySelectorAll('[data-testid="w"] [tabindex="0"]')].map((el) => el.dataset.testid)`);
      equal([first, await focusedId(), stops], [null, null, ['w-row-a']], 'the focus after the collapse around Beta, after the collapse around Alpha, and the Tab stop then');
    },
  },
];
