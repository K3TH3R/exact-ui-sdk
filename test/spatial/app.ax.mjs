import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./spatial-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 100;
const compare = async ({ evaluate, equal }, id, rows, inputs, what) => {
  const wrong = [];
  for (let at = 0; at < rows.length; at += CHUNK) {
    const chunk = rows.slice(at, at + CHUNK);
    await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="${id}"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, inputs).join('\u001f')).join('\u001c'))})`);
    const got = await evaluate(`[...document.querySelectorAll('[data-testid^="${id}-"]')].map((el) => el.textContent)`);
    equal(got.length, chunk.length, `the number of answers for the ${what} from ${JSON.stringify(chunk[0][0])}`);
    chunk.forEach((row, i) => { if (got[i] !== row[inputs]) wrong.push(`${row.slice(0, inputs).join(' / ')} gave ${got[i]}, expected ${row[inputs]}`); });
  }
  equal(wrong, [], `${what} that differ from upstream's, of ${rows.length}`);
};

export default [
  {
    name: 'Spatial nearestInDirection answers upstream\'s examples: the nearest box straight ahead, the cone ahead over a closer box aside, and none when nothing lies that way',
    async run({ tap, text, equal }) {
      await tap('page-spatial');
      equal((await text('spatial-examples')).split(' '), ['right', 'left', 'down-right', 'b', 'none'], 'right, left, down, down past a closer box aside, and up');
    },
  },
  {
    name: 'Spatial nearestInDirection and spatialMove answer as upstream\'s over every search and key press in the recorded corpus',
    async run(t) {
      await t.tap('page-spatial-corpus');
      await compare(t, 'nearest-corpus', CORPUS.nearest, 4, 'searches');
      await compare(t, 'move-corpus', CORPUS.moves, 4, 'key presses');
    },
  },
  {
    name: 'Spatial page exposes the board\'s cards as buttons with one tab stop, and the map with the city it chose, with no findings',
    async run({ tap, elements, attribute, findings, equal }) {
      await tap('page-spatial');
      equal((await elements()).filter((element) => ['button', 'group', 'application'].includes(element.role)).map((element) => `${element.role} ${element.name}`), ['button Before', 'group Board', 'button A', 'button B', 'button C', 'application Map'], 'the board, its cards and the map');
      equal(await Promise.all(['card-a', 'card-b', 'card-c'].map((id) => attribute(id, 'tabindex'))), ['0', '-1', '-1'], 'the cards\' tabindex');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Spatial page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-spatial');
      equal(await largestText('the spatial page'), [], 'largest text size findings on the spatial page');
    },
  },
  {
    name: 'WebKit: spatial focus moves Down from A to C and Right from C to B by where the cards are drawn',
    engine: 'webkit',
    async run({ pageAt, click, key, focusedId, equal }) {
      const page = await pageAt('page-spatial');
      await click(page, 'card-a');
      await key(page, 'ArrowDown');
      equal(await focusedId(page), 'card-c', 'focus after ArrowDown');
      await key(page, 'ArrowRight');
      equal(await focusedId(page), 'card-b', 'focus after ArrowRight');
    },
  },
];
