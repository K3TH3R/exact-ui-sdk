import { readFileSync } from 'node:fs';

const EXACT = { exact: true };
const CORPUS = JSON.parse(readFileSync(new URL('./meter-corpus.json', import.meta.url), 'utf8'));
const INPUTS = 5;
const corpusChunks = () => Array.from({ length: Math.ceil(CORPUS.cases.length / 25) }, (_, i) => CORPUS.cases.slice(i * 25, i * 25 + 25));
const corpusMismatches = (answers) => CORPUS.cases.map((row, i) => [row, answers[i]]).filter(([row, answer]) => answer !== row.slice(INPUTS).join(';')).map(([row, answer]) => `${row.slice(0, INPUTS).join(';')} gave ${answer}, expected ${row.slice(INPUTS).join(';')}`);
const range = (attribute, testId) => Promise.all(['aria-valuenow', 'aria-valuemin', 'aria-valuemax', 'aria-valuetext'].map((name) => attribute(testId, name)));
const fillShare = async (boxOf, id) => {
  const track = await boxOf(`${id}-track`);
  const indicator = await boxOf(`${id}-indicator`);
  return [Math.round(indicator.width), Math.round(track.width)];
};

export default [
  {
    name: 'Meter named Storage reads its range 0 to 100 and its value 60 as 60%',
    async run({ tap, one, attribute, ax, equal }) {
      await tap('page-meter');
      equal(await one('meter', 'Storage', EXACT), 'storage', 'the meter named Storage');
      equal(await range(attribute, 'storage'), ['60', '0', '100', '60%'], 'its aria-valuenow, aria-valuemin, aria-valuemax and aria-valuetext');
      equal([(await ax('storage'))?.role, (await ax('storage'))?.value, await attribute('storage', 'aria-labelledby')], ['meter', '60', 'storage-label'], 'the role and value Chrome exposes, and what names it');
    },
  },
  {
    name: 'Meter value part of Storage shows the formatted value, 60%',
    async run({ tap, text, equal }) {
      await tap('page-meter');
      equal(await text('storage-value'), '60%', 'the value part of Storage');
    },
  },
  {
    name: 'Meter indicator of Storage is as wide as 60% of its track',
    async run({ tap, boxOf, equal }) {
      await tap('page-meter');
      const [indicator, track] = await fillShare(boxOf, 'storage');
      equal(indicator, Math.round(track * 0.6), 'the indicator\'s width against 60% of the track\'s');
    },
  },
  {
    name: 'Meter Fill raises Storage to 80 and Reset puts it back to 60',
    async run({ tap, attribute, text, equal }) {
      await tap('page-meter');
      await tap('meter-fill');
      equal([await attribute('storage', 'aria-valuenow'), await text('storage-value')], ['80', '80%'], 'Storage after Fill');
      await tap('meter-reset');
      equal(await attribute('storage', 'aria-valuenow'), '60', 'Storage after Reset');
    },
  },
  {
    name: 'Meter named Score sets its value 3 between 1 and 5, half way',
    async run({ tap, attribute, text, boxOf, equal }) {
      await tap('page-meter');
      equal(await range(attribute, 'score'), ['3', '1', '5', '50%'], 'its aria-valuenow, aria-valuemin, aria-valuemax and aria-valuetext');
      equal(await text('score-value'), '50%', 'its value part');
      const [indicator, track] = await fillShare(boxOf, 'score');
      equal(indicator, Math.round(track * 0.5), 'the indicator\'s width against half the track\'s');
    },
  },
  {
    name: 'Meter named Disk shows and reads its caller\'s text, 128 GB',
    async run({ tap, attribute, text, equal }) {
      await tap('page-meter');
      equal([await attribute('disk', 'aria-valuetext'), await text('disk-value')], ['128 GB', '128 GB'], 'its aria-valuetext and value part');
    },
  },
  {
    name: 'Meter named Requests reads its value label, 750 of 1000 requests, and shows 75%',
    async run({ tap, attribute, text, equal }) {
      await tap('page-meter');
      equal([await attribute('requests', 'aria-valuetext'), await text('requests-value')], ['750 of 1000 requests', '75%'], 'its aria-valuetext and value part');
    },
  },
  {
    name: 'Meter Storage filled past its maximum reads as the maximum and fills the track',
    async run({ tap, attribute, text, boxOf, equal }) {
      await tap('page-meter');
      for (let step = 0; step < 3; step += 1) await tap('meter-fill');
      equal([await attribute('storage', 'aria-valuenow'), await text('storage-value')], ['100', '100%'], 'Storage after three presses on Fill');
      const [indicator, track] = await fillShare(boxOf, 'storage');
      equal(indicator, track, 'the indicator\'s width against the track\'s');
    },
  },
  {
    name: 'Meter helpers give where a value sits and its shown percentage, and a value that is not a number reads as the minimum',
    async run({ tap, text, equal }) {
      await tap('page-meter');
      equal(await text('meter-helpers'), '60 60% 0', 'meterPercent and meterText of Storage, and meterPercent of NaN between 10 and 20');
    },
  },
  {
    name: 'Meter page exposes Before, the Storage, Requests, Disk and Score meters and Fill, in order, with no findings',
    async run({ tap, elements, findings, equal }) {
      await tap('page-meter');
      const shown = (await elements()).filter((element) => ['button', 'meter'].includes(element.role)).map((element) => `${element.role} ${element.name}`);
      equal(shown, ['button Before', 'meter Storage', 'meter Requests', 'meter Disk', 'meter Score', 'button Fill', 'button Reset'], 'the buttons and meters in the accessibility tree, in order');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Meter past its maximum has no findings',
    async run({ tap, attribute, findings, equal }) {
      await tap('page-meter');
      for (let step = 0; step < 3; step += 1) await tap('meter-fill');
      equal(await attribute('storage', 'aria-valuenow'), '100', 'Storage after three presses on Fill');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Meter in a right-to-left layout fills its track from the right edge',
    async run({ tap, boxOf, equal }) {
      await tap('page-meter-rtl');
      const track = await boxOf('storage-track');
      const indicator = await boxOf('storage-indicator');
      equal([Math.round(indicator.x + indicator.width), Math.round(indicator.width)], [Math.round(track.x + track.width), Math.round(track.width * 0.6)], 'the indicator\'s right edge and width against the track\'s right edge and 60% of its width');
    },
  },
  {
    name: 'Meter value, bounds, value text, fill, shown value and percentage follow upstream\'s meter over every reading in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-meter-corpus');
      const answers = [];
      for (const chunk of corpusChunks()) {
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="meter-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, INPUTS).join(';')).join('\n'))})`);
        const found = await evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => {
          const at = (suffix) => document.querySelector('[data-testid="corpus-' + i + suffix + '"]');
          const bar = at('');
          if (!bar) return 'missing';
          const read = (name) => bar.getAttribute(name) ?? '-';
          const indicator = at('-indicator');
          return [read('aria-valuenow'), read('aria-valuemin'), read('aria-valuemax'), read('aria-valuetext'), indicator ? indicator.style.width : '-', at('-value').textContent, at('-percent').textContent].join(';');
        })`);
        equal(found.length, chunk.length, `the number of answers for the corpus from ${JSON.stringify(chunk[0].slice(0, INPUTS).join(';'))}`);
        answers.push(...found);
      }
      equal(corpusMismatches(answers), [], `readings whose attributes, fill, shown value or percentage differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Meter page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-meter');
      equal(await largestText('the meter page'), [], 'largest text size findings on the meter page');
    },
  },
  {
    name: 'WebKit: meter fills its track from the start in either direction and keeps its range attributes',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      for (const [button, rtl] of [['page-meter', false], ['page-meter-rtl', true]]) {
        const page = await pageAt(button);
        const box = (testId) => page.locator(`[data-testid="${testId}"]`).boundingBox();
        const track = await box('storage-track');
        const indicator = await box('storage-indicator');
        const edge = rtl ? [Math.round(indicator.x + indicator.width), Math.round(track.x + track.width)] : [Math.round(indicator.x), Math.round(track.x)];
        equal([edge[0], Math.round(indicator.width)], [edge[1], Math.round(track.width * 0.6)], `the indicator's starting edge and width${rtl ? ' right to left' : ''}`);
        const attributes = (testId) => page.locator(`[data-testid="${testId}"]`).evaluate((el) => ['role', 'aria-valuenow', 'aria-valuemin', 'aria-valuemax', 'aria-valuetext'].map((name) => el.getAttribute(name)));
        equal(await attributes('storage'), ['meter', '60', '0', '100', '60%'], 'the attributes of Storage');
        await click(page, 'meter-fill');
        equal(await attributes('storage'), ['meter', '80', '0', '100', '80%'], 'the attributes of Storage after Fill');
      }
    },
  },
];
