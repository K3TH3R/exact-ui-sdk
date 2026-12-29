import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./number-corpus.json', import.meta.url), 'utf8'));
const TAGS = { en: 'locale-en', de: 'locale-de', fr: 'locale-fr', 'de-AT': 'locale-de-AT' };

const corpusAnswers = async (s, rows) => {
  const answers = [];
  for (let at = 0; at < rows.length; at += 25) {
    const chunk = rows.slice(at, at + 25);
    await s.evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="number-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, -1).join(';')).join('\n'))})`);
    await s.wait(0);
    const found = await s.evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`);
    answers.push(...found);
  }
  return rows.map((row, i) => [row, answers[i]]).filter(([row, answer]) => answer !== row.at(-1)).map(([row, answer]) => `${row.slice(0, -1).join(';')} gave ${JSON.stringify(answer)}, expected ${JSON.stringify(row.at(-1))}`);
};

const inLocale = async (s, tag, ids) => {
  await s.tap(`locale-${tag}`);
  if (await s.evaluate(`Boolean(document.querySelector('[data-testid="page-number"]'))`)) await s.tap('page-number');
  return Promise.all(ids.map((id) => s.text(id)));
};

export default [
  {
    name: 'Number decimalsOf counts decimals, exponents included',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-decimals']), ['0 2 7 8'], 'decimalsOf of 1, 0.25, 1e-7 and 1.5e-7');
    },
  },
  {
    name: 'Number maxOnGrid and snapToStep never go past the last step at or below the maximum',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-top']), ['99 99'], 'maxOnGrid and snapToStep of 100 on a step 3 grid from 0 to 100');
    },
  },
  {
    name: 'Number stepValue steps an off-grid value onto the grid first, as stepUp does',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-step-up']), ['2 1 3 10'], 'stepValue of 1.5 up and down, 2 up and 10 up on a step 1 grid from 0 to 10');
    },
  },
  {
    name: 'Number stepValue adds tiny steps exactly',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-tiny']), ['0.3 1e-7'], 'three steps of 0.1 from 0, and one of 1e-7');
    },
  },
  {
    name: 'Number snapToStep and stepValue keep cents on values in the tens of billions',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-cents']), ['98765432101.23 98765432101.24'], 'snapToStep and stepValue of 98765432101.23 on a cent grid');
    },
  },
  {
    name: 'Number stepValue, maxOnGrid and snapToStep step through decimals on grids starting off zero and cap large maximums',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-off-zero']), ['36.4 40 36.6 36'], 'stepping up and down by 0.1 between 36 and 40');
      s.equal(await inLocale(s, 'en', ['number-off-zero-max']), ['90.6 90.6 90.6'], 'maxOnGrid, stepBy max and snapToStep on 88 to 90.6 by 0.1');
      s.equal(await inLocale(s, 'en', ['number-large-max']), ['2017983360.787 2017983360.787'], 'maxOnGrid and snapToStep stay within a large decimal max');
    },
  },
  {
    name: 'Number formatNumberText writes the app\'s locale, and nothing for no value',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-format']), ['1,234.5||'], '1234.5 and no value in English');
      s.equal(await inLocale(s, 'de', ['number-format']), ['1.234,5||'], '1234.5 and no value in German');
      await s.tap('locale-en');
    },
  },
  {
    name: 'Number formatNumberText shows at least as many decimals as the step',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-format-step']), ['0.0001|1.235|12.5%'], '0.0001 on a 0.0001 step, 1.23456 on a step of 1 and 0.125 as a percent on a 0.001 step');
    },
  },
  {
    name: 'Number formatNumberText shows a currency\'s own decimals unless the step needs more',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-format-currency']), ['$1.23|\u00a51,235|$1.235'], 'USD on a step of 1, JPY on a step of 1 and USD on a 0.001 step');
    },
  },
  {
    name: 'Number parseNumberText reads plain and grouped numbers, and nothing that is not one',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-parse']), ['1234.5 1234.5 -0.5 null null null'], 'parseNumberText of 1234.5, 1,234.5, -.5, empty text, abc and 1.2.3');
    },
  },
  {
    name: 'Number parseNumberText reads the separators of German, French and Swiss German, and a point as the decimal where it does not group',
    async run(s) {
      const [de] = await inLocale(s, 'de', ['number-parse-locale']);
      const [fr] = await inLocale(s, 'fr', ['number-parse-locale']);
      const [ch] = await inLocale(s, 'de-CH', ['number-parse-locale']);
      s.equal([de.split(' ')[0], fr.split(' ').slice(1, 3).join(' '), ch.split(' ')[3], fr.split(' ')[4]], ['1234.5', '1234.5 1234.5', '1234.5', '12.5'], 'German 1.234,5, French 1 234,5 with a narrow and a plain no-break space, Swiss 1\u2019234.5 and French 12.5');
      await s.tap('locale-en');
    },
  },
  {
    name: 'Number parseNumberText reads the German decimal comma in a percent',
    async run(s) {
      s.equal(await inLocale(s, 'de', ['number-parse-percent']), ['0.125 1.5'], 'German 12,5 % as a percent and 1,5');
      await s.tap('locale-en');
    },
  },
  {
    name: 'Number parseNumberText reads the full-width digits, comma, point and minus East Asian input methods commit',
    async run(s) {
      const [text] = await inLocale(s, 'en', ['number-parse-full-width']);
      s.equal(text.split(' ').slice(0, 4), ['12', '12.5', '1234', '-12'], 'full-width 12, 12.5, 1,234 and -12');
    },
  },
  {
    name: 'Number parseNumberText reads a negative in parentheses',
    async run(s) {
      const [text] = await inLocale(s, 'en', ['number-parse-accounting']);
      s.equal(text.split(' ')[0], '-1234.56', 'parseNumberText of ($1,234.56) in US dollars');
    },
  },
  {
    name: 'Number parseNumberText reads Arabic and Persian digits in their locales, and the minus sign U+2212',
    async run(s) {
      const [ar] = await inLocale(s, 'ar-EG', ['number-parse-digits']);
      const [fa] = await inLocale(s, 'fa', ['number-parse-digits']);
      const [en] = await inLocale(s, 'en', ['number-parse-digits']);
      s.equal([ar.split(' ')[0], fa.split(' ')[1], en.split(' ')[2]], ['123', '12', '-12'], 'Arabic \u0661\u0662\u0663 in Egyptian Arabic, Persian \u06f1\u06f2 in Persian and \u221212 in English');
    },
  },
  {
    name: 'Number parseNumberText reads currency and percent text',
    async run(s) {
      const [en] = await inLocale(s, 'en', ['number-parse-symbols']);
      const [de] = await inLocale(s, 'de', ['number-parse-symbols']);
      const words = en.split(' ');
      s.equal([words[0], words[1], de.split(' ')[2], words[3], words[4]], ['1234.5', '-5', '1234.5', '0.5', '0.125'], '$1,234.50 and -$5 in US dollars, 1.234,50 \u20ac in German euros, 50% and 12.5 as percents');
      await s.tap('locale-en');
    },
  },
  {
    name: 'Number isPartialNumber accepts what could still become a number',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-partial']), ['true true true false false'], 'isPartialNumber of -, 1., $1,2 in US dollars, 1a, and -1 without negatives');
    },
  },
  {
    name: 'Number parseNumberText refuses a group separator where the locale does not group digits, and isPartialNumber accepts a short last group while typing',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-parse-grouping']), ['null null 1234 true false'], 'parseNumberText of 1,5, 1,23, 1,234 and isPartialNumber of 1,2 and 1,2345 in English');
    },
  },
  {
    name: 'Number wrap keeps a value in a loop, as an angle or a carousel index',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-wrap']), ['10 350 0 2 2'], 'wrap of 370, -10 and 360 into 0 to 360, 7 into 0 to 5 and 3 into 2 to 2');
    },
  },
  {
    name: 'Number stepBy moves by the step, the large step and the small step, and to the bounds',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-step-by']), ['1.5 0 1.1 10 0 9 10 1'], 'stepBy for each move');
    },
  },
  {
    name: 'Number fractionOf and valueAt map between values and positions evenly',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-fraction']), ['0.25 50 0 1 0'], 'fractionOf and valueAt');
    },
  },
  {
    name: 'Number stepFromKey leaves a key an input method is composing with alone',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-key-composing']), ['none step -1 step'], 'stepFromKey of a composing ArrowDown and of one that is not');
    },
  },
  {
    name: 'Number stepFromKey reads the APG keys into a move',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-key-apg']), ['step 1 step|step 1 step|step -1 large|step -1 small|step 1 large|step -1 large|bound min|bound max|none'], 'stepFromKey of ArrowUp, ArrowRight, Shift+ArrowLeft, Alt+ArrowDown, PageUp, PageDown, Home, End and a');
    },
  },
  {
    name: 'Number stepFromKey flips Left and Right right to left only on a horizontal control, and a field leaves them to the caret',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-key-rtl']), ['step -1 step|step 1 step|step 1 step|step 1 step|none|step 1 step'], 'stepFromKey right to left and with vertical arrows');
    },
  },
  {
    name: 'Number a key\'s move applied with stepBy is what a slider does',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-key-slider']), ['55 70 100 null'], 'ArrowRight, Shift+ArrowRight, End and Tab from 50 on a step 5 slider to 100');
    },
  },
  {
    name: 'Number stepFromKey with horizontal arrows leaves Up and Down to the page',
    async run(s) {
      s.equal(await inLocale(s, 'en', ['number-key-horizontal']), ['none|none|step 1 step|step -1 step'], 'stepFromKey with horizontal arrows');
    },
  },
  {
    name: 'Number parsing, formatting, steps, scales and keys follow upstream\'s number functions over every answer in the recorded corpus, in English, German, French and Austrian German',
    async run(s) {
      await s.tap('page-number-corpus');
      for (const [locale, button] of Object.entries(TAGS)) {
        await s.tap(button);
        s.equal(await corpusAnswers(s, CORPUS.rows.filter((row) => row[1] === locale)), [], `answers that differ from upstream's in ${CORPUS.locales[locale]}`);
      }
    },
  },
  {
    name: 'WebKit: number parsing, formatting, steps, scales and keys follow upstream\'s over the English answers in the recorded corpus',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-number-corpus');
      const rows = CORPUS.rows.filter((row) => row[1] === 'en');
      const wrong = [];
      for (let at = 0; at < rows.length; at += 25) {
        const chunk = rows.slice(at, at + 25);
        await page.locator('[data-testid="number-corpus"]').evaluate((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); }, chunk.map((row) => row.slice(0, -1).join(';')).join('\n'));
        await page.waitForTimeout(100);
        const found = await page.evaluate((count) => Array.from({ length: count }, (_, i) => document.querySelector(`[data-testid="corpus-${i}"]`)?.textContent ?? 'missing'), chunk.length);
        chunk.forEach((row, i) => { if (found[i] !== row.at(-1)) wrong.push(`${row.slice(0, -1).join(';')} gave ${found[i]}`); });
      }
      equal(wrong, [], 'English answers that differ from upstream\'s in WebKit');
    },
  },
];
