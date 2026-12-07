import { readFileSync } from 'node:fs';

const EXACT = { exact: true };
const CORPUS = JSON.parse(readFileSync(new URL('./pagination-corpus.json', import.meta.url), 'utf8'));
const INPUTS = 6;
const corpusChunks = () => Array.from({ length: Math.ceil(CORPUS.cases.length / 50) }, (_, i) => CORPUS.cases.slice(i * 50, i * 50 + 50));
const entries = (evaluate, id = 'results') => evaluate(`[...document.querySelectorAll('[data-testid="${id}-list"] [role="listitem"]')].map((item) => item.textContent.trim())`);
const range = async (evaluate, id = 'results') => (await entries(evaluate, id)).slice(2, -2).join(' ');
const current = (evaluate, id = 'results') => evaluate(`[...document.querySelectorAll('[data-testid="${id}"] [aria-current="page"]')].map((item) => item.textContent.trim())`);
const holdLinks = (evaluate) => evaluate(`(() => { window.__followed = []; window.__elsewhere = []; document.addEventListener('click', (event) => { const link = event.target.closest?.('a[href]'); if (link) { window.__followed.push(link.getAttribute('data-exact-href') ?? link.getAttribute('href')); } }, true); document.addEventListener('click', (event) => { const link = event.target.closest?.('a[href]'); if (link) { window.__elsewhere.push([link.getAttribute('data-exact-href') ?? link.getAttribute('href'), event.defaultPrevented]); event.preventDefault(); } }); })()`);
const hrefOf = (evaluate, id) => evaluate(`(() => { const a = document.querySelector('[data-testid=' + ${JSON.stringify(id)} + ']'); return a?.getAttribute('data-exact-href') ?? a?.getAttribute('href') ?? null; })()`);

