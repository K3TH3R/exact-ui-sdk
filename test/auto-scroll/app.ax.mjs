import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./auto-scroll-corpus.json', import.meta.url), 'utf8'));
const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1 });
const press = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseMoved', x, y); await mouse(carrierCall, 'mousePressed', x, y); await wait(20); };
const moveTo = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseMoved', x, y, { held: true }); await wait(20); };
const lift = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseReleased', x, y); await wait(20); };
const rawKey = async ({ carrierCall, wait }, key, code) => { for (const type of ['rawKeyDown', 'keyUp']) await carrierCall('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); await wait(30); };
const scrollTop = (evaluate) => evaluate(`Math.round(document.querySelector('[data-testid="chapters"]').scrollTop)`);

export default [
  {
    name: 'Auto scroll a drag held near the bottom edge of the list scrolls it a frame at a time, finds the chapter under the pointer again as it scrolls, and a lift there bookmarks it',
    async run(t) {
      const { tap, boxOf, text, evaluate, attribute, wait, equal } = t;
      await tap('page-auto-scroll');
      const mark = await boxOf('bookmark');
      const list = await boxOf('chapters');
      await press(t, mark.x + 10, mark.y + 10);
      await moveTo(t, list.x + 40, list.y + 60);
      equal(await evaluate(`document.querySelector('[data-testid="bookmark-copy"]').matches(':popover-open')`), true, 'a copy of the bookmark follows the pointer in the top layer');
      equal(await attribute('bookmark-copy', 'aria-hidden'), 'true', 'the copy is hidden from assistive technology');
      equal(await scrollTop(evaluate), 0, 'away from the edges nothing scrolls');
      const y = list.y + list.height - 6;
      await moveTo(t, list.x + 40, y);
      const first = await scrollTop(evaluate);
      await wait(200);
      const later = await scrollTop(evaluate);
      equal([first > 0, later > first], [true, true], `the list scrolls while the pointer stays near its bottom edge (${first}, then ${later})`);
      const under = await evaluate(`(() => { const el = document.elementFromPoint(${list.x + 40}, ${y}); return el.closest('[role="listitem"]')?.dataset.testid ?? null; })()`);
      await lift(t, list.x + 40, y);
      equal(await text('chapters-value'), `${decodeURIComponent(under.replace('chapter-', ''))} 1`, 'the lift bookmarks the chapter the scroll brought under the pointer');
      equal(await evaluate(`document.querySelector('[data-testid="bookmark-copy"]').matches(':popover-open')`), false, 'the copy is gone');
    },
  },
  {
    name: 'Auto scroll stops at the end of the list, scrolls back near the top edge, and leaves the list alone when the pointer is outside it',
    async run(t) {
      const { tap, boxOf, text, evaluate, wait, equal } = t;
      await tap('page-auto-scroll');
      const mark = await boxOf('bookmark');
      const list = await boxOf('chapters');
      await press(t, mark.x + 10, mark.y + 10);
      await moveTo(t, list.x + 40, list.y + list.height - 2);
      await wait(3000);
      const end = await evaluate(`(() => { const el = document.querySelector('[data-testid="chapters"]'); return Math.round(el.scrollHeight - el.clientHeight - el.scrollTop); })()`);
      equal(end, 0, 'held at the bottom edge, the list reaches its end and stops there');
      await moveTo(t, list.x + 40, list.y + 2);
      const before = await scrollTop(evaluate);
      await wait(200);
      equal((await scrollTop(evaluate)) < before, true, 'near the top edge it scrolls back up');
      await moveTo(t, list.x + list.width + 40, list.y + 2);
      const outside = await scrollTop(evaluate);
      await wait(200);
      equal(await scrollTop(evaluate), outside, 'outside the list nothing scrolls');
      await lift(t, list.x + list.width + 40, list.y + 2);
      equal(await text('chapters-value'), ' 0', 'a lift outside every chapter bookmarks nothing');
    },
  },
  {
    name: 'Auto scroll Escape during a drag lets go wherever focus is, and the keyboard bookmarks a chapter from its button',
    async run(t) {
      const { tap, boxOf, text, evaluate, wait, equal } = t;
      await tap('page-auto-scroll');
      const mark = await boxOf('bookmark');
      const list = await boxOf('chapters');
      await press(t, mark.x + 10, mark.y + 10);
      await moveTo(t, list.x + 40, list.y + list.height - 6);
      await evaluate(`void document.querySelector('[data-testid="chapter-Chapter%201-mark"]').focus()`);
      await rawKey(t, 'Escape', 27);
      const after = await scrollTop(evaluate);
      await wait(200);
      equal(await scrollTop(evaluate), after, 'scrolling stopped with the drag');
      await lift(t, list.x + 40, list.y + list.height - 6);
      equal(await text('chapters-value'), ' 0', 'nothing bookmarked');
      await t.key('chapter-Chapter%201-mark', 'Enter');
      equal(await text('chapters-value'), 'Chapter 1 1', 'Enter on a chapter\'s button bookmarks it');
    },
  },
  {
    name: 'Auto scroll scrolls the scrollers under the pointer and the page as upstream\'s createAutoScroll does over every position in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-auto-scroll-corpus');
      const wrong = [];
      const CHUNK = 100;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="auto-scroll-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 5).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="auto-scroll-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row[5]) wrong.push(`${JSON.stringify(row.slice(0, 5))}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(row[5])}`); });
      }
      equal(wrong.slice(0, 5), [], `positions that differ from upstream's, ${wrong.length} of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Auto scroll a step under half a pixel leaves the inner scroller to the one around it, as upstream sees the inner offset stay',
    async run(t) {
      const { tap, evaluate, wait, equal } = t;
      await tap('page-auto-scroll-nested');
      await tap('nested-frame');
      await wait(50);
      equal(await evaluate(`['inner', 'outer'].map((id) => document.querySelector('[data-testid="' + id + '"]').scrollTop)`), [0, 15], 'the outer scroller moved 15 px, where upstream moves it, and the inner stayed');
    },
  },
  {
    name: 'Auto scroll a right-to-left scroller held at its left edge scrolls 16 px toward its negative end, as upstream does',
    async run({ tap, evaluate, wait, equal }) {
      await tap('page-auto-scroll-rtl');
      await tap('rtl-frame');
      await wait(50);
      equal(await evaluate(`document.querySelector('[data-testid="rtl-port"]').scrollLeft`), -16, 'scrollLeft went from 0 to -16');
    },
  },
  ...[['nested', 'nested-frame', `['inner', 'outer'].map((id) => document.querySelector('[data-testid="' + id + '"]').scrollTop)`, [0, 15]], ['rtl', 'rtl-frame', `document.querySelector('[data-testid="rtl-port"]').scrollLeft`, -16]].map(([page, button, read, expected]) => ({
    name: `WebKit: Auto scroll the ${page === 'nested' ? 'nested scrollers hand a step under half a pixel to the outer one' : 'right-to-left scroller scrolls toward its negative end'}`,
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const at = await pageAt(`page-auto-scroll-${page}`, { clock: 'real' });
      await at.locator(`[data-testid="${button}"]`).click();
      await at.waitForTimeout(80);
      equal(await at.evaluate(read), expected, 'the offsets after one frame');
    },
  })),
  {
    name: 'Auto scroll another pointer\'s press or cancel leaves the bookmark\'s drag to the pointer that started it',
    async run(t) {
      const { tap, boxOf, text, evaluate, equal } = t;
      await tap('page-auto-scroll');
      const mark = await boxOf('bookmark');
      const list = await boxOf('chapters');
      await press(t, mark.x + 10, mark.y + 10);
      await moveTo(t, list.x + 40, list.y + 60);
      await evaluate(`(() => { const el = document.querySelector('[data-testid="bookmark"]'); for (const type of ['pointerdown', 'pointercancel']) el.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: false, pointerId: 7, pointerType: 'touch', button: 0, buttons: type === 'pointerdown' ? 1 : 0 })); })()`);
      await moveTo(t, list.x + 44, list.y + 60);
      const under = await evaluate(`document.elementFromPoint(${list.x + 44}, ${list.y + 60}).closest('[role="listitem"]').dataset.testid`);
      await lift(t, list.x + 44, list.y + 60);
      equal(await text('chapters-value'), `${decodeURIComponent(under.replace('chapter-', ''))} 1`, 'the mouse bookmarked the chapter under it');
    },
  },
  {
    name: 'Auto scroll page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-auto-scroll');
      equal(await findings(), [], 'findings on the chapters page');
      equal(await largestText('the auto scroll page'), [], 'largest text size findings on the chapters page');
    },
  },
  {
    name: 'WebKit: Auto scroll a drag held near the bottom edge scrolls the list',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-auto-scroll', { clock: 'real' });
      const mark = await page.locator('[data-testid="bookmark"]').boundingBox();
      const list = await page.locator('[data-testid="chapters"]').boundingBox();
      await page.mouse.move(mark.x + 10, mark.y + 10);
      await page.mouse.down();
      await page.mouse.move(list.x + 40, list.y + list.height - 6, { steps: 6 });
      await page.waitForTimeout(400);
      const top = await page.locator('[data-testid="chapters"]').evaluate((el) => el.scrollTop);
      await page.mouse.up();
      equal(top > 0, true, `the list scrolled (${top})`);
    },
  },
];
