import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./async-options-corpus.json', import.meta.url), 'utf8'));
const options = (t) => t.evaluate(`[...document.querySelectorAll('#movie-list [role="option"]')].map((el) => el.firstElementChild.textContent)`);
const shown = (t) => t.evaluate(`document.getElementById('movie-content').matches(':popover-open')`);
const answer = async (t, how = 'release') => {
  await t.evaluate(`document.querySelector('[data-testid="${how}"]').click()`);
  await t.wait(32);
};
const present = (t, testId) => t.evaluate(`document.querySelector('[data-testid="${testId}"]') !== null`);

export default [
  {
    name: 'Async options recipe waits for typing to pause, asks once for the text typed then, and lands only the newest answer, even when an older one arrives after it',
    async run(t) {
      await t.tap('page-async-options');
      await t.type('movie', 'al');
      t.equal(await t.text('movie-status'), 'Loading movies…', 'the status from the first key, before the pause');
      await t.wait(250);
      await t.type('movie', 'ali');
      await t.wait(100);
      await t.type('movie', 'alie');
      await t.wait(250);
      await answer(t);
      t.equal(await options(t), ['Alien', 'Aliens', 'Alien 3'], 'the options once the answer for alie lands');
      t.equal(await t.text('movie-status'), '3 movies', 'the status once it lands');
      await answer(t, 'release-oldest');
      t.equal(await options(t), ['Alien', 'Aliens', 'Alien 3'], 'the options after the replaced answer for al arrives late');
      t.equal(await t.text('asked'), 'al@0 alie@0', 'the searches asked: al once typing paused, and alie, never ali');
      t.equal(await shown(t), true, 'the list open throughout');
    },
  },
  {
    name: 'Async options recipe asks nothing for text shorter than two letters, clears the options, and drops a load in flight when the text gets that short',
    async run(t) {
      await t.tap('page-async-options');
      await t.type('movie', 'h');
      await t.wait(250);
      t.equal(await t.text('movie-status'), 'Type two letters to search.', 'the status for one letter');
      await t.type('movie', 'he');
      await t.wait(250);
      await answer(t);
      t.equal(await options(t), ['Heat'], 'the options for he');
      await t.type('movie', 'ja');
      await t.wait(250);
      await t.type('movie', 'j');
      t.equal([await options(t), await t.text('movie-status')], [[], 'Type two letters to search.'], 'the options and the status once the text is one letter');
      await answer(t, 'release-oldest');
      await t.wait(250);
      t.equal([await options(t), await t.text('movie-status')], [[], 'Type two letters to search.'], 'the options and the status after the dropped load for ja answers');
      t.equal(await t.text('asked'), 'he@0 ja@0', 'the searches asked, none for h or j');
    },
  },
  {
    name: 'Async options recipe keeps the last options while the next load runs, says a load failed, tries again, and adds each further page',
    expectedErrors: ["(searched) failed and is no longer pending: it ends unsent: Couldn't load movies"],
    async run(t) {
      await t.tap('page-async-options');
      await t.type('movie', 'al');
      await t.wait(250);
      await answer(t);
      t.equal(await options(t), ['Alien', 'Aliens', 'Alien 3'], 'the first page');
      await t.tap('movie-more');
      t.equal(await present(t, 'movie-more'), false, 'More movies while the next page loads');
      await answer(t);
      t.equal(await options(t), ['Alien', 'Aliens', 'Alien 3', 'Alien Resurrection', 'Alice', 'Alita'], 'two pages');
      await t.tap('movie-more');
      await answer(t);
      t.equal(await options(t), ['Alien', 'Aliens', 'Alien 3', 'Alien Resurrection', 'Alice', 'Alita', 'Arrival'], 'all three pages');
      t.equal([await present(t, 'movie-more'), await shown(t)], [false, true], 'More movies once the last page is in, and the list still open');
      await t.type('movie', 'am');
      await t.wait(250);
      t.equal([await t.text('movie-status'), (await options(t)).length], ['Loading movies…', 7], 'the status and the options kept while am loads');
      await answer(t, 'release-fail');
      t.equal([await t.text('movie-status'), (await options(t)).length, await present(t, 'movie-retry')], ["Couldn't load movies.", 7, true], 'the status, the options kept and Try again after the load fails');
      await t.tap('movie-retry');
      t.equal(await t.text('movie-status'), 'Loading movies…', 'the status as it tries again');
      await answer(t);
      t.equal([await options(t), await t.text('movie-status'), await present(t, 'movie-retry')], [['Amadeus', 'Amélie'], '2 movies', false], 'the options, the status and Try again once the retry lands');
      t.equal(await t.text('asked'), 'al@0 al@1 al@2 am@0 am@0', 'the searches asked');
    },
  },
  {
    name: 'Async options recipe ends the request in flight when the text gets too short, so a failure answering it later reaches nothing and logs nothing',
    async run(t) {
      await t.tap('page-async-options');
      await t.type('movie', 'ja');
      await t.wait(250);
      await t.type('movie', 'j');
      await answer(t, 'release-fail');
      await t.wait(250);
      t.equal([await t.text('movie-status'), await present(t, 'movie-retry'), await t.ownErrors()], ['Type two letters to search.', false, []], 'the status, Try again and the errors logged once the dropped request fails');
    },
  },
  ...[['fail', 'movie-retry', 'release-fail', 'al@0 al@0'], ['more', 'movie-more', 'release', 'al@0 al@1']].map(([kind, button, how, asked]) => ({
    name: `Async options recipe ${kind === 'fail' ? 'tries again' : 'loads the next page'} from the keyboard: Shift+Tab from the field reaches ${kind === 'fail' ? 'Try again' : 'More movies'}, which leaving the field keeps with the last search, and Enter on it asks once and puts focus back in the field`,
    ...(kind === 'fail' ? { expectedErrors: ["(searched) failed and is no longer pending: it ends unsent: Couldn't load movies"] } : {}),
    async run(t) {
      await t.tap('page-async-options');
      await t.focus('movie');
      await t.type('movie', 'al');
      await t.wait(250);
      await answer(t, how);
      const status = await t.text('movie-status');
      await t.keyAtFocus('Shift+Tab');
      t.equal([await t.focusedId(), await present(t, button), await t.text('movie-status'), await t.evaluate(`document.getElementById('movie').value`)], [button, true, status, ''], 'the focus, the button and the status after Shift+Tab, with the field put back to its empty text');
      await t.keyAtFocus('Enter');
      t.equal([await t.focusedId(), await t.text('movie-status')], ['movie', 'Loading movies…'], 'the focus and the status after Enter');
      await answer(t);
      t.equal(await t.text('asked'), asked, 'the searches asked');
    },
  })),
  {
    name: 'Async options recipe announces each status once through one polite status region: the results, loading again with the last results kept, and a failure',
    expectedErrors: ["(searched) failed and is no longer pending: it ends unsent: Couldn't load movies"],
    async run(t) {
      await t.tap('page-async-options');
      await t.focus('movie');
      t.equal(await t.evaluate(`[...document.querySelectorAll('[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"]')].filter((el) => el.textContent !== '').map((el) => [el.dataset.testid, el.getAttribute('role'), el.getAttribute('aria-live')])`), [['movie-status', 'status', 'polite']], 'the live regions holding text');
      await t.evaluate(`(() => { window.__heard = []; for (const el of document.querySelectorAll('[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"]')) new MutationObserver(() => window.__heard.push(el.textContent)).observe(el, { subtree: true, characterData: true, childList: true }); return true; })()`);
      await t.type('movie', 'al');
      await t.wait(250);
      await answer(t);
      await t.type('movie', 'am');
      await t.wait(250);
      await answer(t, 'release-fail');
      t.equal(await t.evaluate('window.__heard.filter((text) => text !== "")'), ['Loading movies…', '3 movies', 'Loading movies…', "Couldn't load movies."], 'what the live regions said, in order');
    },
  },
  {
    name: 'Async options recipe says a load failed when the source answers nothing, which does not have the answer\'s shape',
    expectedErrors: ['(searched) failed and is no longer pending: it ends unsent: `searchMovies` answered outside its shape: expected an object, got null'],
    async run(t) {
      await t.tap('page-async-options');
      await t.type('movie', 'he');
      await t.wait(250);
      await answer(t, 'release-nothing');
      t.equal([await options(t), await t.text('movie-status'), await present(t, 'movie-retry')], [[], "Couldn't load movies.", true], 'the options, the status and Try again');
    },
  },
  {
    name: 'Async options recipe chooses a found movie with the keys, and choosing it searches for its title',
    async run(t) {
      await t.tap('page-async-options');
      await t.type('movie', 'ja');
      await t.wait(250);
      await answer(t);
      await t.focus('movie');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      t.equal([await t.evaluate(`document.getElementById('movie').value`), await shown(t)], ['Jaws', false], 'the field and the list after Enter');
      await t.wait(250);
      await answer(t);
      t.equal(await t.text('asked'), 'ja@0 Jaws@0', 'the searches asked, the chosen title once');
    },
  },
  {
    name: 'Async options recipe page has no findings while loading and with options shown, and no layout finding at the largest text size',
    async run(t) {
      await t.tap('page-async-options');
      await t.type('movie', 'al');
      t.equal(await t.findings(), [], 'findings while loading');
      await t.wait(250);
      await answer(t);
      t.equal(await t.findings(), [], 'findings with options shown');
      t.equal(await t.largestText('the async options page'), [], 'largest text size findings');
    },
  },
  {
    name: 'Async options set the text, wait, load, land, fail, reload, load more and cancel as upstream\'s createAsyncOptions over every sequence in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-async-options-corpus');
      const wrong = [];
      const CHUNK = 100;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="async-options-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 4).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="async-options-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row.slice(4).join('\u001f')) wrong.push(`${row.slice(0, 4).join(' ')}: ${got[i]}`); });
      }
      equal(wrong, [], `sequences that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
];
