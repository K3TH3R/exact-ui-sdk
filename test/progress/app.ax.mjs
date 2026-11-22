import { readFileSync } from 'node:fs';

const EXACT = { exact: true };
const CORPUS = JSON.parse(readFileSync(new URL('./progress-corpus.json', import.meta.url), 'utf8'));
const INPUTS = 5;
const corpusChunks = () => Array.from({ length: Math.ceil(CORPUS.cases.length / 25) }, (_, i) => CORPUS.cases.slice(i * 25, i * 25 + 25));
const corpusMismatches = (answers) => CORPUS.cases.map((row, i) => [row, answers[i]]).filter(([row, answer]) => answer !== row.slice(INPUTS).join(';')).map(([row, answer]) => `${row.slice(0, INPUTS).join(';')} gave ${answer}, expected ${row.slice(INPUTS).join(';')}`);

const axRange = async (carrierCall, testId) => {
  const { root } = await carrierCall('DOM.getDocument', { depth: 0 });
  const { nodeId } = await carrierCall('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-testid="${testId}"]` });
  if (!nodeId) throw new Error(`no element with the test ID ${testId}`);
  const { nodes } = await carrierCall('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
  const node = nodes[0];
  const prop = (name) => node.properties?.find((p) => p.name === name)?.value?.value ?? null;
  return { role: node.role?.value ?? null, name: node.name?.value ?? null, now: node.value?.value ?? null, min: prop('valuemin'), max: prop('valuemax') };
};
const range = (attribute, testId) => Promise.all(['aria-valuenow', 'aria-valuemin', 'aria-valuemax', 'aria-valuetext'].map((name) => attribute(testId, name)));

export default [
  {
    name: 'Progress named Uploading reads its range 0 to 100 and its value 40 as 40%',
    async run({ tap, one, attribute, carrierCall, equal }) {
      await tap('page-progress');
      equal(await one('progressbar', 'Uploading', EXACT), 'uploading', 'the progress bar named Uploading');
      equal(await range(attribute, 'uploading'), ['40', '0', '100', '40%'], 'its aria-valuenow, aria-valuemin, aria-valuemax and aria-valuetext');
      equal(await axRange(carrierCall, 'uploading'), { role: 'progressbar', name: 'Uploading', now: 40, min: 0, max: 100 }, 'the role, name, value and bounds Chrome exposes');
      equal(await attribute('uploading', 'aria-labelledby'), 'uploading-label', 'what names it');
    },
  },
  {
    name: 'Progress value part of Uploading shows the formatted value, 40%',
    async run({ tap, text, equal }) {
      await tap('page-progress');
      equal(await text('uploading-value'), '40%', 'the value part of Uploading');
    },
  },
  {
    name: 'Progress indicator of Uploading is as wide as 40% of its track',
    async run({ tap, boxOf, equal }) {
      await tap('page-progress');
      const track = await boxOf('uploading-track');
      const indicator = await boxOf('uploading-indicator');
      equal(Math.round(indicator.width), Math.round(track.width * 0.4), 'the indicator\'s width against 40% of the track\'s');
    },
  },
  {
    name: 'Progress Advance moves Uploading to 60 and shows 60%',
    async run({ tap, press, attribute, text, boxOf, equal }) {
      await tap('page-progress');
      await press('button', 'Advance', EXACT);
      equal([await attribute('uploading', 'aria-valuenow'), await attribute('uploading', 'aria-valuetext'), await text('uploading-value')], ['60', '60%', '60%'], 'Uploading after Advance');
      equal(Math.round((await boxOf('uploading-indicator')).width), Math.round((await boxOf('uploading-track')).width * 0.6), 'the indicator\'s width against 60% of the track\'s');
    },
  },
  {
    name: 'Progress status says Uploading is under way, then complete at its maximum, and Loading is indeterminate',
    async run({ tap, press, text, attribute, equal }) {
      await tap('page-progress');
      equal([await text('uploading-status'), await text('loading-status')], ['progressing', 'indeterminate'], 'the status of Uploading and Loading at first');
      for (let step = 0; step < 3; step += 1) await press('button', 'Advance', EXACT);
      equal([await attribute('uploading', 'aria-valuenow'), await text('uploading-status')], ['100', 'complete'], 'Uploading after three presses on Advance');
    },
  },
  {
    name: 'Progress named Loading has no value and no value text, reads its range 0 to 100, and shows no value',
    async run({ tap, one, attribute, carrierCall, text, exposed, equal }) {
      await tap('page-progress');
      equal(await one('progressbar', 'Loading', EXACT), 'loading', 'the progress bar named Loading');
      equal(await range(attribute, 'loading'), [null, '0', '100', null], 'its aria-valuenow, aria-valuemin, aria-valuemax and aria-valuetext');
      equal(await axRange(carrierCall, 'loading'), { role: 'progressbar', name: 'Loading', now: null, min: 0, max: 100 }, 'the role, name, value and bounds Chrome exposes');
      equal([await text('loading-value'), await exposed('loading-indicator')], ['', false], 'its value part and whether it draws an indicator');
    },
  },
  {
    name: 'Progress named Disk shows and reads its caller\'s text, 128 GB',
    async run({ tap, attribute, text, equal }) {
      await tap('page-progress');
      equal(await range(attribute, 'disk'), ['128', '0', '512', '128 GB'], 'its aria-valuenow, aria-valuemin, aria-valuemax and aria-valuetext');
      equal(await text('disk-value'), '128 GB', 'its value part');
    },
  },
  {
    name: 'Progress named Files reads its value label, 3 of 12 files, between 0 and 12, and shows 25%',
    async run({ tap, one, attribute, carrierCall, text, equal }) {
      await tap('page-progress');
      equal(await one('progressbar', 'Files', EXACT), 'files', 'the progress bar named Files');
      equal(await range(attribute, 'files'), ['3', '0', '12', '3 of 12 files'], 'its aria-valuenow, aria-valuemin, aria-valuemax and aria-valuetext');
      equal(await axRange(carrierCall, 'files'), { role: 'progressbar', name: 'Files', now: 3, min: 0, max: 12 }, 'the role, name, value and bounds Chrome exposes');
      equal(await text('files-value'), '25%', 'its value part');
    },
  },
  {
    name: 'Progress Uploading advanced past its maximum reads as the maximum, 100',
    async run({ tap, press, attribute, text, equal }) {
      await tap('page-progress');
      for (let step = 0; step < 5; step += 1) await press('button', 'Advance', EXACT);
      equal([await attribute('uploading', 'aria-valuenow'), await text('uploading-value')], ['100', '100%'], 'Uploading after five presses on Advance');
    },
  },
  {
    name: 'Progress page exposes Before, Uploading, Loading, Files, Disk, Advance, Restart and After in order, with no findings',
    async run({ tap, elements, findings, equal }) {
      await tap('page-progress');
      const shown = (await elements()).filter((element) => ['button', 'progressbar'].includes(element.role)).map((element) => `${element.role} ${element.name}`);
      equal(shown, ['button Before', 'progressbar Uploading', 'progressbar Loading', 'progressbar Files', 'progressbar Disk', 'button Advance', 'button Restart', 'button After'], 'the buttons and progress bars in the accessibility tree, in order');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Progress at its maximum has no findings',
    async run({ tap, press, attribute, findings, equal }) {
      await tap('page-progress');
      for (let step = 0; step < 3; step += 1) await press('button', 'Advance', EXACT);
      equal(await attribute('uploading', 'aria-valuenow'), '100', 'Uploading after three presses on Advance');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Progress in a right-to-left layout fills its track from the right edge',
    async run({ tap, boxOf, equal }) {
      await tap('page-progress-rtl');
      const track = await boxOf('uploading-track');
      const indicator = await boxOf('uploading-indicator');
      equal([Math.round(indicator.x + indicator.width), Math.round(indicator.width)], [Math.round(track.x + track.width), Math.round(track.width * 0.4)], 'the indicator\'s right edge and width against the track\'s right edge and 40% of its width');
    },
  },
  {
    name: 'Progress kitchen-sink cards read their values, name every bar, and step through advance, complete, indeterminate and advance again',
    async run({ tap, ax, attribute, text, visible, press, equal }) {
      await tap('page-progress-kitchen-sink');
      const cards = {
        'ks-progress-0': '0%',
        'ks-progress-40': '40%',
        'ks-progress-100': '100%',
        'ks-progress-indeterminate': '',
        'ks-progress-min-max': '50%',
        'ks-progress-above-max': '100%',
        'ks-progress-below-min': '0%',
        'ks-progress-max-below-min': '0%',
        'ks-format-currency': '$40.00',
        'ks-format-unit': '64 MB',
        'ks-format-function': '3 of 12 files',
        'ks-format-value-label': '25%',
        'ks-format-value-label-formatted': '25%',
        'ks-format-value-label-indeterminate': '',
      };
      for (const [card, shown] of Object.entries(cards)) {
        const bar = `${card}-bar`;
        const element = await ax(bar);
        equal([await visible(bar), element?.role, /\S/.test(element?.name ?? ''), await text(`${bar}-value`)], [true, 'progressbar', true, shown], `the ${card} card: shown, a named progress bar, and its value`);
      }
      equal(await range(attribute, 'ks-progress-indeterminate-bar'), [null, '0', '100', null], 'the indeterminate card\'s range attributes');
      equal(await range(attribute, 'ks-format-value-label-bar'), ['3', '0', '12', '3 of 12 files'], 'the value label card\'s range attributes');
      equal(await range(attribute, 'ks-format-value-label-formatted-bar'), ['3', '0', '12', '3 of 12 files (25%)'], 'the formatted value label card\'s range attributes');
      equal(await range(attribute, 'ks-format-value-label-indeterminate-bar'), [null, '0', '12', 'Waiting for files'], 'the indeterminate value label card\'s range attributes');
      equal(await range(attribute, 'ks-progress-max-below-min-bar'), ['10', '10', '10', '0%'], 'the card whose maximum is below its minimum');
      await press('button', 'advance +20', EXACT);
      equal([await attribute('ks-progress-steps-bar', 'aria-valuenow'), await text('ks-progress-steps-status')], ['20', 'progressing'], 'the steps card after advance +20');
      await press('button', 'complete', EXACT);
      equal([await attribute('ks-progress-steps-bar', 'aria-valuenow'), await text('ks-progress-steps-status')], ['100', 'complete'], 'the steps card after complete');
      await press('button', 'indeterminate', EXACT);
      equal([await attribute('ks-progress-steps-bar', 'aria-valuenow'), await text('ks-progress-steps-status')], [null, 'indeterminate'], 'the steps card after indeterminate');
      await press('button', 'advance +20', EXACT);
      equal([await attribute('ks-progress-steps-bar', 'aria-valuenow'), await text('ks-progress-steps-status')], ['20', 'progressing'], 'the steps card after advance +20 again');
    },
  },
  {
    name: 'Progress value, bounds, value text, fill, shown value and status follow upstream\'s progress over every reading in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-progress-corpus');
      const answers = [];
      for (const chunk of corpusChunks()) {
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="progress-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, INPUTS).join(';')).join('\n'))})`);
        const found = await evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => {
          const at = (suffix) => document.querySelector('[data-testid="corpus-' + i + suffix + '"]');
          const bar = at('');
          if (!bar) return 'missing';
          const read = (name) => bar.getAttribute(name) ?? '-';
          const indicator = at('-indicator');
          return [read('aria-valuenow'), read('aria-valuemin'), read('aria-valuemax'), read('aria-valuetext'), indicator ? indicator.style.width : '-', at('-value').textContent, at('-status').textContent].join(';');
        })`);
        equal(found.length, chunk.length, `the number of answers for the corpus from ${JSON.stringify(chunk[0].slice(0, INPUTS).join(';'))}`);
        answers.push(...found);
      }
      equal(corpusMismatches(answers), [], `readings whose attributes, fill, shown value or status differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Progress page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-progress');
      equal(await largestText('the progress page'), [], 'largest text size findings on the progress page');
    },
  },
  {
    name: 'Progress kitchen-sink page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-progress-kitchen-sink');
      equal(await largestText('the progress kitchen-sink page'), [], 'largest text size findings on the progress kitchen-sink page');
    },
  },
  {
    name: 'WebKit: progress fills its track from the start in either direction and keeps its range attributes',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      for (const [button, rtl] of [['page-progress', false], ['page-progress-rtl', true]]) {
        const page = await pageAt(button);
        const box = (testId) => page.locator(`[data-testid="${testId}"]`).boundingBox();
        const track = await box('uploading-track');
        const indicator = await box('uploading-indicator');
        const edge = rtl ? [Math.round(indicator.x + indicator.width), Math.round(track.x + track.width)] : [Math.round(indicator.x), Math.round(track.x)];
        equal([edge[0], Math.round(indicator.width)], [edge[1], Math.round(track.width * 0.4)], `the indicator's starting edge and width${rtl ? ' right to left' : ''}`);
        const attributes = (testId) => page.locator(`[data-testid="${testId}"]`).evaluate((el) => ['role', 'aria-valuenow', 'aria-valuemin', 'aria-valuemax', 'aria-valuetext'].map((name) => el.getAttribute(name)));
        equal(await attributes('uploading'), ['progressbar', '40', '0', '100', '40%'], 'the attributes of Uploading');
        equal(await attributes('loading'), ['progressbar', null, '0', '100', null], 'the attributes of Loading');
        await click(page, 'advance');
        equal(await attributes('uploading'), ['progressbar', '60', '0', '100', '60%'], 'the attributes of Uploading after Advance');
      }
    },
  },
];
