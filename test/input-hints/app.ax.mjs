import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./input-hints-corpus.json', import.meta.url), 'utf8'));
const NAMES = ['inputmode', 'enterkeyhint', 'autocomplete', 'autocapitalize', 'autocorrect', 'spellcheck'];
const written = (evaluate, testId) => evaluate(`(() => { const el = document.querySelector('[data-testid="${testId}"]'); return ${JSON.stringify(NAMES)}.map((name) => el.getAttribute(name)); })()`);

export default [
  {
    name: 'Input hints give an email field the email keys, its autofill, no capitals, corrections or spelling marks, and the Return key it is given',
    async run({ tap, evaluate, text, equal }) {
      await tap('page-input-hints');
      equal(await written(evaluate, 'hint-email'), ['email', 'next', 'email', 'none', 'off', 'false'], 'the email field\'s inputmode, enterkeyhint, autocomplete, autocapitalize, autocorrect and spellcheck');
      equal(await text('hint-enter'), 'next|', 'the Return key given to an email field, and an email field\'s own, which it has none of');
    },
  },
  {
    name: 'Input hints give a code field a number pad and the code from a message, a search field a search Return key and a message field send with corrections on',
    async run({ tap, evaluate, equal }) {
      await tap('page-input-hints');
      equal((await written(evaluate, 'hint-one-time-code')).slice(0, 3), ['numeric', null, 'one-time-code'], 'the code field\'s inputmode, enterkeyhint and autocomplete');
      equal((await written(evaluate, 'hint-search'))[1], 'search', 'the search field\'s enterkeyhint');
      equal(await written(evaluate, 'hint-message'), [null, 'send', 'off', 'sentences', 'on', 'true'], 'the message field\'s hints');
      equal(await written(evaluate, 'hint-postal-code'), [null, 'done', 'postal-code', 'characters', 'off', 'false'], 'the postal code field\'s hints');
    },
  },
  {
    name: 'Input hints of every kind with every Return key answer as upstream\'s inputHints over the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-input-hints-corpus');
      await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="input-hints-corpus"]'), ${JSON.stringify(CORPUS.cases.map((row) => row.slice(0, 2).join('\u001f')).join('\u001c'))})`);
      const got = await evaluate(`[...document.querySelectorAll('[data-testid^="input-hints-corpus-"]')].map((el) => el.textContent)`);
      equal(got.length, CORPUS.cases.length, 'the number of answers');
      equal(CORPUS.cases.filter((row, i) => got[i] !== row.slice(2).join('\u001f')).map((row) => row.slice(0, 2).join(' ')), [], `kinds and Return keys whose hints differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Input hints page names every field and has no findings',
    async run({ tap, elements, findings, equal }) {
      await tap('page-input-hints');
      equal((await elements()).filter((element) => element.role === 'textbox' || element.role === 'searchbox').map((element) => element.name), ['Email', 'Code', 'Search', 'Name', 'Postal code', 'Phone', 'Message'], 'the fields\' names');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Input hints page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-input-hints');
      equal(await largestText('the input hints page'), [], 'largest text size findings on the input hints page');
    },
  },
];
