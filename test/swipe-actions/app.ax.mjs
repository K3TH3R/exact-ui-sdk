import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./swipe-actions-corpus.json', import.meta.url), 'utf8'));
const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: extra.pointerType ?? 'mouse' });
const press = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseMoved', x, y); await mouse(carrierCall, 'mousePressed', x, y); await wait(16); };
const moveTo = async ({ carrierCall, wait }, x, y, ms = 16) => { await mouse(carrierCall, 'mouseMoved', x, y, { held: true }); await wait(ms); };
const lift = async ({ carrierCall, wait }, x, y, ms = 16) => { await mouse(carrierCall, 'mouseReleased', x, y); await wait(ms); };
const slowly = async (t, x, y, to, steps = 4) => { for (let i = 1; i <= steps; i += 1) await moveTo(t, x + (to * i) / steps, y, 80); await t.wait(80); };
const touch = (carrierCall, type, points) => carrierCall('Input.dispatchTouchEvent', { type, touchPoints: points });
const rowAt = async ({ boxOf }, key) => { const b = await boxOf(`mail-${key}-content`); return [b.x + b.width - 30, b.y + b.height / 2]; };
const width = async ({ boxOf }, id) => Math.round((await boxOf(id)).width);
const shift = async ({ boxOf }, key) => { const row = await boxOf(`mail-${key}`); const content = await boxOf(`mail-${key}-content`); return Math.round(content.x - row.x); };
const inert = (evaluate, id) => evaluate(`!!document.querySelector('[data-testid="${id}"]').closest('[inert]')`);

