import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./area-corpus.json', import.meta.url), 'utf8'));
const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: extra.pointerType ?? 'mouse' });
const press = async ({ carrierCall, wait }, x, y, extra = {}) => { await mouse(carrierCall, 'mouseMoved', x, y, extra); await mouse(carrierCall, 'mousePressed', x, y, extra); await wait(20); };
const moveTo = async ({ carrierCall, wait }, x, y, extra = {}) => { await mouse(carrierCall, 'mouseMoved', x, y, { ...extra, held: true }); await wait(20); };
const lift = async ({ carrierCall, wait }, x, y, extra = {}) => { await mouse(carrierCall, 'mouseReleased', x, y, extra); await wait(20); };
const at = (box, fx, fy) => [box.x + 1 + (box.width - 2) * fx, box.y + 1 + (box.height - 2) * fy];
const expected = (box, px, py, rtl = false) => { const fx = Math.min(1, Math.max(0, (px - box.x) / box.width)); const fy = Math.min(1, Math.max(0, 1 - (py - box.y) / box.height)); return `${Math.round(100 * (rtl ? 1 - fx : fx))},${Math.round(100 * fy)}`; };

export default [
  {
    name: 'Area a press jumps the thumb to the point, with y from the bottom, a drag follows the pointer, and one commit comes at the lift, with a slider\'s reasons',
    async run(t) {
      const { tap, boxOf, text, attribute, focusedId, equal } = t;
      await tap('page-area');
      const box = await boxOf('area-mix');
      const [x, y] = at(box, 0.3, 0.2);
      await press(t, x, y);
      equal([await text('area-value'), await focusedId(), await text('area-commits')], [expected(box, x, y), 'area-mix-thumb', ''], 'the press set the point under it, focused the thumb and committed nothing yet');
      equal(await attribute('area-mix-thumb', 'aria-valuetext'), `Warmth ${expected(box, x, y).split(',')[0]}%, Energy ${expected(box, x, y).split(',')[1]}%`, 'the thumb names both axes');
      const [x2, y2] = at(box, 0.75, 0.6);
      await moveTo(t, x2, y2);
      equal(await text('area-value'), expected(box, x2, y2), 'the drag follows the pointer');
      await moveTo(t, x2 + 900, y2 + 900);
      equal(await text('area-value'), '100,0', 'outside the pad the value stops at its ends');
      await lift(t, x2 + 900, y2 + 900);
      equal([await text('area-changes'), await text('area-commits')], ['track-press drag drag', 'drag@100,0'], 'a press, two drags and one commit at the lift');
      const [x3, y3] = at(box, 0.5, 0.5);
      await press(t, x3, y3);
      await lift(t, x3, y3);
      equal(await text('area-commits'), `drag@100,0 track-press@${expected(box, x3, y3)}`, 'a press alone commits as a track press');
    },
  },
  {
    name: 'Area arrows step each axis, Shift ten steps, Page Up and Page Down a tenth of y, Home and End x\'s ends, clamped, each committing once, and a key that changes nothing commits nothing',
    async run(t) {
      const { tap, focus, key, text, equal } = t;
      await tap('page-area');
      await focus('area-mix-thumb');
      await key('area-mix-thumb', 'ArrowRight');
      await key('area-mix-thumb', 'ArrowUp');
      await key('area-mix-thumb', 'ArrowUp');
      equal(await text('area-value'), '51,52', 'arrows step each axis by 1');
      await key('area-mix-thumb', 'Shift+ArrowDown');
      await key('area-mix-thumb', 'PageUp');
      equal(await text('area-value'), '51,52', 'Shift steps ten, Page Up a tenth of the range');
      await key('area-mix-thumb', 'End');
      await key('area-mix-thumb', 'ArrowRight');
      await key('area-mix-thumb', 'Home');
      equal([await text('area-value'), await text('area-commits')], ['0,52', 'step-key@51,50 step-key@51,51 step-key@51,52 step-key@51,42 step-key@51,52 step-key@100,52 step-key@0,52'], 'End and Home go to x\'s ends, and Right at the end commits nothing');
      await key('area-mix-thumb', 'Alt+ArrowUp');
      await key('area-mix-thumb', 'Enter');
      equal(await text('area-value'), '0,52', 'Alt with an arrow and other keys leave the value');
    },
  },
  {
    name: 'Area in right to left x runs from the right edge for a press and for the arrows, and the thumb reads the caller\'s text',
    async run(t) {
      const { tap, boxOf, text, focus, key, attribute, equal } = t;
      await tap('page-area');
      const box = await boxOf('area-color');
      const [x, y] = at(box, 0.25, 0.5);
      await press(t, x, y);
      await lift(t, x, y);
      equal(await text('area-color-value'), expected(box, x, y, true), 'a press near the left edge is near the end of x');
      const thumb = await boxOf('area-color-thumb');
      equal(Math.abs(thumb.x + thumb.width / 2 - x) <= 2, true, 'the thumb sits under the press');
      const was = (await text('area-color-value')).split(',').map(Number);
      await focus('area-color-thumb');
      await key('area-color-thumb', 'ArrowLeft');
      equal(await text('area-color-value'), `${was[0] + 1},${was[1]}`, 'Left steps x up in right to left');
      equal(await attribute('area-color-thumb', 'aria-valuetext'), `${was[0] + 1}% saturation, ${was[1]}% brightness`, 'the caller\'s value text');
    },
  },
  {
    name: 'Area disabled mid-drag stops following the pointer and commits where it was, disabled takes no press or key and leaves the Tab order, and a pad removed mid-drag commits nothing',
    async run(t) {
      const { tap, boxOf, text, attribute, evaluate, key, equal } = t;
      await tap('page-area');
      const box = await boxOf('area-mix');
      const [x, y] = at(box, 0.2, 0.2);
      await press(t, x, y);
      const [x2, y2] = at(box, 0.6, 0.6);
      await moveTo(t, x2, y2);
      await evaluate(`void document.querySelector('[data-testid="area-lock"]').click()`);
      await t.wait(30);
      equal(await text('area-commits'), `drag@${expected(box, x2, y2)}`, 'disabling the pad committed at once where it was');
      const [x3, y3] = at(box, 0.9, 0.9);
      await moveTo(t, x3, y3);
      await lift(t, x3, y3);
      equal([await text('area-value'), await text('area-commits')], [expected(box, x2, y2), `drag@${expected(box, x2, y2)}`], 'moves and the lift after that change and commit nothing');
      await press(t, x3, y3);
      await lift(t, x3, y3);
      await key('area-mix-thumb', 'ArrowUp');
      equal([await text('area-value'), await attribute('area-mix-thumb', 'tabindex'), await attribute('area-mix-thumb', 'aria-disabled')], [expected(box, x2, y2), '-1', 'true'], 'a disabled pad takes no press or key and leaves the Tab order');
      await evaluate(`void document.querySelector('[data-testid="area-lock"]').click()`);
      await t.wait(30);
      await press(t, x, y);
      await moveTo(t, x2, y2);
      await evaluate(`void document.querySelector('[data-testid="area-hide"]').click()`);
      await t.wait(30);
      await lift(t, x2, y2);
      equal(await text('area-commits'), `drag@${expected(box, x2, y2)}`, 'the pad that left the page mid-drag committed nothing');
    },
  },
  {
    name: 'Area a touch and a pen drag the thumb, and the window losing focus ends a drag, committing where it was',
    async run(t) {
      const { tap, boxOf, text, carrierCall, wait, evaluate, equal } = t;
      await tap('page-area');
      const box = await boxOf('area-mix');
      const [x, y] = at(box, 0.1, 0.9);
      const [x2, y2] = at(box, 0.4, 0.4);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      await wait(20);
      await carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x2, y: y2, id: 1 }] });
      await wait(20);
      await carrierCall('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await wait(20);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      equal([await text('area-value'), await text('area-commits')], [expected(box, x2, y2), `drag@${expected(box, x2, y2)}`], 'a touch drags and commits once');
      const after = await boxOf('area-mix');
      const [x3, y3] = at(after, 0.7, 0.3);
      await press(t, x3, y3, { pointerType: 'pen' });
      await evaluate("void window.dispatchEvent(new Event('blur'))");
      await wait(20);
      await moveTo(t, x2, y2, { pointerType: 'pen' });
      equal([await text('area-value'), await text('area-commits')], [expected(after, x3, y3), `drag@${expected(box, x2, y2)} track-press@${expected(after, x3, y3)}`], 'a pen pressed, and the window\'s blur ended its drag with a commit');
    },
  },
  {
    name: 'Area Reset sets the value from code, snapped and clamped, without a commit',
    async run(t) {
      const { tap, text, equal } = t;
      await tap('page-area');
      await tap('area-reset');
      equal([await text('area-value'), await text('area-commits')], ['60,100', ''], 'Reset snapped 60.4 to 60 and clamped 180 to 100');
    },
  },
  {
    name: 'Area a key commits only a change the caller took, and a refused drag leaves the commit\'s reason at the press',
    async run(t) {
      const { tap, focus, key, wait, boxOf, text, equal } = t;
      await tap('page-area');
      await tap('area-cap');
      await focus('area-mix-thumb');
      await key('area-mix-thumb', 'ArrowRight');
      await wait(50);
      equal([await text('area-value'), await text('area-changes'), await text('area-commits')], ['50,50', 'step-key', ''], 'the caller refused 51,50, so no commit came');
      await key('area-mix-thumb', 'ArrowLeft');
      await wait(50);
      equal([await text('area-value'), await text('area-commits')], ['49,50', 'step-key@49,50'], 'a step the caller took commits once');
      const box = await boxOf('area-mix');
      const [x, y] = at(box, 0.25, 0.5);
      await press(t, x, y);
      const [x2] = at(box, 0.75, 0.5);
      await moveTo(t, x2, y);
      await lift(t, x2, y);
      const pressed = (await text('area-commits')).split(' ').at(-1);
      equal([pressed.split('@')[0], pressed.split('@')[1] === await text('area-value')], ['track-press', true], 'a drag the caller refused commits where the press put it, as a track press');
    },
  },
  {
    name: 'Area a drag after the page scrolls puts the thumb under the pointer',
    async run(t) {
      const { tap, boxOf, text, carrierCall, wait, equal } = t;
      await tap('page-area');
      const box = await boxOf('area-mix');
      const [x, y] = at(box, 0.5, 0.5);
      await press(t, x, y);
      await carrierCall('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: 40 });
      await wait(100);
      const now = await boxOf('area-mix');
      equal(box.y - now.y, 40, 'the page scrolled 40 px under the held pointer');
      await moveTo(t, x + 4, y);
      await lift(t, x + 4, y);
      equal(await text('area-value'), expected(now, x + 4, y), 'the thumb is under the pointer on the scrolled pad');
    },
  },
  {
    name: 'Area answers as upstream\'s createArea over every change in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-area-corpus');
      const wrong = [];
      const CHUNK = 100;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="area-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 6).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="area-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row[6]) wrong.push(`${JSON.stringify(row.slice(0, 6))}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(row[6])}`); });
      }
      equal(wrong, [], `changes that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Area page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-area');
      equal(await findings(), [], 'findings on the area page');
      equal(await largestText('the area page'), [], 'largest text size findings on the area page');
    },
  },
  {
    name: 'WebKit: Area a drag on the pad moves the thumb and commits once',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-area');
      const box = await page.locator('[data-testid="area-mix"]').boundingBox();
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width + 50, box.y - 50, { steps: 4 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      equal([await page.locator('[data-testid="area-value"]').textContent(), await page.locator('[data-testid="area-commits"]').textContent()], ['100,100', 'drag@100,100'], 'the value and the commit after the drag');
    },
  },
];
