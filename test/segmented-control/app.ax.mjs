import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./segmented-control-corpus.json', import.meta.url), 'utf8'));
const ITEM = { List: 'view-item-list', Grid: 'view-item-grid', Board: 'view-item-board', Calendar: 'view-item-calendar' };
const CODES = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Home: 36, End: 35, Enter: 13, ' ': 32 };

const key = async (s, name, modifiers = 0) => {
  const code = name === ' ' ? 'Space' : name;
  if (modifiers & 8) await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers });
  await s.carrierCall('Input.dispatchKeyEvent', { type: name === ' ' ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: CODES[name], modifiers, ...(name === ' ' ? { text: ' ' } : {}) });
  await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: CODES[name], modifiers });
  if (modifiers & 8) await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: 0 });
  await s.wait(0);
};
const checked = async (s) => {
  const found = [];
  for (const [name, testId] of Object.entries(ITEM)) if ((await s.attribute(testId, 'aria-checked')) === 'true') found.push(name);
  return found;
};
const covers = (s, item) => s.evaluate(`((box, target) => { if (!box || !target) return false; const a = box.getBoundingClientRect(), b = target.getBoundingClientRect(); return ['x', 'y', 'width', 'height'].every((k) => Math.abs(a[k] - b[k]) <= 1); })(document.querySelector('[data-testid="view-indicator"]'), document.querySelector('[data-testid="${item}"]'))`);
const misfit = (s, item) => s.evaluate(`((box, target) => { const a = box.getBoundingClientRect(), b = target.getBoundingClientRect(); return Math.max(Math.abs(a.left - b.left), Math.abs(a.right - b.right), Math.abs(a.top - b.top), Math.abs(a.bottom - b.bottom)); })(document.querySelector('[data-testid="view-indicator"]'), document.querySelector('[data-testid="${item}"]'))`);
const clickAt = async (s, testId) => {
  const box = await s.boxOf(testId);
  await s.mouseClickAt(box.x + box.width / 2, box.y + box.height / 2);
};