export default [
  {
    name: 'Swipe actions a slow swipe past half the actions opens them, short of half snaps back, and only the open side\'s actions take focus',
    async run(t) {
      const { tap, evaluate, equal } = t;
      await tap('page-swipe');
      const end = await width(t, 'mail-a-end');
      const [x, y] = await rowAt(t, 'a');
      await press(t, x, y);
      await slowly(t, x, y, -(end / 2 - 12));
      await lift(t, x - (end / 2 - 12), y);
      equal(await shift(t, 'a'), 0, 'short of half the row snapped back');
      await press(t, x, y);
      await slowly(t, x, y, -(end / 2 + 16));
      await lift(t, x - (end / 2 + 16), y);
      equal(await shift(t, 'a'), -end, 'past half the end actions stay open, the row moved by their width');
      equal([await inert(evaluate, 'mail-a-end-1'), await inert(evaluate, 'mail-a-start-0'), await inert(evaluate, 'mail-b-end-0')], [false, true, true], 'only the open side\'s actions are not inert');
    },
  },
  {
    name: 'Swipe actions a flick decides whichever way it went, and a flick back closes the open row',
    async run(t) {
      const { tap, equal } = t;
      await tap('page-swipe');
      const end = await width(t, 'mail-a-end');
      const [x, y] = await rowAt(t, 'a');
      await press(t, x, y);
      await moveTo(t, x - 20, y);
      await moveTo(t, x - 50, y);
      await lift(t, x - 50, y, 1);
      equal(await shift(t, 'a'), -end, 'a quick 30 px flick opened the actions though short of half');
      const [x2, y2] = await rowAt(t, 'a');
      await press(t, x2, y2);
      await moveTo(t, x2 + 15, y2);
      await moveTo(t, x2 + 40, y2);
      await lift(t, x2 + 40, y2, 1);
      equal(await shift(t, 'a'), 0, 'a flick back closed them');
    },
  },
  {
    name: 'Swipe actions a long swipe runs the first action once, the row says what letting go will do, and the pinned row neither swipes nor opens from the keys',
    async run(t) {
      const { tap, text, boxOf, focus, key, equal } = t;
      await tap('page-swipe');
      const row = await boxOf('mail-a');
      const [x, y] = await rowAt(t, 'a');
      await press(t, x, y);
      await slowly(t, x, y, -row.width * 0.7);
      equal(await text('mail-a-full'), ' Release to archive', 'past the full swipe the row says what release does');
      await lift(t, x - row.width * 0.7, y);
      equal([await text('swipe-log'), await text('swipe-opened'), await t.evaluate(`!!document.querySelector('[data-testid="mail-a"]')`)], ['Archive:a', '0', false], 'the release archived the message once and opened nothing');
      const [cx, cy] = await rowAt(t, 'c');
      await press(t, cx, cy);
      await slowly(t, cx, cy, -120);
      await lift(t, cx - 120, cy);
      await focus('mail-c-content');
      await key('mail-c-content', 'ArrowLeft');
      equal([await shift(t, 'c'), await text('swipe-log')], [0, 'Archive:a'], 'the pinned row stayed closed');
    },
  },
  {
    name: 'Swipe actions Left and Right open the actions and move through them, back toward the content closes them, and Escape closes them with focus on the row',
    async run(t) {
      const { tap, focus, key, focusedId, text, equal } = t;
      await tap('page-swipe');
      await focus('mail-a-content');
      await key('mail-a-content', 'ArrowLeft');
      equal([await focusedId(), await shift(t, 'a') < 0], ['mail-a-end-0', true], 'Left opened the end actions and focused Flag');
      await key('mail-a-end-0', 'ArrowRight');
      await key('mail-a-end-1', 'ArrowRight');
      equal(await focusedId(), 'mail-a-end-1', 'Right moved to Archive and stays there at the last');
      await key('mail-a-end-1', 'ArrowLeft');
      await key('mail-a-end-0', 'ArrowLeft');
      equal([await focusedId(), await shift(t, 'a')], ['mail-a-content', 0], 'Left from the first action closed them, focus back on the row');
      await key('mail-a-content', 'ArrowRight');
      equal(await focusedId(), 'mail-a-start-0', 'Right opened the start actions');
      await key('mail-a-start-0', 'Escape');
      equal([await focusedId(), await shift(t, 'a')], ['mail-a-content', 0], 'Escape closed them with focus on the row');
      await key('mail-a-content', 'ArrowLeft');
      await key('mail-a-end-0', 'Enter');
      equal([await text('swipe-log'), await focusedId(), await shift(t, 'a')], ['Flag:a', 'mail-a-content', 0], 'Enter ran Flag once and closed the row');
    },
  },
  {
    name: 'Swipe actions a press on another row closes the open one, a tap on the open row closes it without opening it, and a plain tap opens a message once',
    async run(t) {
      const { tap, focus, key, text, equal } = t;
      await tap('page-swipe');
      await focus('mail-a-content');
      await key('mail-a-content', 'ArrowLeft');
      const [bx, by] = await rowAt(t, 'b');
      await press(t, bx, by);
      await lift(t, bx, by);
      equal([await shift(t, 'a'), await text('swipe-opened')], [0, '1'], 'the press on another row closed the open one, and its tap opened that message');
      await focus('mail-a-content');
      await key('mail-a-content', 'ArrowLeft');
      const visible = await t.boxOf('mail-a');
      await press(t, visible.x + 20, visible.y + visible.height / 2);
      await lift(t, visible.x + 20, visible.y + visible.height / 2);
      equal([await shift(t, 'a'), await text('swipe-opened')], [0, '1'], 'a tap on the open row closed it and opened nothing');
    },
  },
  {
    name: 'Swipe actions a touch swipes a row, a vertical drag never swipes, and a second finger on another row leaves the swipe to the first',
    async run(t) {
      const { tap, carrierCall, wait, equal } = t;
      await tap('page-swipe');
      const end = await width(t, 'mail-a-end');
      const [x, y] = await rowAt(t, 'a');
      const [bx, by] = await rowAt(t, 'b');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
      await touch(carrierCall, 'touchStart', [{ x, y, id: 1 }]);
      await wait(80);
      await touch(carrierCall, 'touchMove', [{ x: x - 40, y, id: 1 }]);
      await wait(80);
      await touch(carrierCall, 'touchStart', [{ x: x - 40, y, id: 1 }, { x: bx, y: by, id: 2 }]);
      await wait(80);
      await touch(carrierCall, 'touchMove', [{ x: x - end / 2 - 20, y, id: 1 }, { x: bx - 150, y: by, id: 2 }]);
      await wait(80);
      await touch(carrierCall, 'touchEnd', [{ x: bx - 150, y: by, id: 2 }]);
      await wait(80);
      await touch(carrierCall, 'touchEnd', [{ x: x - end / 2 - 20, y, id: 1 }]);
      await wait(30);
      equal([await shift(t, 'a'), await shift(t, 'b')], [-end, 0], 'the first finger opened row a; the second finger left row b');
      const [ox, oy] = [(await t.boxOf('mail-a')).x + 30, y];
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
      await touch(carrierCall, 'touchStart', [{ x: ox, y: oy, id: 1 }]);
      await wait(80);
      await touch(carrierCall, 'touchMove', [{ x: ox + 30, y: oy, id: 1 }]);
      await wait(80);
      await touch(carrierCall, 'touchStart', [{ x: ox + 30, y: oy, id: 1 }, { x: bx, y: by, id: 2 }]);
      await wait(80);
      equal(await shift(t, 'a'), -end + 30, 'a second finger on another row left the open row where the first finger had swiped it');
      await touch(carrierCall, 'touchEnd', [{ x: bx, y: by, id: 2 }]);
      await wait(80);
      await touch(carrierCall, 'touchEnd', [{ x: ox + 30, y: oy, id: 1 }]);
      await wait(30);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      const [x2, y2] = await rowAt(t, 'b');
      await press(t, x2, y2);
      await moveTo(t, x2 - 4, y2 + 30, 80);
      await moveTo(t, x2 - 90, y2 + 40, 80);
      await lift(t, x2 - 90, y2 + 40, 80);
      equal(await shift(t, 'b'), 0, 'a drag that went down first is a scroll, never a swipe');
    },
  },
  {
    name: 'Swipe actions in right to left the start actions sit on the right and a swipe toward the end of the row shows them',
    async run(t) {
      const { tap, boxOf, equal } = t;
      await tap('page-swipe');
      const row = await boxOf('mail-r');
      const start = await boxOf('mail-r-start');
      equal(Math.round(start.x + start.width), Math.round(row.x + row.width), 'the start actions sit at the right edge');
      const [x, y] = [row.x + row.width / 2, row.y + row.height / 2];
      await press(t, x, y);
      await slowly(t, x, y, -(start.width / 2 + 16));
      await lift(t, x - (start.width / 2 + 16), y);
      equal(await shift(t, 'r'), -Math.round(start.width), 'a swipe to the left opened the start actions');
    },
  },
  {
    name: 'Swipe actions the window losing focus mid-swipe settles the row by how far it went, as a release with no speed',
    async run(t) {
      const { tap, evaluate, equal } = t;
      await tap('page-swipe');
      const end = await width(t, 'mail-a-end');
      const [x, y] = await rowAt(t, 'a');
      await press(t, x, y);
      await slowly(t, x, y, -30);
      await evaluate("void window.dispatchEvent(new Event('blur'))");
      await t.wait(20);
      await lift(t, x - 30, y);
      equal(await shift(t, 'a'), 0, 'short of half the cancelled swipe snapped back');
      await press(t, x, y);
      await moveTo(t, x - 10, y);
      await moveTo(t, x - end / 2 - 20, y);
      await evaluate("void window.dispatchEvent(new Event('blur'))");
      await t.wait(20);
      await lift(t, x - end / 2 - 20, y);
      equal(await shift(t, 'a'), -end, 'past half the cancelled swipe stayed open, whatever its speed');
    },
  },
  {
    name: 'Swipe actions a row the caller removes mid-swipe ends its swipe, so the next row swipes',
    async run(t) {
      const { tap, evaluate, wait, text, equal } = t;
      await tap('page-swipe');
      let [x, y] = await rowAt(t, 'a');
      await press(t, x, y);
      await moveTo(t, x - 30, y);
      await evaluate(`document.querySelector('[data-testid="swipe-remove"]').click()`);
      await wait(40);
      await lift(t, x - 30, y);
      [x, y] = await rowAt(t, 'b');
      await press(t, x, y);
      await slowly(t, x, y, -110);
      await lift(t, x - 110, y);
      equal([(await shift(t, 'b')) < 0, await text('swipe-log')], [true, ''], 'the next row swiped open and nothing ran');
    },
  },
  {
    name: 'Swipe actions the content carries its offset and swipe state for a style to read, and each side of actions names its side',
    async run(t) {
      const { tap, evaluate, equal } = t;
      await tap('page-swipe');
      const state = () => evaluate(`((e) => [e.getAttribute('data-swipe'), e.getAttribute('data-swiping'), e.getAttribute('data-full'), getComputedStyle(e).getPropertyValue('--swipe-x').trim()])(document.querySelector('[data-testid="mail-a-content"]'))`);
      equal(await state(), [null, null, null, '0px'], 'at rest the row shows no side and moves nothing');
      equal(await evaluate(`['start', 'end'].map((side) => document.querySelector('[data-testid="mail-a-' + side + '"]').getAttribute('data-side'))`), ['start', 'end'], 'each side of actions names its side');
      const [x, y] = await rowAt(t, 'a');
      await press(t, x, y);
      await moveTo(t, x - 30, y);
      equal(await state(), ['end', '', null, '-30px'], 'while swiping the row shows its end side and moves 30 px');
      await moveTo(t, x - 300, y);
      equal((await state())[2], '', 'past the full-swipe point data-full is set');
      await moveTo(t, x - 60, y);
      equal((await state())[2], null, 'back short of it data-full is gone');
      await lift(t, x - 60, y);
      const after = await state();
      equal([after[1], after[2]], [null, null], 'after the release nothing is swiping');
    },
  },
  {
    name: 'Swipe actions a row pinned mid-swipe neither runs its full swipe nor opens at the release',
    async run(t) {
      const { tap, evaluate, wait, text, equal } = t;
      await tap('page-swipe');
      const [x, y] = await rowAt(t, 'a');
      await press(t, x, y);
      await slowly(t, x, y, -300);
      await evaluate(`document.querySelector('[data-testid="swipe-pin"]').click()`);
      await wait(40);
      await lift(t, x - 300, y);
      await wait(40);
      equal(await text('swipe-log'), '', 'no archive ran at the release');
      equal(await shift(t, 'a'), 0, 'the row settled closed');
      await evaluate(`document.querySelector('[data-testid="swipe-pin"]').click()`);
      await wait(40);
      await press(t, x, y);
      await slowly(t, x, y, -100);
      await evaluate(`document.querySelector('[data-testid="swipe-pin"]').click()`);
      await wait(40);
      await lift(t, x - 100, y);
      await wait(40);
      equal([await text('swipe-log'), await shift(t, 'a')], ['', 0], 'a slow swipe past half on a row pinned before the release stays closed');
    },
  },
  {
    name: 'Swipe actions answer as upstream\'s createSwipeActions over every swipe and key in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-swipe-corpus');
      const wrong = [];
      const CHUNK = 100;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="swipe-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 8).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="swipe-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row[8]) wrong.push(`${JSON.stringify(row.slice(0, 8))}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(row[8])}`); });
      }
      equal(wrong, [], `swipes that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Swipe actions page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-swipe');
      equal(await findings(), [], 'findings on the swipe page');
      equal(await largestText('the swipe page'), [], 'largest text size findings on the swipe page');
    },
  },
  {
    name: 'WebKit: Swipe actions a slow mouse swipe past half the actions opens them',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-swipe');
      const row = await page.locator('[data-testid="mail-a"]').boundingBox();
      const end = await page.locator('[data-testid="mail-a-end"]').boundingBox();
      const content = page.locator('[data-testid="mail-a-content"]');
      const x = row.x + row.width - 30;
      const y = row.y + row.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      for (let i = 1; i <= 4; i += 1) { await page.mouse.move(x - ((end.width / 2 + 16) * i) / 4, y); await page.waitForTimeout(80); }
      await page.waitForTimeout(80);
      await page.mouse.up();
      await page.waitForTimeout(150);
      const box = await content.boundingBox();
      equal(Math.round(box.x - row.x), -Math.round(end.width), 'the row moved by the end actions\' width');
    },
  },
];
