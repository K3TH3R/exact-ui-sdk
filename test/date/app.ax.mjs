import { readFileSync } from 'node:fs';

const WEEK = JSON.parse(readFileSync(new URL('./week-corpus.json', import.meta.url), 'utf8'));
const weekChunks = () => Array.from({ length: Math.ceil(WEEK.cases.length / 25) }, (_, i) => WEEK.cases.slice(i * 25, i * 25 + 25).map(([tag]) => tag));
const weekMismatches = (answers) => WEEK.cases.map(([tag, expected], i) => [tag, expected, answers[i]]).filter(([, expected, answer]) => answer !== String(expected)).map(([tag, expected, answer]) => `${JSON.stringify(tag)} gave ${answer}, expected ${expected}`);

export default [
  {
    name: 'Date page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-date');
      equal(await largestText('the date page'), [], 'largest text size findings on the date page');
    },
  },
  {
    name: 'Date first day of the week gives the expected day for every tag in the recorded corpus',
    async run({ tap, evaluate, text, equal }) {
      await tap('page-date');
      const answers = [];
      for (const chunk of weekChunks()) {
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="week-corpus"]'), ${JSON.stringify(chunk.join('\n'))})`);
        const found = (await text('week-answers')).split('');
        equal(found.length, chunk.length, `the number of answers for the corpus from ${JSON.stringify(chunk[0])}`);
        answers.push(...found);
      }
      equal(weekMismatches(answers), [], `tags whose first day differs from the corpus's expected column, of ${WEEK.cases.length}`);
    },
  },
  {
    name: 'WebKit: date first day of the week gives the expected day for every tag in the recorded corpus',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-date');
      const answers = [];
      for (const chunk of weekChunks()) {
        await page.locator('[data-testid="week-corpus"]').evaluate((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); }, chunk.join('\n'));
        await page.waitForTimeout(150);
        const found = (await page.locator('[data-testid="week-answers"]').textContent()).split('');
        equal(found.length, chunk.length, `the number of answers for the corpus from ${JSON.stringify(chunk[0])}`);
        answers.push(...found);
      }
      equal(weekMismatches(answers), [], `tags whose first day differs from the corpus's expected column, of ${WEEK.cases.length}`);
    },
  },
];
