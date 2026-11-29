import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./locale-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 100;

export default [
  {
    name: 'Locale toLocale answers upstream\'s examples: a tag Intl accepts canonicalized, POSIX tags without their encoding and modifier, and none for a tag Intl rejects',
    async run({ tap, text, equal }) {
      await tap('page-locale');
      equal((await text('locale-examples')).split(' '), ['en-US', 'de', 'en-US', 'en-US', 'en-US', 'de-DE', '[]', '[]', '[]'], 'toLocale of en-US, de, EN-us, en_US, en-US@posix, de_DE.UTF-8@euro, a sentence, nothing and ??');
    },
  },
  {
    name: 'Locale toLocale answers as upstream\'s over every language tag in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-locale-corpus');
      const wrong = [];
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="locale-corpus"]'), ${JSON.stringify(chunk.map(([tag]) => tag).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="locale-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${JSON.stringify(chunk[0][0])}`);
        chunk.forEach(([tag, locale], i) => { if (got[i] !== `[${locale}]`) wrong.push(`${JSON.stringify(tag)} gave ${got[i]}, expected [${locale}]`); });
      }
      equal(wrong, [], `tags whose locale differs from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Locale page writes the language the app shows on the document, and has no findings',
    async run({ tap, evaluate, findings, equal }) {
      await tap('page-locale');
      equal(await evaluate('document.documentElement.lang'), 'en', 'the document\'s lang with the base table');
      await tap('locale-de');
      equal(await evaluate('document.documentElement.lang'), 'de', 'the document\'s lang after choosing German');
      await tap('locale-system');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Direction recipe passes the page\'s direction down from the strings table Exact shows, right to left for Arabic',
    async run({ tap, text, evaluate, equal }) {
      await tap('page-locale');
      const seen = async () => [await evaluate('document.documentElement.dir'), await text('page-direction')];
      equal(await seen(), ['ltr', 'ArrowRight goes on'], 'the document\'s dir and the direction a component was given, with the base table');
      await tap('locale-ar');
      equal(await seen(), ['rtl', 'ArrowLeft goes on'], 'the same after choosing Arabic');
      await tap('locale-de');
      equal(await seen(), ['ltr', 'ArrowRight goes on'], 'the same after choosing German');
    },
  },
  {
    name: 'Locale page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-locale');
      equal(await largestText('the locale page'), [], 'largest text size findings on the locale page');
    },
  },
];
