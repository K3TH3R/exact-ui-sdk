import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./move-corpus.json', import.meta.url), 'utf8'));
const BITS = { Alt: 1, Control: 2, Meta: 4, Shift: 8 };
const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: extra.pointerType ?? 'mouse', modifiers: extra.modifiers ?? 0 });
const press = async ({ carrierCall, wait }, x, y, extra = {}) => { await mouse(carrierCall, 'mouseMoved', x, y, extra); await mouse(carrierCall, 'mousePressed', x, y, extra); await wait(20); };
const moveTo = async ({ carrierCall, wait }, x, y, extra = {}) => { await mouse(carrierCall, 'mouseMoved', x, y, { ...extra, held: true }); await wait(20); };
const lift = async ({ carrierCall, wait }, x, y, extra = {}) => { await mouse(carrierCall, 'mouseReleased', x, y, extra); await wait(20); };
const click = async (t, x, y, extra = {}) => { await press(t, x, y, extra); await lift(t, x, y, extra); };
const touch = (carrierCall, type, points) => carrierCall('Input.dispatchTouchEvent', { type, touchPoints: points });
const rawKey = async ({ carrierCall, wait }, key, code) => { for (const type of ['rawKeyDown', 'keyUp']) await carrierCall('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); await wait(30); };
const centre = async ({ boxOf }, key) => { const b = await boxOf(`sticker-${key}`); return [b.x + b.width / 2, b.y + b.height / 2]; };
const heard = async ({ evaluate, wait }) => { await wait(150); return evaluate(`document.querySelector('[data-testid="move-announcements-assertive"]')?.textContent ?? ''`); };

export default [
  {
    name: 'Move a sticker dragged past the threshold follows the pointer and lands on the grid once, when it lifts, and says where',
    async run(t) {
      const { tap, boxOf, text, equal } = t;
      await tap('page-move');
      const start = await boxOf('sticker-Cactus');
      const [x, y] = await centre(t, 'Cactus');
      await press(t, x, y);
      await moveTo(t, x + 2, y + 1);
      equal((await boxOf('sticker-Cactus')).x, start.x, 'a move of 2 px, below the threshold, leaves the sticker');
      await moveTo(t, x + 41, y + 23);
      const moving = await boxOf('sticker-Cactus');
      equal([moving.x - start.x, moving.y - start.y], [41, 23], 'past the threshold the sticker follows the pointer from the press');
      equal(await text('move-changes'), '0 ', 'nothing asked for while the pointer is down');
      await lift(t, x + 41, y + 23);
      equal(await text('move-points'), 'Cactus 64,52; Lemon 108,96; Rocket 192,20; Anchor 240,120', 'the drop lands on the 4 px grid');
      equal(await text('move-changes'), '1 drag', 'one change, a drag');
      equal(await heard(t), 'Cactus moved to 64, 52.', 'the new place is announced');
      const [x2, y2] = await centre(t, 'Cactus');
      await click(t, x2, y2);
      equal(await text('move-changes'), '1 drag', 'a click asks for nothing');
      await press(t, x2, y2);
      await moveTo(t, x2 + 600, y2 + 600);
      await lift(t, x2 + 600, y2 + 600);
      equal(await text('move-points'), 'Cactus 272,152; Lemon 108,96; Rocket 192,20; Anchor 240,120', 'a drop past the bounds lands at their edge');
    },
  },
  {
    name: 'Move Escape puts a dragged sticker back wherever focus is, the page around does not hear it, and its release presses nothing',
    async run(t) {
      const { tap, boxOf, text, focusedId, equal } = t;
      await tap('page-move');
      const start = await boxOf('sticker-Lemon');
      const [x, y] = await centre(t, 'Lemon');
      await press(t, x, y);
      await moveTo(t, x + 30, y + 30);
      await rawKey(t, 'Tab', 9);
      equal(await focusedId() === 'sticker-Lemon', false, 'Tab moved focus off the sticker mid-drag');
      await rawKey(t, 'Escape', 27);
      equal((await boxOf('sticker-Lemon')).x, start.x, 'Escape put the sticker back');
      const picks = await text('move-selected');
      await moveTo(t, x, y);
      await lift(t, x, y);
      equal([await text('move-changes'), await text('move-escapes'), await text('move-selected')], ['0 ', '0', picks], 'the release asks for nothing, presses nothing, and the page did not hear the Escape');
      await rawKey(t, 'Escape', 27);
      equal(await text('move-escapes'), '1', 'an Escape with no drag reaches the page');
    },
  },
  {
    name: 'Move the window losing focus or the pointer leaving the window ends a drag as cancelled, with no change',
    async run(t) {
      const { tap, boxOf, text, evaluate, equal } = t;
      await tap('page-move');
      for (const end of ['blur', 'leave']) {
        const start = await boxOf('sticker-Rocket');
        const [x, y] = await centre(t, 'Rocket');
        await press(t, x, y);
        await moveTo(t, x - 50, y + 20);
        equal((await boxOf('sticker-Rocket')).x, start.x - 50, `the sticker follows the drag before the ${end}`);
        if (end === 'blur') await evaluate("void window.dispatchEvent(new Event('blur'))");
        else await evaluate(`void document.querySelector('[data-testid="sticker-Rocket"]').dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerId: 1, pointerType: 'mouse', relatedTarget: null, button: -1, buttons: 1, clientX: ${x - 50}, clientY: ${y + 20} }))`);
        await t.wait(20);
        equal((await boxOf('sticker-Rocket')).x, start.x, `the ${end} put the sticker back`);
        await moveTo(t, x - 80, y);
        await lift(t, x - 80, y);
        equal(await text('move-changes'), '0 ', `nothing changes after the ${end}`);
      }
    },
  },
  {
    name: 'Move Alt with an arrow nudges the focused sticker a step, Shift ten steps, each in one change, and the pinned sticker and plain arrows stay put',
    async run(t) {
      const { tap, focus, key, text, equal } = t;
      await tap('page-move');
      await focus('sticker-Lemon');
      await key('sticker-Lemon', 'Alt+ArrowRight');
      equal(await text('move-points'), 'Cactus 24,28; Lemon 112,96; Rocket 192,20; Anchor 240,120', 'Alt with Right moves it one 4 px step');
      equal(await heard(t), 'Lemon moved to 112, 96.', 'the nudge is announced');
      await key('sticker-Lemon', 'Alt+Shift+ArrowDown');
      equal(await text('move-points'), 'Cactus 24,28; Lemon 112,136; Rocket 192,20; Anchor 240,120', 'Shift moves ten steps');
      await key('sticker-Lemon', 'Alt+Shift+ArrowDown');
      equal(await text('move-points'), 'Cactus 24,28; Lemon 112,152; Rocket 192,20; Anchor 240,120', 'the bounds stop it');
      await key('sticker-Lemon', 'ArrowLeft');
      await key('sticker-Lemon', 'Control+ArrowLeft');
      await focus('sticker-Anchor');
      await key('sticker-Anchor', 'Alt+ArrowLeft');
      equal([await text('move-points'), await text('move-changes')], ['Cactus 24,28; Lemon 112,152; Rocket 192,20; Anchor 240,120', '3 move-key move-key move-key'], 'plain and Control arrows and the pinned sticker change nothing; three nudges asked three times');
      await key('sticker-Anchor', ' ');
      equal(await text('move-selected'), 'Anchor 1', 'Space selects the focused sticker');
    },
  },
  {
    name: 'Move a selected sticker drags the selection with it, the pinned one stays, and the release presses nothing',
    async run(t) {
      const { tap, text, boxOf, equal } = t;
      await tap('page-move');
      const [cx, cy] = await centre(t, 'Cactus');
      await click(t, cx, cy);
      const [rx, ry] = await centre(t, 'Rocket');
      await click(t, rx, ry, { modifiers: BITS.Shift });
      const [ax, ay] = await centre(t, 'Anchor');
      await click(t, ax, ay, { modifiers: BITS.Shift });
      equal(await text('move-selected'), 'Cactus,Rocket,Anchor 3', 'a click selects, Shift with a click adds');
      const anchor = await boxOf('sticker-Anchor');
      await press(t, rx, ry);
      await moveTo(t, rx + 20, ry + 40);
      const cactus = await boxOf('sticker-Cactus');
      equal([Math.round(cactus.x - (cx - 24)), (await boxOf('sticker-Anchor')).x - anchor.x], [20, 0], 'the selection follows the drag and the pinned sticker stays');
      await lift(t, rx + 20, ry + 40);
      equal(await text('move-points'), 'Cactus 44,68; Lemon 108,96; Rocket 212,60; Anchor 240,120', 'one drop moves every selected sticker that is not pinned');
      equal([await text('move-changes'), await text('move-selected')], ['1 drag', 'Cactus,Rocket,Anchor 3'], 'one change, and the release kept the selection');
      equal(await heard(t), '2 items moved to 44, 68.', 'the drop of two is announced');
      const [lx, ly] = await centre(t, 'Lemon');
      await press(t, lx, ly);
      await moveTo(t, lx - 40, ly);
      await lift(t, lx - 40, ly);
      equal([await text('move-points'), await text('move-selected')], ['Cactus 44,68; Lemon 68,96; Rocket 212,60; Anchor 240,120', 'Lemon 4'], 'a press on a sticker outside the selection selects it alone and drags it alone');
    },
  },
  {
    name: 'Move a touch and a pen drag a sticker, and a second finger on another sticker leaves both to the first',
    async run(t) {
      const { tap, text, carrierCall, wait, equal } = t;
      await tap('page-move');
      const [cx, cy] = await centre(t, 'Cactus');
      const [lx, ly] = await centre(t, 'Lemon');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
      await touch(carrierCall, 'touchStart', [{ x: cx, y: cy, id: 1 }]);
      await wait(20);
      await touch(carrierCall, 'touchMove', [{ x: cx + 20, y: cy, id: 1 }]);
      await wait(20);
      await touch(carrierCall, 'touchStart', [{ x: cx + 20, y: cy, id: 1 }, { x: lx, y: ly, id: 2 }]);
      await wait(20);
      await touch(carrierCall, 'touchMove', [{ x: cx + 40, y: cy + 8, id: 1 }, { x: lx + 30, y: ly + 30, id: 2 }]);
      await wait(20);
      await touch(carrierCall, 'touchEnd', [{ x: lx + 30, y: ly + 30, id: 2 }]);
      await wait(20);
      await touch(carrierCall, 'touchEnd', [{ x: cx + 40, y: cy + 8, id: 1 }]);
      await wait(20);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      equal([await text('move-points'), await text('move-changes')], ['Cactus 64,36; Lemon 108,96; Rocket 192,20; Anchor 240,120', '1 drag'], 'the first finger moved Cactus once, and the second moved nothing');
      const [rx, ry] = await centre(t, 'Rocket');
      await press(t, rx, ry, { pointerType: 'pen' });
      await moveTo(t, rx - 32, ry + 16, { pointerType: 'pen' });
      await lift(t, rx - 32, ry + 16, { pointerType: 'pen' });
      equal(await text('move-points'), 'Cactus 64,36; Lemon 108,96; Rocket 160,36; Anchor 240,120', 'a pen drags it too');
      const [rx2, ry2] = await centre(t, 'Rocket');
      const [lx2, ly2] = await centre(t, 'Lemon');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
      await touch(carrierCall, 'touchStart', [{ x: rx2, y: ry2, id: 1 }]);
      await wait(20);
      await touch(carrierCall, 'touchStart', [{ x: rx2, y: ry2, id: 1 }, { x: lx2, y: ly2, id: 2 }]);
      await wait(20);
      await touch(carrierCall, 'touchMove', [{ x: rx2 + 32, y: ry2, id: 1 }, { x: lx2 + 40, y: ly2 + 40, id: 2 }]);
      await wait(20);
      await touch(carrierCall, 'touchEnd', [{ x: lx2 + 40, y: ly2 + 40, id: 2 }]);
      await wait(20);
      await touch(carrierCall, 'touchEnd', [{ x: rx2 + 32, y: ry2, id: 1 }]);
      await wait(20);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      equal(await text('move-points'), 'Cactus 64,36; Lemon 108,96; Rocket 192,36; Anchor 240,120', 'a second finger that landed before the first had moved left Rocket to the first finger');
    },
  },
  {
    name: 'Move on the zoomed-out board a drag follows the pointer in board units, and the buttons move stickers from code within the bounds',
    async run(t) {
      const { tap, text, equal } = t;
      await tap('page-move');
      await tap('move-zoom');
      const [lx, ly] = await centre(t, 'Lemon');
      await press(t, lx, ly);
      await moveTo(t, lx + 20, ly + 10);
      await lift(t, lx + 20, ly + 10);
      equal(await text('move-points'), 'Cactus 24,28; Lemon 148,116; Rocket 192,20; Anchor 240,120', 'at half size 20 px on screen is 40 board units');
      await tap('move-to');
      equal([await text('move-points'), await text('move-changes')], ['Cactus 24,28; Lemon 148,116; Rocket 100,60; Anchor 240,120', '2 drag imperative'], 'Move Rocket to 100, 60 moves it from code');
      equal(await heard(t), 'Rocket moved to 100, 60.', 'the move from code is announced');
      await tap('move-by');
      equal(await text('move-points'), 'Cactus 34,28; Lemon 158,116; Rocket 100,60; Anchor 240,120', 'moveBy moves both by 10');
    },
  },
  {
    name: 'Move a selection of 6,000 stickers dragged together lands at once in one change and says so once',
    async run(t) {
      const { tap, text, boxOf, equal } = t;
      await tap('page-move');
      await tap('move-many');
      const b = await boxOf('sticker-s0');
      await press(t, b.x + 5, b.y + 5);
      await moveTo(t, b.x + 7, b.y + 5);
      await moveTo(t, b.x + 25, b.y + 13);
      await lift(t, b.x + 25, b.y + 13);
      const points = (await text('move-points')).split('; ');
      equal([points.length, points[0], points.at(-1), await text('move-changes'), await heard(t), await text('move-says')], [6000, 's0 80,48', 's5999 180,128', '1 drag', '6000 items moved to 80, 48.', '1'], 'every sticker moved by the 4 px grid in one change, said once');
    },
  },
  {
    name: 'Move a caller that refuses a move keeps the sticker where it was and says nothing, and a sticker removed mid-drag ends the drag with no change',
    async run(t) {
      const { tap, text, boxOf, evaluate, key, equal } = t;
      await tap('page-move');
      await tap('move-refuse');
      const start = await boxOf('sticker-Cactus');
      const [cx, cy] = await centre(t, 'Cactus');
      await press(t, cx, cy);
      await moveTo(t, cx + 40, cy);
      await lift(t, cx + 40, cy);
      equal([await text('move-points'), await text('move-changes'), (await boxOf('sticker-Cactus')).x], ['Cactus 24,28; Lemon 108,96; Rocket 192,20; Anchor 240,120', '1 drag', start.x], 'the drop asked once, and the refused sticker shows where it was');
      await key('sticker-Cactus', 'Alt+ArrowRight');
      equal([await text('move-changes'), await heard(t), await text('move-says')], ['2 drag move-key', '', '0'], 'a refused drop and a refused nudge say nothing');
      await tap('move-refuse');
      const [lx, ly] = await centre(t, 'Lemon');
      await press(t, lx, ly);
      await moveTo(t, lx + 40, ly);
      await evaluate(`void document.querySelector('[data-testid="move-remove"]').click()`);
      await t.wait(20);
      await moveTo(t, lx + 60, ly);
      await lift(t, lx + 60, ly);
      equal([await text('move-points'), await text('move-changes')], ['Cactus 24,28; Rocket 192,20; Anchor 240,120', '2 drag move-key'], 'the removed sticker ends the drag and nothing more is asked');
      const [rx, ry] = await centre(t, 'Rocket');
      await press(t, rx, ry);
      await moveTo(t, rx - 40, ry);
      await lift(t, rx - 40, ry);
      equal([await text('move-points'), await heard(t), await text('move-says')], ['Cactus 24,28; Rocket 152,20; Anchor 240,120', 'Rocket moved to 152, 20.', '1'], 'the next drag works and says so once');
    },
  },
  {
    name: 'Move the stickers a drag picks up when it starts stay the ones that move when the selection changes mid-drag',
    async run(t) {
      const { tap, text, evaluate, wait, equal } = t;
      await tap('page-move');
      const [cx, cy] = await centre(t, 'Cactus');
      await click(t, cx, cy);
      const [lx, ly] = await centre(t, 'Lemon');
      await click(t, lx, ly, { modifiers: BITS.Shift });
      equal(await text('move-selected'), 'Cactus,Lemon 2', 'Cactus and Lemon are selected');
      await press(t, cx, cy);
      await moveTo(t, cx + 20, cy);
      await evaluate(`document.querySelector('[data-testid="move-pick"]').click()`);
      await wait(40);
      equal(await text('move-selected'), 'Rocket 2', 'the caller selected Rocket alone mid-drag');
      await moveTo(t, cx + 40, cy);
      await lift(t, cx + 40, cy);
      equal(await text('move-points'), 'Cactus 64,28; Lemon 148,96; Rocket 192,20; Anchor 240,120', 'Cactus and Lemon moved together and Rocket stayed');
    },
  },
  {
    name: 'Move a refused nudge says nothing when the caller changes other stickers in the same change',
    async run(t) {
      const { tap, key, text, equal } = t;
      await tap('page-move');
      await tap('move-trim');
      await key('sticker-Cactus', 'Alt+ArrowRight');
      equal([await text('move-points'), await heard(t), await text('move-says')], ['Cactus 24,28; Lemon 108,96; Rocket 192,20', '', '0'], 'the caller removed Anchor, kept Cactus, and nothing was said');
    },
  },
  {
    name: 'Move 5,000 selected stickers each with its own bounds nudge and drop in one change each',
    async run(t) {
      const { tap, key, text, boxOf, equal } = t;
      await tap('page-move');
      await tap('move-own');
      await key('sticker-s4999', 'Alt+ArrowRight');
      equal(await text('move-changes'), '1 move-key', 'the nudge of 5,000 stickers went through once');
      const b = await boxOf('sticker-s0');
      await press(t, b.x + 5, b.y + 5);
      await moveTo(t, b.x + 25, b.y + 13);
      await lift(t, b.x + 25, b.y + 13);
      equal(await text('move-changes'), '2 move-key drag', 'the drop of 5,000 stickers went through once');
      equal((await text('move-points')).split('; ')[0], 's0 84,48', 'the first sticker moved by the nudge and the drop on the 4 px grid');
    },
  },
  {
    name: 'Move only the dragged stickers carry a translate, and a sticker the points lack is placed from the origin',
    async run(t) {
      const { tap, text, evaluate, equal } = t;
      await tap('page-move');
      const translate = (key) => evaluate(`getComputedStyle(document.querySelector('[data-testid="sticker-${key}"]')).translate`);
      equal(await translate('Rocket'), 'none', 'at rest no sticker carries a translate');
      const [x, y] = await centre(t, 'Cactus');
      await press(t, x, y);
      await moveTo(t, x + 12, y + 8);
      equal([await translate('Cactus'), await translate('Rocket')], ['12px 8px', 'none'], 'the dragged sticker moves by translate and the others carry none');
      await lift(t, x + 12, y + 8);
      await tap('move-triangle');
      equal((await text('move-points')).split('; ').at(-1), 'Triangle 39,41', 'moveTo placed a key the points lacked, from 0, 0');
    },
  },
  {
    name: 'Move answers as upstream\'s createMove over every move in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-move-corpus');
      const wrong = [];
      const CHUNK = 100;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="move-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 9).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="move-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row[9]) wrong.push(`${JSON.stringify(row.slice(0, 9))}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(row[9])}`); });
      }
      equal(wrong, [], `moves that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Move page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-move');
      equal(await findings(), [], 'findings on the move page');
      equal(await largestText('the move page'), [], 'largest text size findings on the move page');
    },
  },
  {
    name: 'WebKit: Move a sticker dragged with the mouse lands on the grid once',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-move');
      const box = await page.locator('[data-testid="sticker-Cactus"]').boundingBox();
      await page.mouse.move(box.x + 24, box.y + 24);
      await page.mouse.down();
      await page.mouse.move(box.x + 65, box.y + 47, { steps: 4 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      equal([await page.locator('[data-testid="move-points"]').textContent(), await page.locator('[data-testid="move-changes"]').textContent()], ['Cactus 64,52; Lemon 108,96; Rocket 192,20; Anchor 240,120', '1 drag'], 'the place and the changes after the drag');
    },
  },
];