export default [
  {
    name: 'Pagination is a navigation landmark named Results pages holding a list of its pages, 1 2 3 4 5 … 10',
    async run({ tap, one, ax, evaluate, equal }) {
      await tap('page-pagination');
      equal(await one('navigation', 'Results pages', EXACT), 'results', 'the navigation landmark named Results pages');
      equal((await ax('results-list'))?.role, 'list', 'the role of the list inside it');
      equal(await range(evaluate), '1 2 3 4 5 … 10', 'the pages between the steps');
      equal(await entries(evaluate), ['«', '‹', '1', '2', '3', '4', '5', '…', '10', '›', '»'], 'every entry of the list');
    },
  },
  {
    name: 'Pagination starts on the page its caller holds, page 1 or page 5, marked as the current page',
    async run({ tap, evaluate, attribute, equal }) {
      await tap('page-pagination');
      equal(await current(evaluate), ['1'], 'the current page on the first page');
      equal(await attribute('results-page-2', 'aria-current'), null, 'aria-current on page 2');
      await tap('pagination-back');
      await tap('page-pagination-5');
      equal(await current(evaluate), ['5'], 'the current page when the caller starts on page 5');
      equal(await range(evaluate), '1 … 4 5 6 … 10', 'the pages around page 5');
    },
  },
  {
    name: 'Pagination goes to a pressed page and reports it as an item press',
    async run({ tap, press, evaluate, lastAction, equal }) {
      await tap('page-pagination');
      await tap('results-page-5');
      equal(await current(evaluate), ['5'], 'the current page after a press on page 5');
      equal(await lastAction(), 'page: 5 (item-press)', 'the reported change');
      equal(await range(evaluate), '1 … 4 5 6 … 10', 'the pages after it');
    },
  },
  {
    name: 'Pagination goes to a focused page on Enter and on Space',
    async run({ tap, focus, keyAtFocus, evaluate, equal }) {
      await tap('page-pagination');
      await focus('results-page-3');
      await keyAtFocus('Enter');
      equal(await current(evaluate), ['3'], 'the current page after Enter on page 3');
      await focus('results-page-4');
      await keyAtFocus(' ');
      equal(await current(evaluate), ['4'], 'the current page after Space on page 4');
    },
  },
  {
    name: 'Pagination Next and Previous step one page, reporting next-press and previous-press',
    async run({ tap, press, evaluate, lastAction, equal }) {
      await tap('page-pagination-5');
      await press('button', 'Next page', EXACT);
      equal([await current(evaluate), await lastAction()], [['6'], 'page: 6 (next-press)'], 'the page and the change after Next');
      await press('button', 'Previous page', EXACT);
      await press('button', 'Previous page', EXACT);
      equal([await current(evaluate), await lastAction()], [['4'], 'page: 4 (previous-press)'], 'the page and the change after Previous twice');
    },
  },
  {
    name: 'Pagination First and Last go to the ends, reporting first-press and last-press',
    async run({ tap, press, evaluate, lastAction, equal }) {
      await tap('page-pagination-5');
      await press('button', 'Last page', EXACT);
      equal([await current(evaluate), await lastAction()], [['10'], 'page: 10 (last-press)'], 'the page and the change after Last');
      await press('button', 'First page', EXACT);
      equal([await current(evaluate), await lastAction()], [['1'], 'page: 1 (first-press)'], 'the page and the change after First');
    },
  },
  {
    name: 'Pagination First and Previous say they are disabled on the first page and do nothing when pressed',
    async run({ tap, attribute, mouseClickOn, evaluate, lastAction, equal }) {
      await tap('page-pagination');
      equal([await attribute('results-first', 'aria-disabled'), await attribute('results-previous', 'aria-disabled')], ['true', 'true'], 'aria-disabled on First and Previous');
      await mouseClickOn('results-first');
      await mouseClickOn('results-previous');
      equal([await current(evaluate), await lastAction()], [['1'], ''], 'the page and the change after pressing them');
      equal([await attribute('results-next', 'aria-disabled'), await attribute('results-last', 'aria-disabled')], ['false', 'false'], 'aria-disabled on Next and Last');
    },
  },
  {
    name: 'Pagination Next and Last say they are disabled on the last page and do nothing when pressed',
    async run({ tap, attribute, mouseClickOn, evaluate, lastAction, equal }) {
      await tap('page-pagination-10');
      equal([await attribute('results-next', 'aria-disabled'), await attribute('results-last', 'aria-disabled')], ['true', 'true'], 'aria-disabled on Next and Last');
      await mouseClickOn('results-next');
      await mouseClickOn('results-last');
      equal([await current(evaluate), await lastAction(), await range(evaluate)], [['10'], '', '1 … 6 7 8 9 10'], 'the page, the change and the range after pressing them');
    },
  },
  {
    name: 'Pagination with one page shows it alone with every step disabled, and with no pages shows page 1 alone',
    async run({ tap, attribute, evaluate, equal }) {
      await tap('page-pagination-one');
      equal(await range(evaluate), '1', 'the pages of a pagination of one page');
      equal(await Promise.all(['first', 'previous', 'next', 'last'].map((step) => attribute(`results-${step}`, 'aria-disabled'))), ['true', 'true', 'true', 'true'], 'aria-disabled on every step');
      await tap('pagination-back');
      await tap('page-pagination-none');
      equal([await range(evaluate), await current(evaluate)], ['1', ['1']], 'the pages and the current page of a pagination of no pages');
    },
  },
  {
    name: 'Pagination widens its range with two siblings and two boundaries',
    async run({ tap, evaluate, equal }) {
      await tap('page-pagination-wide');
      equal(await range(evaluate), '1 2 … 8 9 10 11 12 … 19 20', 'the pages of 20 on page 10 with two siblings and two boundaries');
    },
  },
  {
    name: 'Pagination hides its ellipses from assistive technology',
    async run({ tap, attribute, exposed, evaluate, equal }) {
      await tap('page-pagination');
      equal((await entries(evaluate)).filter((entry) => entry === '…').length, 1, 'the ellipses in the list');
      equal([await attribute('results-ellipsis-end', 'aria-hidden'), await exposed('results-ellipsis-end')], ['true', false], 'aria-hidden on the ellipsis and whether it is exposed');
    },
  },
  {
    name: 'Pagination keeps a change its caller refuses from moving the page, and takes the next one',
    async run({ tap, press, evaluate, equal }) {
      await tap('page-pagination-cancel');
      await tap('results-page-3');
      equal(await current(evaluate), ['1'], 'the current page after a refused press on page 3');
      await tap('results-page-2');
      equal(await current(evaluate), ['2'], 'the current page after a press on page 2');
    },
  },
  {
    name: 'Pagination follows the page its caller sets from outside it, as a second pagination over the same page does',
    async run({ tap, evaluate, lastAction, press, equal }) {
      await tap('page-pagination');
      await tap('pagination-jump');
      equal([await current(evaluate), await lastAction()], [['7'], 'page: 7 (imperative)'], 'the current page after the caller goes to page 7');
      equal(await current(evaluate, 'steps'), ['7'], 'the current page of the second pagination');
      await tap('results-page-6');
      await tap('steps-next');
      equal([await current(evaluate), await current(evaluate, 'steps')], [['7'], ['7']], 'the current page of both after a press on 6 and on the second pagination\'s Next');
    },
  },
  {
    name: 'Pagination without First and Last labels leaves those steps out',
    async run({ tap, evaluate, named, equal }) {
      await tap('page-pagination-5');
      equal(await entries(evaluate, 'steps'), ['‹', '…', '5', '…', '›'], 'the entries of the pagination with no First and Last, no siblings and no boundaries');
      equal([await named('button', 'Previous step page', EXACT), await named('button', 'Next step page', EXACT)], [['steps-previous'], ['steps-next']], 'its Previous and Next steps');
    },
  },
  {
    name: 'UncontrolledPagination starts on its default page and keeps the page it moves to, reporting each change',
    async run({ tap, press, evaluate, lastAction, equal }) {
      await tap('page-pagination-uncontrolled');
      equal(await current(evaluate), ['1'], 'the current page with a default page of 1');
      await tap('results-page-3');
      equal([await current(evaluate), await lastAction()], [['3'], 'page: 3 (item-press)'], 'the page and the change after a press on 3');
      await press('button', 'Next page', EXACT);
      equal([await current(evaluate), await lastAction()], [['4'], 'page: 4 (next-press)'], 'the page and the change after Next');
      await tap('pagination-back');
      await tap('page-pagination-uncontrolled-5');
      equal(await current(evaluate), ['5'], 'the current page with a default page of 5');
    },
  },
  {
    name: 'PaginationLinks renders its pages and steps as links to their pages, the current one marked',
    async run({ tap, named, attribute, evaluate, equal }) {
      await tap('page-pagination-links-5');
      equal(await named('link', '3', EXACT), [], 'a link to page 3, which the range hides');
      equal([await hrefOf(evaluate, 'results-page-4'), await attribute('results-page-5', 'aria-current'), await hrefOf(evaluate, 'results-next'), await hrefOf(evaluate, 'results-first')], ['#page-4', 'page', '#page-6', '#page-1'], 'the href of page 4, aria-current of page 5 and the hrefs of Next and First');
      equal(await current(evaluate), ['5'], 'the current page');
    },
  },
  {
    name: 'PaginationLinks step at an end has no href and says it is a disabled link',
    async run({ tap, attribute, ax, evaluate, equal }) {
      await tap('page-pagination-links');
      equal([await attribute('results-previous', 'aria-disabled'), await attribute('results-previous', 'href'), (await ax('results-previous'))?.role, (await ax('results-previous'))?.name], ['true', null, 'link', 'Previous page'], 'aria-disabled, href, role and name of Previous on the first page');
      equal(await hrefOf(evaluate, 'results-next'), '#page-2', 'the href of Next');
    },
  },
  {
    name: 'PaginationLinks press goes to its page and reports it, and leaves following its href to the caller',
    async run({ tap, press, evaluate, lastAction, equal }) {
      await tap('page-pagination-links');
      await holdLinks(evaluate);
      await press('link', '3', EXACT);
      equal([await current(evaluate), await lastAction()], [['3'], 'page: 3 (item-press)'], 'the page and the change after a press on page 3');
      equal([await evaluate('window.__followed'), await evaluate('window.__elsewhere')], [['#page-3'], []], 'the link clicked, and the clicks that reached the page unprevented');
    },
  },
  {
    name: 'PaginationLinks link pressed with a modifier opens elsewhere and leaves the page as it is',
    async run({ tap, tapWith, evaluate, lastAction, equal }) {
      await tap('page-pagination-links');
      await holdLinks(evaluate);
      await tapWith('results-page-3', ['Control']);
      equal([await current(evaluate), await lastAction()], [['1'], ''], 'the page and the change after Control+click on page 3');
      equal(await evaluate('window.__elsewhere'), [['#page-3', false]], 'the click the browser was left to follow');
    },
  },
  {
    name: 'PaginationLinks change its caller refuses keeps the page and the location and follows nothing, and the next change it takes moves the page with the location unchanged',
    async run({ tap, press, evaluate, lastAction, equal }) {
      await tap('page-pagination-links-cancel');
      await holdLinks(evaluate);
      const before = await evaluate('location.href');
      await press('link', '3', EXACT);
      equal([await current(evaluate), await lastAction(), await evaluate('window.__elsewhere'), await evaluate('location.href')], [['1'], '', [], before], 'the page, the reported change, the clicks the browser was left to follow and the location after a refused press on page 3');
      await press('link', '2', EXACT);
      equal([await current(evaluate), await lastAction(), await evaluate('window.__elsewhere'), await evaluate('location.href')], [['2'], 'page: 2 (item-press)', [], before], 'the page, the reported change, the clicks left to the browser and the location after an accepted press on page 2');
    },
  },
  {
    name: 'PaginationLinks Next goes to the next page, and Next onto the last page goes there',
    async run({ tap, press, focus, keyAtFocus, evaluate, attribute, lastAction, equal }) {
      await tap('page-pagination-links');
      await holdLinks(evaluate);
      await press('link', 'Next page', EXACT);
      equal([await current(evaluate), await hrefOf(evaluate, 'results-next')], [['2'], '#page-3'], 'the page and where Next points after it');
      await tap('pagination-jump');
      await press('link', '10', EXACT);
      await press('link', '9', EXACT);
      await focus('results-next');
      await keyAtFocus('Enter');
      equal([await current(evaluate), await lastAction(), await attribute('results-next', 'href')], [['10'], 'page: 10 (next-press)', null], 'the page, the change and the href of Next after Enter on it from page 9');
    },
  },
  {
    name: 'PaginationLinks keeps focus on Next as it becomes a disabled link on the last page',
    async run({ tap, press, focus, keyAtFocus, focusedId, evaluate, equal }) {
      await tap('page-pagination-links');
      await holdLinks(evaluate);
      await press('link', '10', EXACT);
      await press('link', '9', EXACT);
      await focus('results-next');
      await keyAtFocus('Enter');
      equal([await current(evaluate), await focusedId()], [['10'], 'results-next'], 'the page and the focus after Enter on Next from page 9');
    },
  },
  {
    name: 'PaginationLinks of a disabled pagination are disabled links without an href that press nothing',
    async run({ tap, attribute, mouseClickOn, evaluate, lastAction, equal }) {
      await tap('page-pagination-links-disabled');
      equal([await attribute('results-page-3', 'href'), await attribute('results-page-3', 'aria-disabled'), await attribute('results-next', 'href'), await attribute('results-next', 'aria-disabled')], [null, 'true', null, 'true'], 'href and aria-disabled of page 3 and of Next');
      await mouseClickOn('results-page-3');
      await mouseClickOn('results-next');
      equal([await current(evaluate), await lastAction()], [['2'], ''], 'the page and the change after pressing them');
    },
  },
  {
    name: 'Pagination of a disabled pagination says every page and step is disabled and presses nothing',
    async run({ tap, attribute, mouseClickOn, evaluate, lastAction, equal }) {
      await tap('page-pagination-disabled');
      equal(await Promise.all(['results-first', 'results-previous', 'results-page-3', 'results-next', 'results-last'].map((part) => attribute(part, 'aria-disabled'))), ['true', 'true', 'true', 'true', 'true'], 'aria-disabled on every part');
      await mouseClickOn('results-page-3');
      await mouseClickOn('results-next');
      equal([await current(evaluate), await lastAction()], [['2'], ''], 'the page and the change after pressing them');
    },
  },
  {
    name: 'Pagination keeps focus on Next as it pages onto the last page, and on Previous onto the first',
    async run({ tap, focus, keyAtFocus, focusedId, evaluate, attribute, equal }) {
      await tap('page-pagination-10');
      await focus('results-previous');
      for (let i = 0; i < 9; i += 1) await keyAtFocus('Enter');
      equal([await current(evaluate), await focusedId(), await attribute('results-previous', 'aria-disabled')], [['1'], 'results-previous', 'true'], 'the page, the focus and Previous after Enter nine times on it');
      await focus('results-next');
      for (let i = 0; i < 9; i += 1) await keyAtFocus(' ');
      equal([await current(evaluate), await focusedId(), await attribute('results-next', 'aria-disabled')], [['10'], 'results-next', 'true'], 'the page, the focus and Next after Space nine times on it');
    },
  },
  {
    name: 'Pagination keeps focus on a pressed page while the range moves around it, and on every page through paging with the keyboard',
    async run({ tap, focus, keyAtPage, keyAtFocus, focusedId, evaluate, equal }) {
      await tap('page-pagination');
      await focus('results-page-5');
      await keyAtFocus('Enter');
      equal([await current(evaluate), await focusedId(), await range(evaluate)], [['5'], 'results-page-5', '1 … 4 5 6 … 10'], 'the page, the focus and the range after Enter on page 5');
      for (const page of [6, 7, 8, 9, 10]) {
        await keyAtPage('Tab');
        equal(await focusedId(), `results-page-${page}`, `the focus after Tab toward page ${page}`);
        await keyAtFocus('Enter');
        equal([await current(evaluate), await focusedId()], [[String(page)], `results-page-${page}`], `the page and the focus after Enter on page ${page}`);
      }
    },
  },
  {
    name: 'Pagination list has the same number of entries on every page, and shows a gap of one page as that page',
    async run({ tap, press, evaluate, equal }) {
      await tap('page-pagination');
      const lengths = new Set();
      for (let page = 1; page <= 10; page += 1) {
        lengths.add((await entries(evaluate)).length);
        await press('button', 'Next page', EXACT);
      }
      equal([...lengths], [11], 'the entry counts over every page');
      await tap('results-page-1');
      await tap('results-page-4');
      equal(await range(evaluate), '1 2 3 4 5 … 10', 'the pages on page 4, where the gap before it would hide only page 2');
    },
  },
  {
    name: 'Pagination steps at the ends stay in the Tab order and say they are disabled',
    async run({ tap, focus, keyAtPage, focusedId, attribute, equal }) {
      await tap('page-pagination');
      await focus('pagination-before');
      await keyAtPage('Tab');
      equal([await focusedId(), await attribute('results-first', 'aria-disabled')], ['results-first', 'true'], 'the focus after Tab from Before, and aria-disabled on First');
      await keyAtPage('Tab');
      equal(await focusedId(), 'results-previous', 'the focus after a second Tab');
    },
  },
  {
    name: 'Pagination in a right-to-left page goes to the next page on Next and reads its range in the same order',
    async run({ tap, press, evaluate, equal }) {
      await tap('page-pagination-rtl');
      equal(await range(evaluate), '1 … 4 5 6 … 10', 'the pages on page 5');
      await press('button', 'Next page', EXACT);
      equal([await current(evaluate), await range(evaluate)], [['6'], '1 … 5 6 7 … 10'], 'the page and the range after Next');
    },
  },
  {
    name: 'Pagination exposes a navigation landmark holding a list of buttons named by their pages and steps, the current one marked by aria-current, with no findings',
    async run({ tap, elements, findings, attribute, equal }) {
      await tap('page-pagination-5');
      const found = (await elements()).filter((element) => element.via === 'self' && ['navigation', 'list', 'button'].includes(element.role) && (element.testId?.startsWith('results') ?? false)).map((element) => `${element.role}${element.name ? ` ${element.name}` : ''}`);
      equal(found, ['navigation Results pages', 'list', 'button First page', 'button Previous page', 'button 1', 'button 4', 'button 5', 'button 6', 'button 10', 'button Next page', 'button Last page'], 'the navigation, the list and its buttons');
      const items = (await elements()).filter((element) => element.via === 'self' && element.role === 'listitem').length;
      equal(items, 11 + 5, 'the list items Chrome exposes, eleven in Results pages and five in Step pages, an ellipsis\'s item included');
      equal([await attribute('results-page-5', 'aria-current'), await attribute('results-page-4', 'aria-current')], ['page', null], 'aria-current on page 5 and on page 4');
      equal(await findings(), [], 'tree --ax findings');
    },
  },
  {
    name: 'PaginationLinks exposes links named by their pages and steps, disabled steps included, with no findings',
    async run({ tap, elements, findings, equal }) {
      await tap('page-pagination-links');
      const found = (await elements()).filter((element) => element.via === 'self' && element.role === 'link' && (element.testId?.startsWith('results') ?? false)).map((element) => `${element.name}${element.states?.disabled ? ' [disabled]' : ''}`);
      equal(found, ['First page [disabled]', 'Previous page [disabled]', '1', '2', '3', '4', '5', '10', 'Next page', 'Last page'], 'the links and their disabled states');
      equal(await findings(), [], 'tree --ax findings');
    },
  },
  {
    name: 'Pagination has no layout finding at the largest text size, with buttons and with links',
    async run({ tap, largestText, equal }) {
      await tap('page-pagination-5');
      equal(await largestText('the pagination page'), [], 'largest text size findings on the pagination page');
      await tap('pagination-back');
      await tap('page-pagination-links-5');
      equal(await largestText('the pagination links page'), [], 'largest text size findings on the pagination links page');
    },
  },
  {
    name: 'Pagination range, clamped page and page count follow upstream\'s paginationRange, clampPage and pageCountOf over every case in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-pagination-corpus');
      const answers = [];
      for (const chunk of corpusChunks()) {
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="pagination-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, INPUTS).join(';')).join('\n'))})`);
        const found = await evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`);
        equal(found.length, chunk.length, 'the number of answers for a chunk of the corpus');
        answers.push(...found);
      }
      const mismatches = CORPUS.cases.map((row, i) => [row, answers[i]]).filter(([row, answer]) => answer !== row.slice(INPUTS).join(';')).map(([row, answer]) => `${row.slice(0, INPUTS).join(';')} gave ${answer}, expected ${row.slice(INPUTS).join(';')}`);
      equal(mismatches, [], `cases whose range, clamped page or page count differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Pagination goes to a clicked page and keeps focus on Next onto the last page in WebKit',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt('page-pagination-10');
      await w.click(page, 'results-page-9');
      w.equal(await page.locator('[data-testid="results"] [aria-current="page"]').allTextContents(), ['9'], 'the current page after a click on page 9');
      await w.focus(page, 'results-next');
      await w.key(page, 'Enter');
      w.equal([await page.locator('[data-testid="results"] [aria-current="page"]').allTextContents(), await w.focusedId(page), await page.locator('[data-testid="results-next"]').getAttribute('aria-disabled')], [['10'], 'results-next', 'true'], 'the page, the focus and Next after Enter on it');
    },
  },
  {
    name: 'PaginationLinks fragment links all have their target in the page, and its IDs are unique',
    async run(s) {
      await s.tap('page-pagination-links-5');
      const found = await s.evaluate(`(() => { const root = document.getElementById('results'); const ids = [root, ...root.querySelectorAll('[id]')].map((e) => e.id); return [ids.filter((v, i) => ids.indexOf(v) < i), [...root.querySelectorAll('a[href^="#"]')].map((a) => a.hash).filter((h) => !document.getElementById(decodeURIComponent(h.slice(1))))]; })()`);
      s.equal(found, [[], []], 'IDs used twice under the component, and fragment links whose target is missing');
    },
  },
];
