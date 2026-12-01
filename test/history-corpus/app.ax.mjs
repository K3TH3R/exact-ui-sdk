import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./history-corpus.json', import.meta.url), 'utf8'));
const feed = (evaluate, rows) => evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="history-corpus"]'), ${JSON.stringify(rows.map((row) => row.slice(0, -1).join('\u0003')).join('\u0002'))})`);

export default [
  {
    name: 'History records, coalesces, seeks, undoes one source, restores step by step, stages and reverts values and names controls by the words of their labels as upstream\'s createHistory, describeEntry, stageChanges and agent bridge do over every case in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-history-corpus');
      const wrong = [];
      const CHUNK = 40;
      for (let at = 0; at < CORPUS.length; at += CHUNK) {
        const chunk = CORPUS.slice(at, at + CHUNK);
        await feed(evaluate, chunk);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="history-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row.at(-1)) wrong.push(`${at + i} ${JSON.stringify(row.slice(0, -1))}\n  want ${JSON.stringify(row.at(-1))}\n  got  ${JSON.stringify(got[i])}`); });
      }
      equal(wrong.slice(0, 5), [], `cases that differ from upstream's, ${wrong.length} of ${CORPUS.length}`);
    },
  },
  {
    name: 'History keeps at most 5,000 entries, and at that size seeks to the start and undoes the agent in one press, writing back 3,000 values of 1,000 controls with three keys each, from the agent alone or from mixed sources, through historyPut and looked up one by one',
    async run({ tap, forceInput, text, equal }) {
      await tap('page-history-sizes');
      await forceInput('size-n', '5000');
      await forceInput('size-refs', '1000');
      await forceInput('size-keys', '3');
      await tap('size-fill');
      await tap('size-record');
      equal(await text('size-state'), '5000 5000 0 0 0 3000', 'the oldest entry dropped for the new one');
      await tap('size-fill');
      await tap('size-seek');
      equal(await text('size-state'), '5000 0 1 0 0 0', 'mixed sources: at the start, every value written back');
      await tap('size-fill');
      await tap('size-undo');
      equal(await text('size-state'), '5000 5000 1 0 1667 2000', 'mixed sources: the agent\'s 1,667 entries reverted and the 1,000 values it changed written back');
      await tap('size-agent');
      await tap('size-fill');
      await tap('size-undo');
      equal(await text('size-state'), '5000 5000 1 0 5000 0', 'the agent alone: every entry reverted and every value written back');
      await tap('size-lookup');
      await tap('size-fill');
      await tap('size-undo');
      equal(await text('size-state'), '5000 5000 1 0 5000 0', 'looked up one by one, the agent alone: every value written back');
      await tap('size-agent');
      await tap('size-fill');
      await tap('size-seek');
      equal(await text('size-state'), '5000 0 1 0 0 0', 'looked up one by one, mixed sources: at the start, every value written back');
    },
  },
];
