const modelContext = () => {
  window.offered = [];
  Object.defineProperty(Document.prototype, 'modelContext', { configurable: true, value: { registerTool: (tool) => { window.offered.push(tool); return Promise.resolve(); } } });
};
const started = (page) => page.evaluate(() => { window.answer = null; window.offered.find((tool) => tool.name === 'askToBuyCredits').execute({}).then((reply) => { window.answer = reply; }); });
const answered = (page) => page.waitForFunction(() => window.answer !== null, null, { timeout: 12000 }).then(() => page.evaluate(() => window.answer));
const credits = (page) => page.getByTestId('agent-credits').textContent();

export default [
  {
    name: 'Agent wait: a browser\'s call to buy credits waits while the person decides: Don\'t buy answers failed with no credits, Buy answers ok with 1,000, and a double click buys once',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt(null, { init: modelContext, clock: 'real' });
      await page.waitForFunction(() => window.offered?.length >= 1, null, { timeout: 10000 });
      await started(page);
      await page.getByTestId('agent-decline').waitFor({ timeout: 3000 });
      w.equal(await page.evaluate(() => window.answer), null, 'the call waits while the question shows');
      await page.getByTestId('agent-decline').click();
      const no = await answered(page);
      w.equal([no.outcome, no.certainty, no.value, await credits(page)], ['failed', 'uncertain', 'Credits: 0', '0 credits'], 'declined');
      await started(page);
      await page.getByTestId('agent-buy').dblclick();
      const yes = await answered(page);
      w.equal([yes.outcome, yes.certainty, yes.value, await credits(page), await page.getByTestId('agent-question').count()], ['ok', 'applied', 'Credits: 1000', '1000 credits', 0], 'one purchase for a double click, and the question goes');
    },
  },
  {
    name: 'Agent wait: a call the person leaves unanswered times out after ten seconds, uncertain, and their later Buy still buys',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt(null, { init: modelContext, clock: 'real' });
      await page.waitForFunction(() => window.offered?.length >= 1, null, { timeout: 10000 });
      const begun = Date.now();
      await started(page);
      const late = await answered(page);
      w.equal([late.outcome, late.certainty, Date.now() - begun >= 9500, await page.getByTestId('agent-question').count()], ['timeout', 'uncertain', true, 1], 'the call times out and the question stays');
      await page.getByTestId('agent-buy').click();
      await page.waitForFunction(() => document.querySelector('[data-testid="agent-credits"]').textContent === '1000 credits', null, { timeout: 3000 });
    },
  },
  {
    name: 'Agent wait page has no findings while the question shows, and no layout finding at the largest text size',
    async run(t) {
      const { findings, largestText, equal } = t;
      await t.callTool('askToBuyCredits');
      equal(await t.exposed('agent-question'), true, 'the question shows');
      equal(await findings(), [], 'findings');
      equal(await largestText('the agent wait page'), [], 'largest text size findings');
    },
  },
];
