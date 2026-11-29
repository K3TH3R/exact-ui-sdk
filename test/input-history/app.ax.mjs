import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./input-history-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 40;

export default [
  {
    name: 'Input history puts the caret at the end of the value it brings back',
    async run({ tap, type, key, range, equal }) {
      await tap('page-input-history');
      await type('command', 'x');
      await key('command', 'ArrowUp');
      equal((await range('command')).slice(0, 2), [8, 8], 'the caret after ArrowUp brings back git push');
      await tap('composer');
      await key('composer', 'ArrowUp');
      equal((await range('composer')).slice(0, 2), [3, 3], 'the caret after ArrowUp brings back two in the textarea');
    },
  },
  {
    name: 'Input history in a textarea reaches the messages from a long line only on its first visual row going up',
    async run({ tap, type, key, select, text, equal }) {
      await tap('page-input-history');
      await type('composer', 'a line long enough to wrap onto a second row of the field');
      await select('composer', 50, 50);
      await key('composer', 'ArrowUp');
      equal(await text('composer-report'), '', 'the report after ArrowUp on the wrapped line\'s last row');
      await select('composer', 2, 2);
      await key('composer', 'ArrowUp');
      equal(await text('composer-report'), 'history-key two', 'the report after ArrowUp on its first row');
    },
  },
  {
    name: 'Input history helpers tell a textarea\'s edges and the field types that recall, as upstream\'s keydown does',
    async run({ tap, text, equal }) {
      await tap('page-input-history');
      equal((await text('history-edges')).split(' '), ['false', 'false', 'true', 'false', 'false', 'true', 'false'], 'up from the second line, down from the first, up from the first, with a selection, from a wrapped row, and whether search and number fields recall');
    },
  },
  {
    name: 'Input history recalls, edits kept, refused writes, entries made again by key and resets follow upstream\'s createInputHistory over every sequence in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-input-history-corpus');
      const wrong = [];
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="input-history-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 3).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="input-history-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${JSON.stringify(chunk[0].slice(0, 3))}`);
        chunk.forEach((row, i) => { if (got[i] !== row[3]) wrong.push(`${row.slice(0, 3).join(' / ')} gave ${got[i]}, expected ${row[3]}`); });
      }
      equal(wrong, [], `sequences that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Input history edge helpers answer as upstream\'s keydown decides whether an arrow leaves an input or a textarea, over every field in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-input-history-edges');
      const rows = CORPUS.edges.cases;
      await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="input-history-edges"]'), ${JSON.stringify(rows.map((row) => row.slice(0, 7).join('\u001f')).join('\u001c'))})`);
      const got = await evaluate(`[...document.querySelectorAll('[data-testid^="input-history-edges-"]')].map((el) => el.textContent)`);
      equal(got.length, rows.length, 'the number of answers');
      equal(rows.filter((row, i) => got[i] !== row[7]).map((row) => JSON.stringify(row)), [], `fields whose answer differs from upstream's, of ${rows.length}`);
    },
  },
  {
    name: 'isComposing recipe: Enter while an input method composes, and Safari\'s Enter with key code 229 after it, do not send',
    async run({ tap, focus, compose, insertText, carrierCall, text, value, equal }) {
      await tap('page-input-history');
      await focus('composer');
      await compose('にほん');
      await carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      equal(await text('history-messages'), 'one / two', 'the messages after Enter during the composition');
      await insertText('日本');
      await carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229 });
      await carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229 });
      equal([await text('history-messages'), await value('composer')], ['one / two', '日本'], 'the messages and the text after an Enter with key code 229');
      await carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      equal(await text('history-messages'), 'one / two / 日本', 'the messages after an Enter once the input method committed');
    },
  },
  {
    name: 'isComposing recipe: a search as someone types skips the steps of a composition and the commit Exact marks as composing, and searches at the next edit',
    async run({ tap, focus, compose, insertText, keyAtFocus, text, equal }) {
      await tap('page-input-history');
      await focus('search');
      await compose('に');
      await compose('にほ');
      await compose('にほん');
      equal(await text('search-searches'), '', 'the searches during the composition');
      await insertText('日本');
      equal(await text('search-searches'), '', 'the searches once the input method commits, which Exact hands an input action as composing');
      await keyAtFocus('!');
      equal(await text('search-searches'), '日本!', 'the searches after the next key');
      await tap('search-wait');
      await focus('search');
      await compose('に');
      equal(await text('search-searches'), '日本! / 日本!に', 'the searches during a composition with the waiting turned off');
    },
  },
  {
    name: 'Input history page names its fields and switches, and has no findings',
    async run({ tap, findings, ax, equal }) {
      await tap('page-input-history');
      equal([(await ax('composer'))?.name, (await ax('command'))?.name, (await ax('search'))?.name], ['Message', 'Command', 'Search'], 'the fields\' names');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Input history page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-input-history');
      equal(await largestText('the input history page'), [], 'largest text size findings on the input history page');
    },
  },
  {
    name: 'WebKit: input history brings back the newest command with ArrowUp and the draft with ArrowDown',
    engine: 'webkit',
    async run({ pageAt, click, key, equal }) {
      const page = await pageAt('page-input-history');
      await click(page, 'command');
      await key(page, 'd');
      await key(page, 'ArrowUp');
      equal(await page.locator('[data-testid="command"]').inputValue(), 'git push', 'the field after ArrowUp');
      await key(page, 'ArrowDown');
      equal(await page.locator('[data-testid="command"]').inputValue(), 'd', 'the field after ArrowDown');
    },
  },
];
