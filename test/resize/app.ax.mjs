import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./resize-corpus.json', import.meta.url), 'utf8'));
const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: extra.pointerType ?? 'mouse', modifiers: extra.modifiers ?? 0 });
const press = async ({ carrierCall, wait }, x, y, extra = {}) => { await mouse(carrierCall, 'mouseMoved', x, y, extra); await mouse(carrierCall, 'mousePressed', x, y, extra); await wait(20); };
const moveTo = async ({ carrierCall, wait }, x, y, extra = {}) => { await mouse(carrierCall, 'mouseMoved', x, y, { ...extra, held: true }); await wait(20); };
const lift = async ({ carrierCall, wait }, x, y, extra = {}) => { await mouse(carrierCall, 'mouseReleased', x, y, extra); await wait(20); };
const drag = async (t, from, to, extra = {}) => { await press(t, from[0], from[1], extra); await moveTo(t, from[0] + 2, from[1], extra); await moveTo(t, to[0], to[1], extra); await lift(t, to[0], to[1], extra); };
const touch = (carrierCall, type, points) => carrierCall('Input.dispatchTouchEvent', { type, touchPoints: points });
const rawKey = async ({ carrierCall, wait }, key, code) => { for (const type of ['rawKeyDown', 'keyUp']) await carrierCall('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); await wait(30); };
const centre = async ({ boxOf }, id) => { const b = await boxOf(id); return [b.x + b.width / 2, b.y + b.height / 2]; };
const heard = async ({ evaluate, wait }) => { await wait(150); return evaluate(`document.querySelector('[data-testid="resize-announcements-assertive"]')?.textContent ?? ''`); };
const sizeOf = (text) => { const [, w, h] = /(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)/.exec(text); return [Number(w), Number(h)]; };

export default [
  {
    name: 'Resize a handle dragged past the threshold resizes the frame as it goes, asks once at the lift on the 4 px grid, and says the new size',
    async run(t) {
      const { tap, text, boxOf, attribute, equal } = t;
      await tap('page-resize');
      const [x, y] = await centre(t, 'frame-Frame-se');
      await press(t, x, y);
      await moveTo(t, x + 2, y + 1);
      equal(Math.round((await boxOf('frame-Frame')).width), 128, 'a move under the threshold leaves the frame');
      await moveTo(t, x + 60, y + 10);
      equal([Math.round((await boxOf('frame-Frame')).width), await attribute('frame-Frame', 'aria-label')], [188, 'Frame, 188 by 82'], 'past the threshold the frame follows the handle and names its size');
      equal(await text('resize-changes'), '0 ', 'nothing asked for while the pointer is down');
      await lift(t, x + 60, y + 10);
      equal([await text('resize-crop'), await text('resize-changes')], ['Frame 100,60 188x84', '1 drag'], 'one change at the lift, on the grid');
      equal(await heard(t), 'Frame resized to 188 by 84.', 'the new size is announced');
    },
  },
  {
    name: 'Resize dragging the frame moves it within its bounds, and Escape puts a drag back wherever focus is without reaching the page',
    async run(t) {
      const { tap, text, boxOf, focusedId, equal } = t;
      await tap('page-resize');
      const [x, y] = await centre(t, 'frame-Frame');
      await drag(t, [x, y], [x + 30, y - 20]);
      equal(await text('resize-crop'), 'Frame 132,40 128x72', 'the frame moved, on the grid');
      equal(await heard(t), 'Frame moved to 132, 40.', 'the move is announced');
      const [x2, y2] = await centre(t, 'frame-Frame');
      await drag(t, [x2, y2], [x2 + 400, y2 + 400]);
      equal(await text('resize-crop'), 'Frame 192,128 128x72', 'a move past the bounds stops at their edge');
      const start = await boxOf('frame-Frame');
      const [x3, y3] = await centre(t, 'frame-Frame-n');
      await press(t, x3, y3);
      await moveTo(t, x3, y3 - 40);
      await rawKey(t, 'Tab', 9);
      equal(await focusedId() === 'frame-Frame-n', false, 'Tab moved focus off the handle mid-drag');
      await rawKey(t, 'Escape', 27);
      equal(Math.round((await boxOf('frame-Frame')).height), Math.round(start.height), 'Escape put the frame back');
      await lift(t, x3, y3 - 60);
      equal([await text('resize-crop'), await text('resize-changes'), await text('resize-escapes')], ['Frame 192,128 128x72', '2 drag drag', '0'], 'the release asks for nothing, and the page did not hear the Escape');
    },
  },
  {
    name: 'Resize arrows on a focused handle move its edges a step, Shift ten steps, within the minimum size, an edge handle along its own axis, and the frame itself moves with the arrows',
    async run(t) {
      const { tap, focus, key, text, equal } = t;
      await tap('page-resize');
      await focus('frame-Frame-se');
      await key('frame-Frame-se', 'ArrowRight');
      equal(await text('resize-crop'), 'Frame 100,60 132x72', 'Right on the bottom right handle widens the frame a step, and the frame itself does not move');
      await key('frame-Frame-s', 'Shift+ArrowDown');
      equal(await text('resize-crop'), 'Frame 100,60 132x112', 'Shift with Down on the bottom handle moves it ten steps');
      await key('frame-Frame-s', 'ArrowLeft');
      for (let i = 0; i < 3; i += 1) await key('frame-Frame-w', 'Shift+ArrowRight');
      equal(await text('resize-crop'), 'Frame 172,60 60x112', 'the left handle shrinks the frame from its side down to the minimum width');
      await key('frame-Frame', 'ArrowLeft');
      equal([await text('resize-crop'), await text('resize-changes')], ['Frame 168,60 60x112', '5 resize-key resize-key resize-key resize-key resize-key'], 'the frame moves with Left; a key across an edge handle and one past the minimum ask nothing');
      equal(await heard(t), 'Frame moved to 168, 60.', 'the move from the keyboard is announced');
    },
  },
  {
    name: 'Resize Shift on a corner drag keeps the frame\'s ratio, and with 16:9 kept an edge grows about the middle within the size limits',
    async run(t) {
      const { tap, text, boxOf, equal } = t;
      await tap('page-resize');
      const [x, y] = await centre(t, 'frame-Frame-se');
      await drag(t, [x, y], [x + 40, y], { modifiers: 8 });
      equal(await text('resize-crop'), 'Frame 100,60 168x96', 'Shift held the 128 by 72 frame\'s ratio as it widened');
      await tap('resize-lock');
      const before = await boxOf('frame-Frame');
      const [sx, sy] = await centre(t, 'frame-Frame-s');
      await drag(t, [sx, sy], [sx, sy + 30]);
      const after = await boxOf('frame-Frame');
      const [w, h] = sizeOf(await text('resize-crop'));
      equal([Math.abs(w / h - 16 / 9) < 0.05, Math.abs((after.x + after.width / 2) - (before.x + before.width / 2)) <= 2, h > 96], [true, true, true], 'the bottom handle grew the frame at 16:9 about its middle');
      const [ex, ey] = await centre(t, 'frame-Frame-se');
      await drag(t, [ex, ey], [ex + 300, ey + 300]);
      const [w2, h2] = sizeOf(await text('resize-crop'));
      equal([w2 <= 256, h2 <= 144, Math.abs(w2 / h2 - 16 / 9) < 0.05], [true, true, true], 'the corner stops at the largest 16:9 size');
    },
  },
  {
    name: 'Resize a touch and a pen resize and move windows on the scaled desktop, a second finger on another window leaves both to the first, and the locked window takes no press or key',
    async run(t) {
      const { tap, text, carrierCall, wait, focus, key, equal } = t;
      await tap('page-resize');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
      await wait(40);
      const [mx, my] = await centre(t, 'frame-Mail-se');
      const [cx, cy] = await centre(t, 'frame-Clock');
      await touch(carrierCall, 'touchStart', [{ x: mx, y: my, id: 1 }]);
      await wait(20);
      await touch(carrierCall, 'touchMove', [{ x: mx + 15, y: my, id: 1 }]);
      await wait(20);
      await touch(carrierCall, 'touchStart', [{ x: mx + 15, y: my, id: 1 }, { x: cx, y: cy, id: 2 }]);
      await wait(20);
      await touch(carrierCall, 'touchMove', [{ x: mx + 30, y: my, id: 1 }, { x: cx + 30, y: cy + 30, id: 2 }]);
      await wait(20);
      await touch(carrierCall, 'touchEnd', [{ x: cx + 30, y: cy + 30, id: 2 }]);
      await wait(20);
      await touch(carrierCall, 'touchEnd', [{ x: mx + 30, y: my, id: 1 }]);
      await wait(20);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      equal([await text('resize-windows'), await text('resize-changes')], ['Mail 20,20 200x100; Notes 200,100 100x80; Clock 210,10 80x60', '1 drag'], 'the first finger widened Mail by 30 px on screen, 40 desktop units, and the second moved nothing');
      const [px, py] = await centre(t, 'frame-Clock');
      await drag(t, [px, py], [px - 15, py + 30], { pointerType: 'pen' });
      equal(await text('resize-windows'), 'Mail 20,20 200x100; Notes 200,100 100x80; Clock 190,50 80x60', 'a pen moved Clock 20 and 40 units');
      const [nx, ny] = await centre(t, 'frame-Notes');
      await drag(t, [nx, ny], [nx - 40, ny - 40]);
      await focus('frame-Notes-se');
      await key('frame-Notes-se', 'ArrowRight');
      equal([await text('resize-windows'), await text('resize-changes')], ['Mail 20,20 200x100; Notes 200,100 100x80; Clock 190,50 80x60', '2 drag drag'], 'the locked Notes took neither the drag nor the key');
    },
  },
  {
    name: 'Resize Grow and Maximize change a window from code and say so',
    async run(t) {
      const { tap, text, equal } = t;
      await tap('page-resize');
      await tap('resize-grow');
      equal(await text('resize-windows'), 'Mail 20,20 200x140; Notes 200,100 100x80; Clock 210,10 80x60', 'Grow enlarged Mail from its bottom right corner');
      equal(await heard(t), 'Mail resized to 200 by 140.', 'the change is announced');
      await tap('resize-maximize');
      equal([await text('resize-windows'), await text('resize-changes')], ['Mail 0,0 320x200; Notes 200,100 100x80; Clock 210,10 80x60', '2 imperative imperative'], 'Maximize set Mail\'s box');
    },
  },
  {
    name: 'Resize a caller that refuses keeps the frame where it was and says nothing, and the window losing focus or the pointer leaving the window ends a drag with no change',
    async run(t) {
      const { tap, text, boxOf, evaluate, key, equal } = t;
      await tap('page-resize');
      await tap('resize-refuse');
      const [x, y] = await centre(t, 'frame-Frame-e');
      await drag(t, [x, y], [x + 40, y]);
      equal([await text('resize-crop'), await text('resize-changes'), Math.round((await boxOf('frame-Frame')).width)], ['Frame 100,60 128x72', '1 drag', 128], 'the drop asked once and the refused frame shows its old size');
      await key('frame-Frame-e', 'ArrowRight');
      equal([await text('resize-changes'), await heard(t), await text('resize-says')], ['2 drag resize-key', '', '0'], 'a refused drop and a refused key say nothing');
      await tap('resize-refuse');
      for (const end of ['blur', 'leave']) {
        const [ex, ey] = await centre(t, 'frame-Frame-e');
        await press(t, ex, ey);
        await moveTo(t, ex + 40, ey);
        equal(Math.round((await boxOf('frame-Frame')).width), 168, `the frame follows the drag before the ${end}`);
        if (end === 'blur') await evaluate("void window.dispatchEvent(new Event('blur'))");
        else await evaluate(`void document.querySelector('[data-testid="frame-Frame-e"]').dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerId: 1, pointerType: 'mouse', relatedTarget: null, button: -1, buttons: 1, clientX: ${ex + 40}, clientY: ${ey} }))`);
        await t.wait(20);
        await lift(t, ex + 60, ey);
        equal([Math.round((await boxOf('frame-Frame')).width), await text('resize-changes')], [128, '2 drag resize-key'], `the ${end} ended the drag with no change`);
      }
      const [ax, ay] = await centre(t, 'frame-Frame-e');
      await drag(t, [ax, ay], [ax + 40, ay]);
      equal([await text('resize-crop'), await heard(t), await text('resize-says')], ['Frame 100,60 168x72', 'Frame resized to 168 by 72.', '1'], 'an accepted drop says its size once');
    },
  },
  {
    name: 'Resize a finger on a box the caller removes lets the next finger drag another box',
    async run(t) {
      const { tap, evaluate, wait, text, carrierCall, equal } = t;
      await tap('page-resize');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
      await wait(40);
      const finger = async (type, points) => { await touch(carrierCall, type, points); await wait(40); };
      let [x, y] = await centre(t, 'frame-Mail');
      await finger('touchStart', [{ x, y, id: 1 }]);
      await finger('touchMove', [{ x: x + 12, y, id: 1 }]);
      await evaluate(`document.querySelector('[data-testid="resize-close"]').click()`);
      await wait(30);
      await finger('touchEnd', []);
      [x, y] = await centre(t, 'frame-Clock');
      await finger('touchStart', [{ x, y, id: 2 }]);
      await finger('touchMove', [{ x: x + 15, y, id: 2 }]);
      await finger('touchEnd', []);
      equal(await text('resize-changes'), '1 drag', 'the second finger moved Clock once');
    },
  },
  {
    name: 'Resize says the size the caller stored, once, when it differs from the one asked for',
    async run(t) {
      const { tap, key, text, equal } = t;
      await tap('page-resize');
      await tap('resize-snap');
      await key('frame-Frame-e', 'ArrowRight');
      equal([await text('resize-crop'), await heard(t), await text('resize-says')], ['Frame 100,60 130x72', 'Frame resized to 130 by 72.', '1'], 'the caller snapped 132 to 130 and that is what was said, once');
    },
  },
  {
    name: 'Resize an idle handle lets Escape and keys it does not act on reach the page, and keeps the arrows its box would take',
    async run(t) {
      const { tap, focus, text, equal } = t;
      await tap('page-resize');
      await focus('frame-Frame-e');
      await rawKey(t, 'Escape', 27);
      equal(await text('resize-escapes'), '1', 'Escape on an idle handle reached the page');
      await rawKey(t, 'ArrowUp', 38);
      equal(await text('resize-crop'), 'Frame 100,60 128x72', 'ArrowUp on the right handle moved neither the edge nor the frame');
      await rawKey(t, 'ArrowRight', 39);
      equal(await text('resize-crop'), 'Frame 100,60 132x72', 'ArrowRight moved the right edge');
    },
  },
  {
    name: 'Resize a dragged box carries its draft as custom properties, and each handle names itself',
    async run(t) {
      const { tap, evaluate, attribute, equal } = t;
      await tap('page-resize');
      equal(await evaluate(`[...document.querySelectorAll('[data-testid^="frame-Frame-"]')].map((e) => e.getAttribute('data-resize-handle'))`), ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'], 'every handle carries its handle word');
      const vars = (id) => evaluate(`['x', 'y', 'width', 'height'].map((k) => getComputedStyle(document.querySelector('[data-testid="${id}"]')).getPropertyValue('--resize-' + k).trim())`);
      equal(await vars('frame-Frame'), ['', '', '', ''], 'at rest no custom properties');
      const [x, y] = await centre(t, 'frame-Frame-e');
      await press(t, x, y);
      await moveTo(t, x + 24, y);
      equal([await vars('frame-Frame'), await vars('frame-Mail')], [['100px', '60px', '152px', '72px'], ['', '', '', '']], 'during the resize the dragged box alone carries its draft');
      await lift(t, x + 24, y);
      equal(await vars('frame-Frame'), ['', '', '', ''], 'after the drop they are gone');
      equal(await attribute('frame-Frame-e', 'data-resize-handle'), 'e', 'the right handle still names itself');
    },
  },
  {
    name: 'Resize answers as upstream\'s createResize over every resize in the recorded corpus, and each handle has upstream\'s cursor',
    async run({ tap, evaluate, text, equal }) {
      await tap('page-resize-corpus');
      equal(await text('resize-cursors'), CORPUS.cursors, 'the cursors of the handles');
      const wrong = [];
      const CHUNK = 100;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="resize-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 7).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="resize-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row[7]) wrong.push(`${JSON.stringify(row.slice(0, 7))}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(row[7])}`); });
      }
      equal(wrong, [], `resizes that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Resize page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-resize');
      equal(await findings(), [], 'findings on the resize page');
      equal(await largestText('the resize page'), [], 'largest text size findings on the resize page');
    },
  },
  {
    name: 'WebKit: Resize a handle dragged with the mouse resizes the frame once',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-resize');
      const box = await page.locator('[data-testid="frame-Frame-se"]').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 10, { steps: 4 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      equal([await page.locator('[data-testid="resize-crop"]').textContent(), await page.locator('[data-testid="resize-changes"]').textContent()], ['Frame 100,60 188x84', '1 drag'], 'the size and the changes after the drag');
    },
  },
];
