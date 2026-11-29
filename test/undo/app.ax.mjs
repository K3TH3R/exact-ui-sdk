import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./undo-corpus.json', import.meta.url), 'utf8'));
const disabled = (evaluate, testId) => evaluate(`document.querySelector('[data-testid="${testId}"]').disabled`);

export default [
  {
    name: 'Undo stack joins typing within the delay into one step, and a pause starts another',
    async run({ tap, type, wait, value, text, evaluate, equal }) {
      await tap('page-undo');
      equal(await disabled(evaluate, 'notes-undo'), true, 'Undo before any edit');
      await type('notes', 'ab');
      await wait(300);
      await type('notes', 'abc');
      equal(await text('notes-steps'), '2', 'the steps after typing ab and c 300 ms apart, the start and one run of typing');
      await wait(900);
      await type('notes', 'abcd');
      equal(await text('notes-steps'), '3', 'the steps after a pause of 900 ms, past the delay');
      await tap('notes-undo');
      equal(await value('notes'), 'abc', 'the notes after one undo');
      await tap('notes-undo');
      equal(await value('notes'), '', 'the notes after a second undo');
      equal(await disabled(evaluate, 'notes-undo'), true, 'Undo at the first step');
      equal(await disabled(evaluate, 'notes-redo'), false, 'Redo after undoing');
    },
  },
  {
    name: 'Undo stack walks forward with redo, and a new edit after undoing drops what was undone',
    async run({ tap, type, wait, value, text, evaluate, equal }) {
      await tap('page-undo');
      await type('notes', 'one');
      await wait(900);
      await type('notes', 'one two');
      await tap('notes-undo');
      await tap('notes-redo');
      equal(await value('notes'), 'one two', 'the notes after undo and redo');
      equal(await disabled(evaluate, 'notes-redo'), true, 'Redo at the last step');
      await tap('notes-undo');
      await wait(900);
      await type('notes', 'one!');
      equal(await value('notes'), 'one!', 'the notes after an edit made once undone');
      equal(await disabled(evaluate, 'notes-redo'), true, 'Redo once a new edit replaced the undone step');
      equal(await text('notes-steps'), '3', 'the steps: the start, one and one!');
    },
  },
  {
    name: 'Undo stack ends a run of typing when focus leaves the field, so typing on starts a step of its own',
    async run({ tap, type, focus, blur, value, text, equal }) {
      await tap('page-undo');
      await type('notes', 'ab');
      await blur();
      await focus('notes');
      await type('notes', 'abc');
      equal(await text('notes-steps'), '3', 'the steps after typing on once focus came back within the delay');
      await tap('notes-undo');
      equal(await value('notes'), 'ab', 'the notes after one undo');
    },
  },
  {
    name: 'Undo stack undoes and redoes with Control+Z and Control+Shift+Z in the field, which keep the field\'s own undo out',
    async run({ tap, type, wait, key, value, equal }) {
      await tap('page-undo');
      await type('notes', 'one');
      await wait(900);
      await type('notes', 'one two');
      await key('notes', 'Control+z');
      equal(await value('notes'), 'one', 'the notes after Control+Z');
      await key('notes', 'Control+Shift+z');
      equal(await value('notes'), 'one two', 'the notes after Control+Shift+Z');
      await key('notes', 'Control+Shift+z');
      equal(await value('notes'), 'one two', 'the notes after Control+Shift+Z at the last step');
    },
  },
  {
    name: 'Undo stack rewrites every step through the caller\'s map without adding one, and starts over from a reset',
    async run({ tap, type, wait, value, text, evaluate, equal }) {
      await tap('page-undo');
      await type('notes', 'teh');
      await wait(900);
      await type('notes', 'teh cat');
      await tap('notes-fix');
      equal(await value('notes'), 'the cat', 'the notes after Fix');
      equal(await text('notes-steps'), '3', 'the steps after Fix');
      await tap('notes-undo');
      equal(await value('notes'), 'the', 'the notes after undoing past Fix');
      await tap('notes-clear');
      equal([await value('notes'), await text('notes-steps'), await disabled(evaluate, 'notes-undo'), await disabled(evaluate, 'notes-redo')], ['', '1', true, true], 'the notes, the steps, Undo and Redo after Clear');
    },
  },
  {
    name: 'Undo stack with a limit of two keeps the newest steps and drops the oldest',
    async run({ tap, text, evaluate, equal }) {
      await tap('page-undo-board');
      for (let n = 0; n < 5; n += 1) await tap('board-add');
      equal(await text('board-shown'), 'Cards: 5', 'the cards after five additions');
      await tap('board-undo');
      equal(await text('board-shown'), 'Cards: 4', 'the cards after one undo');
      await tap('board-undo');
      equal(await text('board-shown'), 'Cards: 3', 'the cards after two undos');
      equal(await disabled(evaluate, 'board-undo'), true, 'Undo once the two kept steps are undone');
      await tap('board-redo');
      await tap('board-redo');
      equal(await text('board-shown'), 'Cards: 5', 'the cards after two redos');
    },
  },
  {
    name: 'Undo stack keeps 100 steps and joins a group within 500 ms by default',
    async run({ tap, evaluate, text, equal }) {
      await tap('page-undo-board');
      equal(await text('board-defaults'), 'b a b', 'a recorded step, the step before one joined 499 ms later, and the step before one recorded 500 ms later');
      await evaluate(`(() => { const button = document.querySelector('[data-testid="board-edit"]'); for (let i = 0; i < 105; i += 1) button.click(); })()`);
      await evaluate(`new Promise((resolve) => requestAnimationFrame(() => resolve()))`);
      equal(await text('board-limit'), '100 105 5', 'the undo steps left, the state shown and the oldest state kept after 105 edits');
    },
  },
  {
    name: 'Undo stack records, seals, undoes, redoes, maps and resets as upstream\'s createUndoStack over every sequence in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-undo-corpus');
      const wrong = [];
      const CHUNK = 100;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="undo-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 2).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="undo-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row.slice(2).join('\u001f')) wrong.push(`${row[0]} ${row[1]}: ${got[i]}`); });
      }
      equal(wrong, [], `sequences that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Undo pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-undo');
      equal(await findings(), [], 'findings on the notes page');
      equal(await largestText('the undo notes page'), [], 'largest text size findings on the notes page');
    },
  },
  {
    name: 'WebKit: the undo stack walks back and forward through typing paused past its delay',
    engine: 'webkit',
    async run({ pageAt, click, advance, equal }) {
      const page = await pageAt('page-undo', { clock: 'playwright' });
      await page.locator('[data-testid="notes"]').fill('one');
      await advance(page, 900);
      await page.locator('[data-testid="notes"]').fill('one two');
      await click(page, 'notes-undo');
      equal(await page.locator('[data-testid="notes"]').inputValue(), 'one', 'the notes after undo');
      await click(page, 'notes-redo');
      equal(await page.locator('[data-testid="notes"]').inputValue(), 'one two', 'the notes after redo');
    },
  },
];
