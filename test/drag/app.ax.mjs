import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./drag-corpus.json', import.meta.url), 'utf8'));
const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: extra.pointerType ?? 'mouse' });
const press = async ({ carrierCall, wait }, x, y, pointerType) => { await mouse(carrierCall, 'mouseMoved', x, y, { pointerType }); await mouse(carrierCall, 'mousePressed', x, y, { pointerType }); await wait(20); };
const moveTo = async ({ carrierCall, wait }, x, y, pointerType) => { await mouse(carrierCall, 'mouseMoved', x, y, { held: true, pointerType }); await wait(20); };
const lift = async ({ carrierCall, wait }, x, y, pointerType) => { await mouse(carrierCall, 'mouseReleased', x, y, { pointerType }); await wait(20); };
const touch = (carrierCall, type, points) => carrierCall('Input.dispatchTouchEvent', { type, touchPoints: points });
const rawKey = async ({ carrierCall, wait }, key, code) => { for (const type of ['rawKeyDown', 'keyUp']) await carrierCall('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); await wait(30); };
const panelWidth = (evaluate) => evaluate(`Math.round(document.querySelector('[data-testid="splitter-panel"]').getBoundingClientRect().width)`);

export default [
  {
    name: 'Drag a splitter follows the pointer once it passes the threshold and asks for the width once, when it lifts',
    async run(t) {
      const { tap, boxOf, text, attribute, evaluate, equal } = t;
      await tap('page-drag');
      const box = await boxOf('splitter');
      const x = box.x + 4;
      const y = box.y + 40;
      await press(t, x, y);
      await moveTo(t, x + 2, y + 2);
      equal(await panelWidth(evaluate), 200, 'a move of 2 px either way, below the threshold, changes nothing');
      await moveTo(t, x + 40, y);
      equal([await panelWidth(evaluate), await attribute('splitter', 'aria-valuenow')], [240, '240'], 'past the threshold the sidebar follows the pointer from where it was pressed');
      await moveTo(t, x + 400, y);
      equal(await panelWidth(evaluate), 300, 'the width stops at its maximum');
      equal(await text('splitter-value'), '200 0', 'nothing asked for while the pointer is down');
      await moveTo(t, x + 60, y);
      await lift(t, x + 60, y);
      equal(await text('splitter-value'), '260 1', 'one change, to the width under the pointer, when it lifts');
      await press(t, x + 60, y);
      await lift(t, x + 61, y);
      equal(await text('splitter-value'), '260 1', 'a press that never passes the threshold asks for nothing');
    },
  },
  {
    name: 'Drag Escape puts the splitter back wherever focus is, and keeps the key from the page around it',
    async run(t) {
      const { tap, boxOf, text, focusedId, evaluate, equal } = t;
      await tap('page-drag');
      const box = await boxOf('splitter');
      const x = box.x + 4;
      const y = box.y + 40;
      await press(t, x, y);
      await moveTo(t, x + 50, y);
      equal(await panelWidth(evaluate), 250, 'the sidebar follows the drag');
      await rawKey(t, 'Tab', 9);
      equal(await focusedId() === 'splitter', false, 'Tab moved focus off the splitter mid-drag');
      await rawKey(t, 'Escape', 27);
      equal(await panelWidth(evaluate), 200, 'Escape put the width back');
      await moveTo(t, x + 90, y);
      await lift(t, x + 90, y);
      equal([await panelWidth(evaluate), await text('splitter-value'), await text('drag-escapes')], [200, '200 0', '0'], 'moves after Escape follow nothing, the lift asks for nothing, and the page did not hear the Escape');
      await rawKey(t, 'Escape', 27);
      equal(await text('drag-escapes'), '1', 'an Escape with no drag reaches the page');
    },
  },
  {
    name: 'Drag a splitter follows a touch and a pen, and the keyboard moves it with the arrows',
    async run(t) {
      const { tap, boxOf, text, carrierCall, wait, focus, key, evaluate, equal } = t;
      await tap('page-drag');
      const box = await boxOf('splitter');
      const x = box.x + 4;
      const y = box.y + 40;
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await touch(carrierCall, 'touchStart', [{ x, y, id: 1 }]);
      await wait(20);
      await touch(carrierCall, 'touchMove', [{ x: x + 30, y, id: 1 }]);
      await wait(20);
      equal(await panelWidth(evaluate), 230, 'a touch drags the splitter');
      await touch(carrierCall, 'touchEnd', [{ x: x + 30, y, id: 1 }]);
      await wait(20);
      equal(await text('splitter-value'), '230 1', 'the touch lifting asks once');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      const after = await boxOf('splitter');
      await press(t, after.x + 4, y, 'pen');
      await moveTo(t, after.x + 24, y, 'pen');
      await lift(t, after.x + 24, y, 'pen');
      equal(await text('splitter-value'), '250 2', 'a pen drags it too');
      await focus('splitter');
      await key('splitter', 'ArrowRight');
      await key('splitter', 'ArrowLeft');
      await key('splitter', 'ArrowLeft');
      equal(await text('splitter-value'), '240 5', 'the arrows move it 10 px each');
    },
  },
  {
    name: 'Drag the window losing focus or the pointer leaving the window ends the drag as cancelled, with no change',
    async run(t) {
      const { tap, boxOf, text, evaluate, equal } = t;
      await tap('page-drag');
      for (const end of ['blur', 'leave']) {
        const box = await boxOf('splitter');
        const x = box.x + 4;
        const y = box.y + 40;
        await press(t, x, y);
        await moveTo(t, x + 70, y);
        equal(await panelWidth(evaluate), 270, `the sidebar follows the drag before the ${end}`);
        if (end === 'blur') await evaluate("void window.dispatchEvent(new Event('blur'))");
        else await evaluate(`void document.querySelector('[data-testid="splitter"]').dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerId: 1, pointerType: 'mouse', relatedTarget: null, button: -1, buttons: 1, clientX: ${x + 70}, clientY: ${y} }))`);
        await t.wait(20);
        equal(await panelWidth(evaluate), 200, `the ${end} put the width back`);
        await moveTo(t, x + 120, y);
        await lift(t, x + 120, y);
        equal([await panelWidth(evaluate), await text('splitter-value')], [200, '200 0'], `nothing follows or changes after the ${end}`);
      }
    },
  },
  {
    name: 'Drag a drag that ends on what it pressed does not press it, a plain click and the keyboard do, and so does a click after a drag Escape cancelled',
    async run(t) {
      const { tap, boxOf, text, focus, key, equal } = t;
      await tap('page-drag');
      const box = await boxOf('card');
      const x = box.x + 20;
      const y = box.y + 30;
      await press(t, x, y);
      await lift(t, x, y);
      equal(await text('card-opened'), '1', 'a click opens the card');
      await press(t, x, y);
      await moveTo(t, x + 8, y);
      await moveTo(t, x + 2, y);
      await lift(t, x + 2, y);
      equal(await text('card-opened'), '1', 'a drag that ends back over the card does not open it');
      await press(t, x, y);
      await lift(t, x, y);
      equal(await text('card-opened'), '2', 'the next click opens it');
      await press(t, x, y);
      await moveTo(t, x + 12, y);
      await rawKey(t, 'Escape', 27);
      await moveTo(t, x, y);
      await lift(t, x, y);
      equal(await text('card-opened'), '2', 'the lift after Escape cancelled a drag does not open it');
      await focus('card');
      await key('card', 'Enter');
      equal(await text('card-opened'), '3', 'Enter opens it after a drag whose click went nowhere');
    },
  },
  {
    name: 'Drag the click guard of a drag Escape cancelled takes only that pointer\'s click at its release, through Shift, lets another pointer\'s tap through, and expires after a release that sent no click',
    async run(t) {
      const { tap, boxOf, text, evaluate, carrierCall, wait, equal } = t;
      await tap('page-drag');
      const box = await boxOf('card');
      const x = box.x + 20;
      const y = box.y + 30;
      await press(t, x, y);
      await moveTo(t, x + 8, y);
      await rawKey(t, 'Escape', 27);
      await rawKey(t, 'Shift', 16);
      await lift(t, x, y);
      equal(await text('card-opened'), '0', 'Shift after Escape left the guard on, so the release did not open the card');
      const away = await boxOf('drag-beside');
      await press(t, x, y);
      await moveTo(t, x + 8, y);
      await rawKey(t, 'Escape', 27);
      await moveTo(t, away.x + away.width / 2, away.y + away.height / 2);
      await lift(t, away.x + away.width / 2, away.y + away.height / 2);
      await wait(130);
      await evaluate(`void document.querySelector('[data-testid="card"]').click()`);
      equal(await text('card-opened'), '1', 'a script\'s click after a release away from the card opens it');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await wait(40);
      await press(t, x, y);
      await moveTo(t, x + 8, y);
      await rawKey(t, 'Escape', 27);
      await touch(carrierCall, 'touchStart', [{ x, y, id: 1 }]);
      await wait(30);
      await touch(carrierCall, 'touchEnd', []);
      await wait(30);
      equal(await text('card-opened'), '2', 'a finger\'s tap during the held mouse opens the card');
      await lift(t, x, y);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      equal(await text('card-opened'), '2', 'the mouse\'s own release still does not');
    },
  },
  {
    name: 'Drag another pointer\'s press or cancel leaves a splitter drag to the pointer that started it',
    async run(t) {
      const { tap, boxOf, text, evaluate, equal } = t;
      await tap('page-drag');
      const box = await boxOf('splitter');
      const x = box.x + box.width / 2;
      const y = box.y + 40;
      await press(t, x, y);
      await moveTo(t, x + 30, y);
      await evaluate(`(() => { const el = document.querySelector('[data-testid="splitter"]'); for (const type of ['pointerdown', 'pointercancel']) el.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: false, pointerId: 7, pointerType: 'touch', clientX: ${x}, clientY: ${y}, button: 0, buttons: type === 'pointerdown' ? 1 : 0 })); })()`);
      await moveTo(t, x + 40, y);
      await lift(t, x + 40, y);
      equal(await text('splitter-value'), '240 1', 'the mouse drag went on past the other pointer and asked once for 240');
    },
  },
  {
    name: 'Drag follows, starts, ends and cancels as upstream\'s bindDrag over every gesture in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-drag-corpus');
      const wrong = [];
      const CHUNK = 100;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="drag-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 6).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="drag-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row[6]) wrong.push(`${JSON.stringify(row.slice(0, 6))}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(row[6])}`); });
      }
      equal(wrong, [], `gestures that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Drag page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-drag');
      equal(await findings(), [], 'findings on the drag page');
      equal(await largestText('the drag page'), [], 'largest text size findings on the drag page');
    },
  },
  {
    name: 'WebKit: Drag a splitter follows a mouse drag and asks once when it lifts',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-drag');
      const box = await page.locator('[data-testid="splitter"]').boundingBox();
      await page.mouse.move(box.x + 4, box.y + 40);
      await page.mouse.down();
      await page.mouse.move(box.x + 44, box.y + 40, { steps: 4 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      equal(await page.locator('[data-testid="splitter-value"]').textContent(), '240 1', 'the width and the changes after the drag');
    },
  },
];