export default [
  {
    name: 'Segmented control View checks List at first, and only List',
    async run(s) {
      await s.tap('page-segmented');
      s.equal(await checked(s), ['List'], 'the checked items');
      s.equal((await s.ax(ITEM.List))?.states?.checked ?? null, true, 'whether Chrome exposes List checked');
    },
  },
  {
    name: 'Segmented control a click on Grid checks it, unchecks List and reports grid',
    async run(s) {
      await s.tap('page-segmented');
      await clickAt(s, ITEM.Grid);
      s.equal([await checked(s), await s.statusText('Last action')], [['Grid'], 'grid'], 'the checked items and the last action');
    },
  },
  {
    name: 'Segmented control a click on the disabled Board changes nothing',
    async run(s) {
      await s.tap('page-segmented');
      s.equal([await s.evaluate(`document.querySelector('[data-testid="${ITEM.Board}"]').disabled`), await s.attribute(ITEM.Board, 'aria-disabled')], [true, 'true'], 'Board\'s disabled and aria-disabled');
      await clickAt(s, ITEM.Board);
      s.equal([await checked(s), await s.statusText('Last action')], [['List'], ''], 'the checked items and the last action');
    },
  },
  {
    name: 'Segmented control whose caller refuses Grid keeps List after a click on Grid',
    async run(s) {
      await s.tap('page-segmented-cancel');
      await clickAt(s, ITEM.Grid);
      s.equal(await checked(s), ['List'], 'the checked items');
    },
  },
  {
    name: 'Segmented control Show calendar checks Calendar from outside',
    async run(s) {
      await s.tap('page-segmented');
      await s.tap('segmented-show-calendar');
      s.equal(await checked(s), ['Calendar'], 'the checked items');
    },
  },
  {
    name: 'Segmented control Tab lands on the checked Grid, and the next Tab leaves for After',
    async run(s) {
      await s.tap('page-segmented-grid');
      await s.focus('segmented-before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), ITEM.Grid, 'the focus after Tab');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'segmented-after', 'the focus after a second Tab');
    },
  },
  {
    name: 'Segmented control arrow keys on both axes check the next item, pass over Board and wrap',
    async run(s) {
      await s.tap('page-segmented');
      await s.focus(ITEM.List);
      await key(s, 'ArrowRight');
      s.equal([await checked(s), await s.statusText('Last action')], [['Grid'], 'grid'], 'the checked items and the last action after ArrowRight');
      await key(s, 'ArrowDown');
      s.equal([await checked(s), await s.focusedId()], [['Calendar'], ITEM.Calendar], 'the checked items and the focus after ArrowDown');
      await key(s, 'ArrowRight');
      s.equal(await checked(s), ['List'], 'the checked items after ArrowRight from Calendar');
      await key(s, 'ArrowUp');
      s.equal(await checked(s), ['Calendar'], 'the checked items after ArrowUp from List');
    },
  },
  {
    name: 'Segmented control leaves Shift with an arrow, Home, End and Enter alone, and Space checks the focused item',
    async run(s) {
      await s.tap('page-segmented');
      await s.focus(ITEM.List);
      await key(s, 'ArrowRight', 8);
      await key(s, 'End');
      await key(s, 'Home');
      s.equal([await checked(s), await s.focusedId()], [['List'], ITEM.List], 'the checked items and the focus after Shift+ArrowRight, End and Home');
      await s.focus(ITEM.Grid);
      await key(s, 'Enter');
      s.equal(await checked(s), ['List'], 'the checked items after Enter on Grid');
      await key(s, ' ');
      s.equal(await checked(s), ['Grid'], 'the checked items after Space on Grid');
    },
  },
  {
    name: 'Segmented control without loop stops at its ends',
    async run(s) {
      await s.tap('page-segmented-loop-off');
      await s.focus(ITEM.List);
      await key(s, 'ArrowLeft');
      s.equal([await checked(s), await s.focusedId()], [['List'], ITEM.List], 'the checked items and the focus after ArrowLeft from List');
      await s.focus(ITEM.Calendar);
      await key(s, 'ArrowRight');
      s.equal(await s.focusedId(), ITEM.Calendar, 'the focus after ArrowRight from Calendar');
    },
  },
  {
    name: 'Segmented control right to left: ArrowLeft checks the next item and ArrowRight the one before',
    async run(s) {
      await s.tap('page-segmented-rtl');
      await s.focus(ITEM.List);
      await key(s, 'ArrowLeft');
      s.equal(await checked(s), ['Grid'], 'the checked items after ArrowLeft');
      await key(s, 'ArrowRight');
      s.equal(await checked(s), ['List'], 'the checked items after ArrowRight');
    },
  },
  {
    name: 'Segmented control is a radio group named View, horizontal unless it says otherwise, holding its four radios, with no findings',
    async run(s) {
      await s.tap('page-segmented');
      const group = await s.ax('view');
      s.equal([group?.role, group?.name, await s.attribute('view', 'aria-orientation')], ['radiogroup', 'View', 'horizontal'], 'the group\'s role, name and aria-orientation');
      const radios = (await s.elements()).filter((element) => element.role === 'radio').map((element) => `${element.name}${element.states?.checked ? ' [checked]' : ''}${element.states?.disabled ? ' [disabled]' : ''}`);
      s.equal(radios, ['List [checked]', 'Grid', 'Board [disabled]', 'Calendar'], 'the radios Chrome exposes');
      s.equal(await s.findings(), [], 'findings');
    },
  },
  {
    name: 'Segmented control vertical says it is vertical, and its indicator covers the checked item',
    async run(s) {
      await s.tap('page-segmented-vertical');
      s.equal(await s.attribute('view', 'aria-orientation'), 'vertical', 'the group\'s aria-orientation');
      await clickAt(s, ITEM.Grid);
      s.equal(await covers(s, ITEM.Grid), true, 'whether the indicator covers Grid');
    },
  },
  {
    name: 'Segmented control a change of orientation reaches the group and lays its items out on the new axis',
    async run(s) {
      await s.tap('page-segmented');
      await s.tap('segmented-turn');
      const list = await s.boxOf(ITEM.List);
      const grid = await s.boxOf(ITEM.Grid);
      s.equal([await s.attribute('view', 'aria-orientation'), grid.y > list.y, Math.round(grid.x - list.x)], ['vertical', true, 0], 'the group\'s aria-orientation, and Grid below List in the same column');
      s.equal(await covers(s, ITEM.List), true, 'whether the indicator covers List');
      await s.tap('segmented-turn');
      s.equal(await s.attribute('view', 'aria-orientation'), 'horizontal', 'the group\'s aria-orientation after turning back');
    },
  },
  {
    name: 'Segmented control indicator covers the checked item, and follows it',
    async run(s) {
      await s.tap('page-segmented');
      s.equal(await covers(s, ITEM.List), true, 'whether the indicator covers List');
      await clickAt(s, ITEM.Calendar);
      s.equal([await covers(s, ITEM.Calendar), await s.count('[data-testid="view-indicator"]')], [true, 1], 'whether the indicator covers Calendar, and how many indicators there are');
    },
  },
  {
    name: 'Segmented control indicator matches items of fractional widths exactly, under a scaled ancestor too',
    async run(s) {
      await s.tap('page-segmented');
      await s.evaluate(`Object.assign(document.querySelector('[data-testid="view"]').style, { display: 'grid', gridTemplateColumns: 'repeat(4, 47.5px)', gap: '4px', padding: '0' })`);
      await clickAt(s, ITEM.Calendar);
      s.equal((await misfit(s, ITEM.Calendar)) < 0.01, true, 'the indicator\'s largest distance from Calendar\'s edges under 0.01 px');
      await s.evaluate(`document.querySelector('[data-testid="view"]').parentElement.style.transform = 'scale(0.5)'`);
      await clickAt(s, ITEM.Grid);
      s.equal((await misfit(s, ITEM.Grid)) < 0.01, true, 'the indicator\'s largest distance from Grid\'s edges under 0.01 px, scaled by half');
    },
  },
  {
    name: 'Segmented control with nothing checked shows no indicator until an item is checked',
    async run(s) {
      await s.tap('page-segmented-none');
      s.equal([await checked(s), await s.count('[data-testid="view-indicator"]')], [[], 0], 'the checked items and the indicators');
      await s.focus('segmented-before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), ITEM.List, 'the focus after Tab, on the first enabled item');
      await clickAt(s, ITEM.Grid);
      s.equal(await covers(s, ITEM.Grid), true, 'whether the indicator covers Grid');
    },
  },
  {
    name: 'Segmented control Save shows the value its caller holds, view=grid, after a click on Grid, and Reset checks List again',
    async run(s) {
      await s.tap('page-segmented');
      await clickAt(s, ITEM.Grid);
      await s.tap('segmented-save');
      s.equal(await s.statusText('Submitted'), 'view=grid', 'what Save shows');
      await clickAt(s, ITEM.Calendar);
      await s.tap('segmented-reset');
      s.equal(await checked(s), ['List'], 'the checked items after Reset');
    },
  },
  {
    name: 'Segmented control disabled is aria-disabled, takes no focus from Tab and no check from a click, and Save shows nothing',
    async run(s) {
      await s.tap('page-segmented-disabled');
      s.equal(await s.attribute('view', 'aria-disabled'), 'true', 'the group\'s aria-disabled');
      await clickAt(s, ITEM.Grid);
      s.equal(await checked(s), ['List'], 'the checked items after a click on Grid');
      await s.focus('segmented-before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'segmented-after', 'the focus after Tab from Before');
      await s.tap('segmented-save');
      s.equal(await s.statusText('Submitted'), '', 'what Save shows');
      s.equal(await s.findings(), [], 'findings');
    },
  },
  {
    name: 'Segmented control read-only moves focus with the arrows without checking, and a click checks nothing',
    async run(s) {
      await s.tap('page-segmented-read-only');
      await s.focus(ITEM.List);
      await key(s, 'ArrowRight');
      s.equal([await checked(s), await s.focusedId()], [['List'], ITEM.Grid], 'the checked items and the focus after ArrowRight');
      await clickAt(s, ITEM.Calendar);
      s.equal(await checked(s), ['List'], 'the checked items after a click on Calendar');
    },
  },
  {
    name: 'Segmented control kitchen-sink cards each render and check the next item from the keyboard where they can, and reset, rendered under a for',
    async run(s) {
      await s.tap('page-segmented-kitchen-sink');
      const cards = await s.evaluate(`[...document.querySelectorAll('[data-testid^="card-"]')].map((el) => el.dataset.testid).filter((id) => !/-(value|reset)$/.test(id))`);
      s.equal(cards.length, 7, 'the number of cards');
      const failures = [];
      for (const card of cards) {
        const read = await s.evaluate(`((card) => { const radios = [...card.querySelectorAll('[role="radio"]')]; const stop = radios.find((radio) => radio.tabIndex === 0); return { group: Boolean(card.querySelector('[role="radiogroup"]')), radios: radios.length, stop: stop?.dataset.testid ?? null }; })(document.querySelector('[data-testid="${card}"]'))`);
        if (!read.group || read.radios < 3) { failures.push(`${card} renders ${JSON.stringify(read)}`); continue; }
        const before = await s.text(`${card}-value`);
        if (read.stop) {
          await s.focus(read.stop);
          await key(s, 'ArrowDown');
          const after = await s.text(`${card}-value`);
          if (card !== 'card-read-only' && after === before) failures.push(`${card} checks nothing after ArrowDown`);
          if (card === 'card-read-only' && after !== before) failures.push(`${card} checks ${after} while read-only`);
        } else if (card !== 'card-disabled') failures.push(`${card} has no Tab stop`);
        await s.tap(`${card}-reset`);
        if ((await s.text(`${card}-value`)) !== before) failures.push(`${card} does not reset`);
      }
      s.equal(failures, [], 'cards that failed');
      s.equal(await s.pageErrors(), [], 'console errors and uncaught exceptions');
    },
  },
  {
    name: 'Segmented control focus, tab stop, checked item and reported values follow upstream\'s segmented control over every event sequence in the recorded corpus, apart from Shift with an arrow, which it prevents',
    async run(s) {
      await s.tap('page-segmented-corpus');
      await s.evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="segmented-corpus"]'), ${JSON.stringify(CORPUS.cases.map((row) => row.slice(0, 3).join(';')).join('\n'))})`);
      await s.evaluate(`addEventListener('keydown', (event) => { window.__prevented = event.defaultPrevented; })`);
      const read = (i) => s.evaluate(`(() => {
        const row = document.querySelector('[data-testid="corpus-${i}"]');
        const prefix = 'corpus-${i}-item-';
        const value = (el) => decodeURIComponent(el.dataset.testid.slice(prefix.length));
        const active = document.activeElement;
        return [
          document.querySelector('[data-testid="corpus-${i}-asks"]').textContent,
          document.querySelector('[data-testid="corpus-${i}-last"]').textContent,
          active && row.contains(active) && active.dataset.testid?.startsWith(prefix) ? value(active) : '',
          [...row.querySelectorAll('[role="radio"][tabindex="0"]')].map(value).join('+'),
          [...row.querySelectorAll('[role="radio"][aria-checked="true"]')].map(value).join('+'),
          window.__prevented ? '1' : '0',
        ];
      })()`);
      const mismatches = [];
      for (const [i, row] of CORPUS.cases.entries()) {
        const events = row[3].split(',');
        const expected = row[4].split(',');
        const sent = new Set();
        let asks = '0';
        const got = [];
        for (const event of events) {
          const [kind, name, mods = ''] = event.split('/');
          await s.evaluate('window.__prevented = false');
          if (kind === 'tab') await s.evaluate(`document.querySelector('[data-testid="corpus-${i}"] [role="radio"][tabindex="0"]')?.focus()`);
          else if (kind === 'leave') await s.focus('corpus-outside');
          else if (kind === 'p') {
            const id = `corpus-${i}-item-${encodeURIComponent(name)}`;
            await s.evaluate(`document.querySelector('[data-testid="${id}"]').scrollIntoView({ block: 'center' })`);
            await s.mouseClickOn(id);
          } else if (await s.evaluate(`Boolean(document.querySelector('[data-testid="corpus-${i}"]').contains(document.activeElement))`)) {
            const key = name === 'Space' ? ' ' : name;
            const chord = { S: 'Shift', A: 'Alt', C: 'Control', M: 'Meta' }[mods];
            await s.keyAtFocus(chord ? `${chord}+${key}` : key);
            if (mods === 'S' && name.startsWith('Arrow')) sent.add(got.length);
          }
          const [count, last, focused, stop, checkedNow, prevented] = await read(i);
          got.push([count !== asks ? last : '-', focused, stop, checkedNow, kind === 'k' ? prevented : '0'].join('/'));
          asks = count;
        }
        const wanted = expected.map((step, at) => (sent.has(at) ? step.replace(/\/0$/, '/1') : step));
        if (got.join(',') !== wanted.join(',')) mismatches.push(`${row.slice(0, 4).join(';')} gave ${got.join(',')}, expected ${wanted.join(',')}`);
      }
      s.equal(mismatches, [], `event sequences whose steps differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Segmented control page has no layout finding at the largest text size',
    async run(s) {
      await s.tap('page-segmented');
      s.equal(await s.largestText('the segmented control page'), [], 'largest text size findings on the segmented control page');
    },
  },
  {
    name: 'WebKit: segmented control checks Grid on a click and Calendar on ArrowRight past Board',
    engine: 'webkit',
    async run({ pageAt, click, key: press, focusedId, equal }) {
      const page = await pageAt('page-segmented');
      const state = (id) => page.locator(`[data-testid="${id}"]`).getAttribute('aria-checked');
      await click(page, ITEM.Grid);
      equal(await state(ITEM.Grid), 'true', 'Grid after a click');
      await page.locator(`[data-testid="${ITEM.Grid}"]`).focus();
      await press(page, 'ArrowRight');
      equal([await state(ITEM.Calendar), await focusedId(page)], ['true', ITEM.Calendar], 'Calendar and the focus after ArrowRight');
    },
  },
  {
    name: 'Segmented control ArrowRight onto an item whose value needs encoding focuses and checks it',
    async run(s) {
      await s.tap('page-segmented-encoded');
      await s.focus('layout-item-a');
      await key(s, 'ArrowRight');
      s.equal([await s.focusedId(), await s.text('encoded-value')], ['layout-item-grid%20%2F%20list', 'grid / list'], 'the focus and the value after ArrowRight');
    },
  },
  {
    name: 'Segmented control IDs the README lists resolve as element IDs',
    async run(s) {
      await s.tap('page-segmented');
      const ids = ['view', 'view-item-list', 'view-item-grid', 'view-item-board', 'view-item-calendar', 'view-indicator'];
      s.equal(await s.evaluate(`${JSON.stringify(ids)}.filter((id) => !document.getElementById(id))`), [], 'documented IDs with no element');
    },
  },
];
