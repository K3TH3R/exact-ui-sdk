import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./typeahead-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 40;
const chunks = (rows) => Array.from({ length: Math.ceil(rows.length / CHUNK) }, (_, i) => rows.slice(i * CHUNK, i * CHUNK + CHUNK));
const feed = (t, id, rows) => t.evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="${id}"]'), ${JSON.stringify(rows.map((row) => row.join('\u001f')).join('\u001c'))})`);
const answers = (t, prefix) => t.evaluate(`[...document.querySelectorAll('[data-testid^="${prefix}-"]')].map((el) => el.textContent)`);
const steps = (keys) => keys.split(',').map((step) => { const at = step.lastIndexOf('@'); return [decodeURIComponent(step.slice(0, at)), step.slice(at + 1)].join('\u001d'); }).join('\u001e');
const compare = async (t, id, prefix, rows, input, expected, what) => {
  const wrong = [];
  for (const chunk of chunks(rows)) {
    await feed(t, id, chunk.map(input));
    const got = await answers(t, prefix);
    t.equal(got.length, chunk.length, `the number of answers for the ${what} from ${JSON.stringify(chunk[0])}`);
    chunk.forEach((row, i) => { if (got[i] !== expected(row)) wrong.push(`${JSON.stringify(row)} gave ${JSON.stringify(got[i])}, expected ${JSON.stringify(expected(row))}`); });
  }
  t.equal(wrong, [], `${what} that differ from upstream's, of ${rows.length}`);
};

const press = async ({ carrierCall, wait }, ch) => {
  const code = ch.toUpperCase().charCodeAt(0);
  await carrierCall('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, code: `Key${ch.toUpperCase()}`, text: ch, unmodifiedText: ch, windowsVirtualKeyCode: code });
  await carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: ch, code: `Key${ch.toUpperCase()}`, windowsVirtualKeyCode: code });
  await wait(50);
};
const scale = (page, prefix, size) => async (t) => {
  const focused = () => t.evaluate('document.activeElement?.id ?? null');
  await t.tap(page);
  t.equal(await t.evaluate(`document.querySelectorAll('[id^="${prefix}-"]').length`), size, 'the options rendered');
  await t.evaluate(`document.getElementById('${prefix}-0').focus()`);
  await press(t, 'z');
  const last = await focused();
  await t.wait(600);
  await press(t, 'i');
  const first = await focused();
  await press(t, 'i');
  t.equal([last, first, await focused()], [`${prefix}-${size - 1}`, `${prefix}-0`, `${prefix}-1`], 'focus after Z, after I once the search cleared and after I again');
};

export default [
  {
    name: 'Typeahead helpers answer upstream\'s examples: case, other scripts, repeated letters, the start after the current item, a longer prefix, no highlight, a third press and Space',
    async run({ tap, text, equal }) {
      await tap('page-typeahead');
      equal((await text('typeahead-examples')).split(' | '), ['Éditer', 'ÉDITER', 'Журнал', 'Lock', 'llama', 'Delete', 'Share', 'Loop'], 'the label each typed sequence lands on');
      equal(await text('typeahead-start'), '0 0 -1', 'b and then a with nothing highlighted, and Space before any search');
    },
  },
  {
    name: 'Typeahead labelOf collapses spaces and falls back to the aria-label, and isTypeaheadKey takes one character without Control',
    async run({ tap, text, equal }) {
      await tap('page-typeahead');
      equal((await text('typeahead-labels')).split(' | '), ['Copy', 'Delete', 'New York', '', 'true', 'false', 'false'], 'labelOf of padded text, an empty text, a text across lines and nothing, then isTypeaheadKey of a, Control+a and Enter');
    },
  },
  {
    name: 'Typeahead matches, current items and active searches follow upstream\'s createTypeahead over every key sequence in the recorded corpus',
    async run(t) {
      await t.tap('page-typeahead-corpus');
      await compare(t, 'typeahead-corpus', 'typeahead-corpus', CORPUS.cases, (row) => [row[0], row[1], row[2], row[3], steps(row[4])], (row) => row[5], 'key sequences');
    },
  },
  {
    name: 'Typeahead isTypeaheadKey and labelOf answer as upstream\'s over every key and label in the recorded corpus',
    async run(t) {
      await t.tap('page-typeahead-corpus');
      await compare(t, 'typeahead-keys', 'typeahead-keys', CORPUS.keys, (row) => [decodeURIComponent(row[0]), row[1], row[2], row[3]], (row) => row[4], 'keys');
      await compare(t, 'typeahead-label-corpus', 'typeahead-labels', CORPUS.labels, (row) => [decodeURIComponent(row[0]).replaceAll('\r', '\u001b'), decodeURIComponent(row[1])], (row) => decodeURIComponent(row[2]), 'labels');
    },
  },
  {
    name: 'Typeahead page exposes each list as a listbox of named options with one tab stop, and has no findings',
    async run({ tap, elements, attribute, findings, equal }) {
      await tap('page-typeahead');
      const lists = (await elements()).filter((element) => ['listbox', 'option'].includes(element.role)).map((element) => `${element.role} ${element.name}`);
      equal(lists, ['listbox Fruit', 'option Apple', 'option Pear', 'option Plum', 'listbox Commands', 'option Copy', 'option Cut', 'option Delete', 'listbox City', 'option New Delhi', 'option New York', 'option Newark'], 'the lists and their options');
      equal(await Promise.all(['fruits-apple', 'fruits-pear', 'fruits-plum'].map((id) => attribute(id, 'tabindex'))), ['0', '-1', '-1'], 'the fruit options\' tabindex');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Typeahead page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-typeahead');
      equal(await largestText('the typeahead page'), [], 'largest text size findings on the typeahead page');
    },
  },
  {
    name: 'WebKit: typeahead steps through matches with a repeated letter and starts over after the timeout',
    engine: 'webkit',
    async run({ pageAt, click, key, focusedId, equal, advance }) {
      const page = await pageAt('page-typeahead', { clock: 'playwright' });
      await click(page, 'fruits-apple');
      await key(page, 'p');
      equal(await focusedId(page), 'fruits-pear', 'focus after P');
      await key(page, 'p');
      equal(await focusedId(page), 'fruits-plum', 'focus after P again');
      await advance(page, 600);
      await key(page, 'a');
      equal(await focusedId(page), 'fruits-apple', 'focus after A once the search cleared');
    },
  },
  {
    name: 'Typeahead in the README\'s example, labels worked out in the key\'s action, over 12,000 items whose labels hold runs of whitespace, follows Z, I and I again pressed as real keys, within Exact\'s evaluation budget',
    run: scale('page-typeahead-inline', 'fruit', 12000),
  },
  {
    name: 'Typeahead with labels worked out once around the items, over 16,000 items whose labels hold runs of whitespace, follows Z, I and I again pressed as real keys, within Exact\'s evaluation budget',
    run: scale('page-typeahead-scale', 'scale', 16000),
  },
];
