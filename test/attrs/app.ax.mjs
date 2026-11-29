import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./attrs-corpus.json', import.meta.url), 'utf8'));
const WORDS = ['data-open', 'data-closed', 'data-checked', 'data-unchecked', 'data-indeterminate'];
const flags = (evaluate, testId) => evaluate(`((el) => el ? ${JSON.stringify(WORDS)}.filter((name) => el.hasAttribute(name)).map((name) => name + '=' + el.getAttribute(name)).join(' ') : null)(document.querySelector('[data-testid="${testId}"]'))`);
const watch = (evaluate) => evaluate(`(() => { window.__changed = new Set(); window.__watch?.disconnect(); window.__watch = new MutationObserver((records) => { for (const record of records) { const el = record.target.nodeType === 1 ? record.target : record.target.parentElement; window.__changed.add(el.closest('[data-testid]')?.dataset.testid ?? '?'); } }); window.__watch.observe(document.querySelector('[data-testid="page-root"]'), { attributes: true, childList: true, characterData: true, subtree: true }); })()`);
const changed = (evaluate) => evaluate(`[...window.__changed].sort()`);

export default [
  {
    name: 'Attribute helpers openAttrs mark an open part data-open and a closed one data-closed, never both, as upstream\'s do',
    async run({ tap, evaluate, equal }) {
      await tap('page-attrs');
      equal(await flags(evaluate, 'order-trigger'), CORPUS.states.open.find(([open]) => open === '0')[1], 'the closed trigger');
      await tap('order-trigger');
      equal(await flags(evaluate, 'order-trigger'), CORPUS.states.open.find(([open]) => open === '1')[1], 'the open trigger');
      equal(await flags(evaluate, 'order-panel'), 'data-open=', 'the open panel');
      await tap('order-trigger');
      equal(await flags(evaluate, 'order-trigger'), 'data-closed=', 'the trigger closed again');
    },
  },
  {
    name: 'Attribute helpers checkedAttrs mark a part data-unchecked, data-checked or data-indeterminate, one at a time, as upstream\'s do',
    async run({ tap, evaluate, equal }) {
      await tap('page-attrs');
      const want = Object.fromEntries(CORPUS.states.checked);
      equal(await flags(evaluate, 'terms'), want.false, 'unchecked');
      await tap('terms');
      equal(await flags(evaluate, 'terms'), want.true, 'checked');
      const state = () => evaluate(`((el) => [el.getAttribute('aria-checked'), el.getAttribute('aria-describedby') || '', (document.getElementById(el.getAttribute('aria-describedby') || '-')?.textContent ?? '')])(document.querySelector('[data-testid="terms"]'))`);
      equal(await state(), ['true', '', ''], 'the checked checkbox\'s aria-checked and description');
      await tap('terms');
      equal(await flags(evaluate, 'terms'), want.indeterminate, 'partly checked');
      equal(await state(), ['false', 'terms-mixed', 'Partly checked'], 'the partly checked checkbox\'s aria-checked and the description that says it is partly checked');
      await tap('terms');
      equal(await flags(evaluate, 'terms'), want.false, 'unchecked again');
      equal(await state(), ['false', '', ''], 'the unchecked checkbox\'s aria-checked and description');
    },
  },
  {
    name: 'Component recipe: a disclosure\'s trigger names its panel by the ID both make from its id, and the panel is in the page only while it is open',
    async run({ tap, evaluate, attribute, text, equal }) {
      await tap('page-attrs');
      equal(await evaluate(`Boolean(document.getElementById('order-panel'))`), false, 'the panel while closed');
      equal(await attribute('order-trigger', 'aria-expanded'), 'false', 'the closed trigger\'s aria-expanded');
      await tap('order-trigger');
      equal(await text('attrs-last'), 'open true', 'what the caller heard');
      equal([await attribute('order-trigger', 'aria-expanded'), await attribute('order-trigger', 'aria-controls'), await attribute('order-panel', 'id'), await attribute('order-panel', 'aria-labelledby')], ['true', 'order-panel', 'order-panel', 'order-trigger'], 'the trigger\'s aria-expanded and aria-controls, and the panel\'s id and aria-labelledby');
      await tap('order-outside');
      equal(await evaluate(`Boolean(document.getElementById('order-panel'))`), false, 'the panel once the caller closed it from outside');
    },
  },
  {
    name: 'Component recipe: a copy button reads Copied after a press, goes back a second after the last press, and goes back at once for a new text',
    async run({ tap, wait, text, attribute, equal }) {
      await tap('page-attrs-copy');
      await tap('copy-button');
      equal([await text('copy-button'), await attribute('copy-button', 'data-copied'), await text('copy-count')], ['Copied', '', '1'], 'the button, its data-copied and the copies its caller heard after a press');
      await wait(900);
      equal(await text('copy-button'), 'Copied', 'the button 900 ms later');
      await wait(200);
      equal([await text('copy-button'), await attribute('copy-button', 'data-copied')], ['Copy', null], 'the button a second later');
      await tap('copy-button');
      await wait(800);
      await tap('copy-button');
      await wait(300);
      equal([await text('copy-button'), await text('copy-count')], ['Copied', '3'], 'the button 300 ms after a second press 800 ms after the first, and the copies its caller heard');
      await wait(800);
      equal(await text('copy-button'), 'Copy', 'the button a second after that second press');
      await tap('copy-button');
      await tap('copy-retext');
      equal(await text('copy-button'), 'Copy', 'the button once its text changed');
    },
  },
  {
    name: 'Component recipe: a search field clears on Escape, and leaves Escape alone while it is empty',
    async run({ tap, type, key, evaluate, value, text, equal }) {
      await tap('page-attrs-search');
      await type('search-input', 'tea');
      await evaluate(`window.__escapes = []; document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.__escapes.push(e.defaultPrevented); })`);
      await key('search-input', 'Escape');
      equal([await value('search-input'), await text('search-query')], ['', 'Query: '], 'the field and the query after Escape');
      await key('search-input', 'Escape');
      equal(await evaluate(`window.__escapes`), [true, false], 'whether each Escape was prevented, with text and empty');
    },
  },
  {
    name: 'Live state recipe: the seat under the pointer is marked data-hovered, and a move from one seat to the next changes only those two seats and the label',
    async run({ tap, hover, evaluate, attribute, text, equal }) {
      await tap('page-attrs-seats');
      await hover('seat-A%201');
      equal([await attribute('seat-A%201', 'data-hovered'), await text('seat-hovered')], ['', 'Seat A 1'], 'the hovered seat and the label');
      await watch(evaluate);
      await hover('seat-A%202');
      equal(await changed(evaluate), ['seat-A%201', 'seat-A%202', 'seat-hovered'], 'what the move from A 1 to A 2 changed');
      equal([await attribute('seat-A%201', 'data-hovered'), await attribute('seat-A%202', 'data-hovered')], [null, ''], 'data-hovered on A 1 and A 2');
    },
  },
  {
    name: 'Live state recipe: choosing a seat changes only the seat chosen, the one chosen before and the status',
    async run({ tap, evaluate, attribute, equal }) {
      await tap('page-attrs-seats');
      await tap('seat-B%201');
      await watch(evaluate);
      await evaluate(`document.querySelector('[data-testid="seat-B%203"]').click()`);
      await evaluate(`new Promise((resolve) => requestAnimationFrame(() => resolve()))`);
      equal((await changed(evaluate)).filter((id) => id !== 'seat-hovered'), ['seat-B%201', 'seat-B%203', 'seat-chosen'], 'what choosing B 3 after B 1 changed');
      equal([await attribute('seat-B%201', 'aria-pressed'), await attribute('seat-B%203', 'aria-pressed')], ['false', 'true'], 'aria-pressed on B 1 and B 3');
    },
  },
  {
    name: 'Direct attributes recipe: typing in the filter hides the items that don\'t match, keeping each item\'s element',
    async run({ tap, type, evaluate, equal }) {
      await tap('page-attrs-filter');
      await evaluate(`document.querySelectorAll('[data-testid^="fruit-"]').forEach((el) => { el.__kept = true; })`);
      await type('filter-input', 'ap');
      const shown = () => evaluate(`[...document.querySelectorAll('[data-testid^="fruit-"]')].filter((el) => getComputedStyle(el).display !== 'none').map((el) => el.textContent)`);
      equal(await shown(), ['Apple', 'Apricot', 'Grape'], 'the fruits shown for ap');
      equal(await evaluate(`[...document.querySelectorAll('[data-testid^="fruit-"]')].map((el) => Boolean(el.__kept))`), [true, true, true, true, true, true], 'whether each fruit kept its element');
      await type('filter-input', '');
      equal((await shown()).length, 6, 'the fruits shown once the filter is empty');
    },
  },
  {
    name: 'Direct attributes recipe: a list its caller starts filtered hides the items that don\'t match from its first frame, and shows them once the filter is cleared',
    async run({ tap, type, evaluate, equal }) {
      await tap('page-attrs-filter-an');
      const shown = () => evaluate(`[...document.querySelectorAll('[data-testid^="fruit-"]')].filter((el) => getComputedStyle(el).display !== 'none').map((el) => el.textContent)`);
      equal(await shown(), ['Banana'], 'the fruits shown for an at first');
      await type('filter-input', '');
      equal(await shown(), ['Apple', 'Apricot', 'Banana', 'Blueberry', 'Cherry', 'Grape'], 'the fruits shown once the filter is cleared');
    },
  },
  {
    name: 'Elements recipe: Next empty field focuses the first empty field in page order, and follows the fields once they move',
    async run({ tap, type, focusedId, equal }) {
      await tap('page-attrs-fields');
      await tap('fields-next');
      equal(await focusedId(), 'field-last%20name', 'the field focused');
      await tap('fields-reverse');
      await tap('fields-next');
      equal(await focusedId(), 'field-email', 'the field focused once the fields are reversed');
      await type('field-email', 'ada@example.com');
      await type('field-last%20name', 'Lovelace');
      await tap('fields-next');
      equal(await focusedId(), 'fields-done', 'the button focused once no field is empty');
    },
  },
  {
    name: 'CSS recipe: an indicator\'s width follows a custom property, and a declaration bound to none is left out of its style',
    async run({ tap, evaluate, attribute, equal }) {
      await tap('page-attrs-volume');
      const width = () => evaluate(`document.querySelector('[data-testid="volume-indicator"]').getBoundingClientRect().width`);
      const zoom = () => evaluate(`document.querySelector('[data-testid="volume-indicator"]').style.getPropertyValue('--zoom')`);
      equal([await width(), await zoom()], [80, ''], 'the width at 40% of 200 px, and --zoom while it is none');
      await tap('volume-louder');
      await tap('volume-zoom');
      equal([await width(), await zoom()], [100, '1.5'], 'the width at 50%, and --zoom once set');
      equal((await attribute('volume-indicator', 'style')).includes('--volume: 50%'), true, 'the custom property in the style attribute');
    },
  },
  {
    name: 'ID parts: values with spaces and percent signs make IDs without spaces that their references reach, and two values never share one',
    async run({ tap, evaluate, equal }) {
      await tap('page-attrs-ids');
      const ids = await evaluate(`[...document.querySelectorAll('[data-testid^="ids-trigger-"]')].map((el) => [el.id, Boolean(document.getElementById(el.getAttribute('aria-controls'))), document.getElementById(el.getAttribute('aria-controls'))?.getAttribute('aria-labelledby') === el.id])`);
      equal(ids, [['ids-trigger-two%20words', true, true], ['ids-trigger-100%25', true, true], ['ids-trigger-plain', true, true], ['ids-trigger-grid%20/%20list', true, true], ['ids-trigger-two%2520words', true, true]], 'each trigger\'s id, whether its aria-controls reaches an element, and whether that element names it back');
    },
  },
  {
    name: 'ID parts: idPart answers as upstream\'s over every value in the recorded corpus, every character it encodes included, and no two values share a part',
    async run({ tap, evaluate, equal }) {
      await tap('page-attrs-corpus');
      await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="attrs-corpus"]'), ${JSON.stringify(CORPUS.cases.map(([value]) => value.replaceAll('\r', '')).join('\u001c'))})`);
      const got = await evaluate(`[...document.querySelectorAll('[data-testid^="attrs-corpus-"]')].map((el) => el.textContent)`);
      equal(got.length, CORPUS.cases.length, 'the number of answers');
      equal(CORPUS.cases.filter(([, part], i) => got[i] !== part).map(([value]) => JSON.stringify(value)), [], `values whose part differs from upstream's, of ${CORPUS.cases.length}`);
      equal(new Set(got).size, CORPUS.cases.length, 'distinct parts for the corpus\'s distinct values');
    },
  },
  {
    name: 'Attribute helper pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      for (const page of ['page-attrs', 'page-attrs-seats', 'page-attrs-fields', 'page-attrs-ids']) {
        await tap(page);
        equal(await findings(), [], `findings on ${page}`);
        equal(await largestText(page), [], `largest text size findings on ${page}`);
        await tap('page-back');
      }
    },
  },
  {
    name: 'WebKit: openAttrs and checkedAttrs mark a disclosure and a checkbox one way at a time',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      const page = await pageAt('page-attrs');
      const marks = (testId) => page.locator(`[data-testid="${testId}"]`).evaluate((el) => ['data-open', 'data-closed', 'data-checked', 'data-unchecked', 'data-indeterminate'].filter((name) => el.hasAttribute(name)).join(' '));
      equal(await marks('order-trigger'), 'data-closed', 'the closed trigger');
      await click(page, 'order-trigger');
      equal([await marks('order-trigger'), await marks('order-panel')], ['data-open', 'data-open'], 'the open trigger and panel');
      await click(page, 'terms');
      await click(page, 'terms');
      equal(await marks('terms'), 'data-indeterminate', 'the checkbox pressed twice');
    },
  },
];
