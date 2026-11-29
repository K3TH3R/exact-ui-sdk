import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./roving-corpus.json', import.meta.url), 'utf8'));
const unsettled = (evaluate, testId, key) => evaluate(`document.querySelector('[data-testid=${JSON.stringify(testId)}]').dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true, cancelable: true }))`);
const stops = async (attribute, id, keys) => { const out = []; for (const key of keys) if ((await attribute(`${id}-${key}`, 'tabindex')) === '0') out.push(key); return out; };

export default [
  {
    name: 'Roving focus gives exactly one item the tab stop from the first render: the first enabled one, or the chosen one',
    async run({ tap, attribute, equal }) {
      await tap('page-roving');
      equal(await Promise.all(['a', 'b', 'c'].map((key) => attribute(`claim-${key}`, 'tabindex'))), ['-1', '0', '-1'], 'the tabindex of a disabled a, b and c');
      equal(await Promise.all(['a', 'b', 'c'].map((key) => attribute(`chosen-${key}`, 'tabindex'))), ['-1', '-1', '0'], 'the tabindex of a, b and the chosen c');
    },
  },
  {
    name: 'Roving focus puts the stop on the preferred item, and moves it with focus',
    async run({ tap, key, attribute, equal }) {
      await tap('page-roving');
      equal(await stops(attribute, 'preferred', ['a', 'b', 'c']), ['b'], 'the stop before focus enters');
      await tap('preferred-b');
      await key('preferred-b', 'ArrowDown');
      equal(await stops(attribute, 'preferred', ['a', 'b', 'c']), ['c'], 'the stop after ArrowDown');
    },
  },
  {
    name: 'Roving focus remember moves the stop to an item without moving focus, and the group keeps it there',
    async run({ tap, key, attribute, focusedId, equal }) {
      await tap('page-roving');
      await tap('preferred-a');
      await key('preferred-a', 'Control+u');
      equal(await focusedId(), 'preferred-a', 'focus after the shortcut');
      equal(await stops(attribute, 'preferred', ['a', 'b', 'c']), ['c'], 'the stop after the shortcut remembers c');
      await key('preferred-a', 'r');
      equal(await stops(attribute, 'preferred', ['a', 'b', 'c']), ['c'], 'the stop once another item renders again');
    },
  },
  {
    name: 'Roving focus that went to the page stays there when its item renders again',
    async run({ tap, key, blur, wait, evaluate, equal }) {
      await tap('page-roving');
      await tap('preferred-a');
      await key('preferred-a', 't');
      await blur();
      await wait(150);
      equal(await evaluate('document.activeElement === document.body'), true, 'whether the page holds focus once a renders again');
    },
  },
  {
    name: 'Roving focus page turn moves focus and the stop to the item it renders',
    async run({ tap, key, attribute, focusedId, equal }) {
      await tap('page-roving');
      await tap('pages-b');
      await key('pages-b', 'PageDown');
      equal([await focusedId(), await stops(attribute, 'pages', ['d', 'e'])], ['pages-d', ['d']], 'focus and the stop after PageDown');
    },
  },
  {
    name: 'Roving focus holds the stop on the item a move waits for, so no rendered item has it until the move lands or gives up',
    async run({ tap, evaluate, attribute, wait, equal }) {
      await tap('page-roving');
      await tap('waits-b');
      await unsettled(evaluate, 'waits-b', 'PageUp');
      equal(await stops(attribute, 'waits', ['a', 'b', 'c']), [], 'the rendered items holding the stop while the move to z waits');
      await wait(120);
      equal(await stops(attribute, 'waits', ['a', 'b', 'c']), ['b'], 'the stop once the move to z gives up');
    },
  },
  {
    name: 'Roving focus gives the stop back to the item focus left once the item a move waits for misses the next task, and keeps it there when that item renders later',
    async run({ tap, evaluate, attribute, wait, focusedId, equal }) {
      await tap('page-roving');
      await tap('waits-b');
      await unsettled(evaluate, 'waits-b', 'PageDown');
      equal(await stops(attribute, 'waits', ['a', 'b', 'c']), [], 'the rendered items holding the stop while the move to d waits');
      await wait(16);
      equal([await focusedId(), await stops(attribute, 'waits', ['a', 'b', 'c'])], ['waits-b', ['b']], 'focus and the stop once the move gives up');
      await wait(120);
      equal([await focusedId(), await stops(attribute, 'waits', ['a', 'b', 'c', 'd'])], ['waits-b', ['b']], 'focus and the stop after d renders 100 ms later');
    },
  },
  {
    name: 'Roving focus keeps focus and the stop on a row whose key changes while it has focus, when the caller moves the remembered key with it',
    async run({ tap, key, attribute, focusedId, text, evaluate, equal }) {
      await tap('page-roving');
      await tap('renamed-2');
      await evaluate('window.__renamed = document.getElementById("renamed-2"); true');
      await key('renamed-2', 'r');
      equal([await evaluate('window.__renamed === document.getElementById("renamed-2")'), await text('renamed-2'), await focusedId()], [true, 'BB', 'renamed-2'], 'the same row element, its new name and focus');
      equal([await attribute('renamed-1', 'tabindex'), await attribute('renamed-2', 'tabindex')], ['-1', '0'], 'the stop after the key changes');
      await key('renamed-2', 'ArrowUp');
      equal([await focusedId(), await attribute('renamed-1', 'tabindex')], ['renamed-1', '0'], 'focus and the stop after ArrowUp from the renamed row');
    },
  },
  {
    name: 'Roving focus tab stops and arrow moves follow upstream\'s createRovingFocus over every group and key in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-roving-corpus');
      await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="roving-corpus"]'), ${JSON.stringify(CORPUS.cases.map((row) => [row[0], row[1], row[3], row[4], row[5], row[6], row[7], row[8], row[9]].join('\u001f')).join('\u001c'))})`);
      const got = await evaluate(`[...document.querySelectorAll('[data-testid^="roving-corpus-"]')].map((el) => el.textContent)`);
      equal(got.length, CORPUS.cases.length, 'the number of answers');
      equal(CORPUS.cases.filter((row, i) => got[i] !== `${row[2]}|${row[10]}`).map((row, i) => `${row.join(' / ')}`), [], `groups whose stop or move differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Roving page exposes each group as a listbox of options with no findings',
    async run({ tap, findings, ax, equal }) {
      await tap('page-roving');
      equal([(await ax('claim'))?.role, (await ax('claim'))?.name, (await ax('claim-b'))?.role, (await ax('claim-b'))?.name], ['listbox', 'Claim', 'option', 'B'], 'the first group and its option');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Roving page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-roving');
      equal(await largestText('the roving page'), [], 'largest text size findings on the roving page');
    },
  },
  {
    name: 'WebKit: roving focus moves with the arrows, waits for an item that renders by the next task and focuses it',
    engine: 'webkit',
    async run({ pageAt, click, key, focusedId, advance, equal }) {
      const page = await pageAt('page-roving', { clock: 'playwright' });
      await click(page, 'preferred-b');
      await key(page, 'ArrowDown');
      equal(await focusedId(page), 'preferred-c', 'focus after ArrowDown');
      await click(page, 'waits-b');
      await key(page, 'l');
      await advance(page, 16);
      equal(await focusedId(page), 'waits-d', 'focus once the waited item renders');
    },
  },
];
