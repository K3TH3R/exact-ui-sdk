import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./hold-corpus.json', import.meta.url), 'utf8'));
const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: extra.pointerType ?? 'mouse' });
const down = async ({ carrierCall }, x, y, extra = {}) => { await mouse(carrierCall, 'mouseMoved', x, y, extra); await mouse(carrierCall, 'mousePressed', x, y, extra); };
const moveTo = ({ carrierCall }, x, y, extra = {}) => mouse(carrierCall, 'mouseMoved', x, y, { ...extra, held: true });
const up = ({ carrierCall }, x, y, extra = {}) => mouse(carrierCall, 'mouseReleased', x, y, extra);
const touch = (carrierCall, type, points) => carrierCall('Input.dispatchTouchEvent', { type, touchPoints: points });
const keyDown = ({ carrierCall }, key, extra = {}) => carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: key === ' ' ? 32 : key === 'Enter' ? 13 : 27, ...extra });
const keyUp = ({ carrierCall }, key) => carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: key === ' ' ? 32 : key === 'Enter' ? 13 : 27 });
const centre = async ({ boxOf }, id) => { const b = await boxOf(id); return [b.x + b.width / 2, b.y + b.height / 2]; };

export default [
  {
    name: 'Hold a press past its delay holds once, a short press clicks once, and a held press does not click what it is released on',
    async run(t) {
      const { tap, text, wait, attribute, equal } = t;
      await tap('page-hold');
      const [x, y] = await centre(t, 'hold-delete');
      await down(t, x, y);
      await wait(400);
      equal([await text('hold-log'), await text('hold-delete')], ['', 'Delete project, holding'], 'half way the press is holding and nothing has run');
      const fill = Number((await t.evaluate(`getComputedStyle(document.querySelector('[data-testid="hold-delete-fill"]')).scale`)).split(' ')[0]);
      equal(fill > 0.4 && fill < 0.6, true, `the fill has grown about half way over the delay (${fill})`);
      await wait(450);
      equal([await text('hold-log'), await text('hold-delete')], ['hold1', 'Delete project, held'], 'past 800 ms it held once');
      await up(t, x, y);
      await wait(30);
      equal([await text('hold-log'), await text('hold-clicks')], ['hold1 end:held', '0'], 'the release ended it as held and clicked nothing');
      await down(t, x, y);
      await wait(100);
      await up(t, x, y);
      await wait(30);
      equal([await text('hold-log'), await text('hold-clicks')], ['hold1 end:held end:short', '1'], 'a short press ended unheld and its click went through once');
      equal(await attribute('hold-delete', 'aria-describedby'), 'hold-delete-hint', 'the button is described by its hint');
    },
  },
  {
    name: 'Hold a finger that moves past the tolerance before it is held cancels the press and clicks nothing, and a held mouse keeps going as it moves',
    async run(t) {
      const { tap, text, wait, carrierCall, equal } = t;
      await tap('page-hold');
      const [x, y] = await centre(t, 'hold-delete');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await touch(carrierCall, 'touchStart', [{ x, y, id: 1 }]);
      await wait(100);
      await touch(carrierCall, 'touchMove', [{ x: x + 4, y: y + 12, id: 1 }]);
      await wait(900);
      await touch(carrierCall, 'touchEnd', []);
      await wait(30);
      equal([await text('hold-log'), await text('hold-clicks')], ['end:short:canceled', '0'], 'a move of more than 10 px cancelled the press, and its release clicked nothing');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      await down(t, x, y);
      await wait(850);
      await moveTo(t, x + 3, y + 80);
      await wait(30);
      equal(await text('hold-log'), 'end:short:canceled hold1', 'once held, a move of 80 px keeps the press');
      await up(t, x + 3, y + 80);
      await wait(30);
      equal([await text('hold-log'), await text('hold-clicks')], ['end:short:canceled hold1 end:held', '0'], 'its lift ended it as held');
    },
  },
  {
    name: 'Hold Escape cancels a press wherever focus is without reaching the page, and its release clicks nothing, held or not',
    async run(t) {
      const { tap, text, wait, equal } = t;
      await tap('page-hold');
      const [x, y] = await centre(t, 'hold-delete');
      for (const ms of [100, 900]) {
        await down(t, x, y);
        await wait(ms);
        await keyDown(t, 'Escape');
        await keyUp(t, 'Escape');
        await wait(30);
        await up(t, x, y);
        await wait(30);
      }
      equal([await text('hold-log'), await text('hold-clicks'), await text('hold-escapes')], ['end:short:canceled hold1 end:held:canceled', '0', '0'], 'each Escape cancelled the press, neither release clicked, and the page heard neither Escape');
      await keyDown(t, 'Escape');
      await keyUp(t, 'Escape');
      await wait(30);
      equal(await text('hold-escapes'), '1', 'an Escape with no press reaches the page');
    },
  },
  {
    name: 'Hold focus leaving the button cancels a pointer press, the window losing focus cancels a key press, and a cancel from the browser ends a press',
    async run(t) {
      const { tap, text, wait, evaluate, focus, equal } = t;
      await tap('page-hold');
      const [x, y] = await centre(t, 'hold-delete');
      await down(t, x, y);
      await wait(100);
      await evaluate(`void document.querySelector('[data-testid="hold-lock"]').focus()`);
      await wait(900);
      await up(t, x, y);
      await wait(30);
      equal(await text('hold-log'), 'end:short:canceled', 'focus moving to the checkbox cancelled the press before it held');
      await focus('hold-delete');
      await keyDown(t, ' ');
      await wait(100);
      await t.prefer({ 'has-focus': 'false' });
      await wait(900);
      await t.prefer({ 'has-focus': 'true' });
      await keyUp(t, ' ');
      await wait(30);
      equal([await text('hold-log'), await text('hold-clicks')], ['end:short:canceled end:short:canceled', '0'], 'the window\'s blur cancelled the Space press, and its keyup clicked nothing');
      await down(t, x, y);
      await wait(100);
      await evaluate(`void document.querySelector('[data-testid="hold-delete"]').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1, pointerType: 'mouse', button: -1, buttons: 0, clientX: ${x}, clientY: ${y} }))`);
      await wait(900);
      await up(t, x, y);
      await wait(30);
      equal(await text('hold-log'), 'end:short:canceled end:short:canceled end:short:canceled', 'the cancel ended the press and nothing held');
    },
  },
  {
    name: 'Hold Space held holds and its release does not click, a short Enter clicks once however often the key repeats, and Escape keeps a key press from clicking',
    async run(t) {
      const { tap, text, wait, focus, equal } = t;
      await tap('page-hold');
      await focus('hold-delete');
      await keyDown(t, ' ');
      await wait(900);
      await keyUp(t, ' ');
      await wait(30);
      equal([await text('hold-log'), await text('hold-clicks')], ['hold1 end:held', '0'], 'Space held held, and its release did not click');
      await keyDown(t, 'Enter');
      await keyDown(t, 'Enter', { autoRepeat: true });
      await keyDown(t, 'Enter', { autoRepeat: true });
      await keyUp(t, 'Enter');
      await wait(30);
      equal([await text('hold-log'), await text('hold-clicks')], ['hold1 end:held end:short', '1'], 'a short Enter clicked once though it repeated');
      await keyDown(t, ' ');
      await wait(100);
      await keyDown(t, 'Escape');
      await keyUp(t, 'Escape');
      await keyUp(t, ' ');
      await wait(30);
      equal([await text('hold-log'), await text('hold-clicks')], ['hold1 end:held end:short end:short:canceled', '1'], 'Escape cancelled the Space press and its keyup clicked nothing');
      await keyDown(t, 'Enter');
      await keyDown(t, 'Escape');
      await keyUp(t, 'Escape');
      await keyDown(t, 'Enter', { autoRepeat: true });
      await keyUp(t, 'Enter');
      await wait(30);
      equal(await text('hold-clicks'), '1', 'an Enter cancelled with Escape clicked nothing on its repeat or its keyup');
      await keyDown(t, 'Enter');
      await keyUp(t, 'Enter');
      await wait(30);
      equal(await text('hold-clicks'), '2', 'the next short Enter clicks');
    },
  },
  {
    name: 'Hold a button that takes only touch and pen lets a mouse click through, holds a long touch, and keeps the browser\'s menu closed while a finger holds it',
    async run(t) {
      const { tap, text, wait, carrierCall, evaluate, equal } = t;
      await tap('page-hold');
      const [x, y] = await centre(t, 'hold-menu');
      await down(t, x, y);
      await wait(700);
      await up(t, x, y);
      await wait(30);
      equal(await text('hold-menus'), 'ends:0 clicks:1', 'a mouse press held nothing and clicked once');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await touch(carrierCall, 'touchStart', [{ x, y, id: 1 }]);
      await wait(100);
      const menu = await evaluate(`(() => { const e = new PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 2, clientX: ${x}, clientY: ${y} }); document.querySelector('[data-testid="hold-menu"]').dispatchEvent(e); return e.defaultPrevented; })()`);
      await wait(500);
      await touch(carrierCall, 'touchEnd', []);
      await wait(30);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      equal([await text('hold-menus'), menu], ['open ends:1 clicks:1', true], 'a long touch held once, its release clicked nothing, and the browser\'s menu was kept closed');
      await t.focus('hold-menu');
      await t.key('hold-menu', 'Enter');
      await t.key('hold-menu', ' ');
      equal(await text('hold-menus'), 'open ends:1 clicks:3', 'its keys are left to the browser, whose click goes through for each');
    },
  },
  {
    name: 'Hold a disabled button takes no press, and disabling it mid-press ends the press before it holds',
    async run(t) {
      const { tap, text, wait, evaluate, equal } = t;
      await tap('page-hold');
      const [x, y] = await centre(t, 'hold-delete');
      await down(t, x, y);
      await wait(300);
      await evaluate(`void document.querySelector('[data-testid="hold-lock"]').click()`);
      await wait(900);
      await up(t, x, y);
      await wait(30);
      equal(await text('hold-log'), 'end:short:canceled', 'disabling it ended the press and nothing held');
      await down(t, x, y);
      await wait(900);
      await up(t, x, y);
      await wait(30);
      equal([await text('hold-log'), await text('hold-clicks')], ['end:short:canceled', '0'], 'the disabled button took no press');
    },
  },
  {
    name: 'Repeat a mouse press steps at once, repeats after 400 ms every 60 ms, stops at the release, and the click after it does not step again',
    async run(t) {
      const { tap, text, wait, equal } = t;
      await tap('page-hold');
      const [x, y] = await centre(t, 'hold-zoom-in');
      await down(t, x, y);
      await wait(20);
      equal([await text('hold-steps'), await text('hold-zoom')], ['1:mouse', '105%'], 'the press stepped at once');
      await wait(360);
      equal(await text('hold-steps'), '1:mouse', 'nothing more before 400 ms');
      await wait(310);
      equal([await text('hold-steps'), await text('hold-zoom')], ['1:mouse 2:mouse 3:mouse 4:mouse 5:mouse 6:mouse', '130%'], 'by 690 ms it stepped at 400 and every 60 ms after');
      await up(t, x, y);
      await wait(500);
      equal([await text('hold-steps'), await text('hold-ends')], ['1:mouse 2:mouse 3:mouse 4:mouse 5:mouse 6:mouse', '6:mouse'], 'the release ended it after six steps, and its click stepped nothing');
      await down(t, x, y);
      await wait(30);
      await up(t, x, y);
      await wait(30);
      equal([await text('hold-steps'), await text('hold-ends')], ['1:mouse 2:mouse 3:mouse 4:mouse 5:mouse 6:mouse 1:mouse', '6:mouse 1:mouse'], 'a short click stepped once at its press and its click stepped nothing more');
    },
  },
  {
    name: 'Repeat repeats wait while the pointer is off the button and go on once it is back',
    async run(t) {
      const { tap, text, wait, boxOf, equal } = t;
      await tap('page-hold');
      const box = await boxOf('hold-zoom-in');
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await down(t, x, y);
      await wait(430);
      equal(await text('hold-steps'), '1:mouse 2:mouse', 'two steps by 430 ms');
      await moveTo(t, x, y + 200);
      await wait(500);
      equal(await text('hold-steps'), '1:mouse 2:mouse', 'nothing while off the button');
      await moveTo(t, x, y);
      await wait(70);
      const back = (await text('hold-steps')).split(' ').length;
      await up(t, x, y);
      equal(back >= 3 && back <= 4, true, `stepping went on once back (${back} steps)`);
    },
  },
  {
    name: 'Repeat a tap steps once at its release, a held finger steps once held and then repeats, and a finger that scrolls or lifts off the button never steps',
    async run(t) {
      const { tap, text, wait, carrierCall, boxOf, equal } = t;
      await tap('page-hold');
      const box = await boxOf('hold-zoom-in');
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await touch(carrierCall, 'touchStart', [{ x, y, id: 1 }]);
      await wait(30);
      equal(await text('hold-steps'), '', 'a finger does not step as it goes down');
      await touch(carrierCall, 'touchEnd', []);
      await wait(30);
      equal(await text('hold-steps'), '1:touch', 'the tap stepped once at its release');
      await touch(carrierCall, 'touchStart', [{ x, y, id: 1 }]);
      await wait(490);
      await touch(carrierCall, 'touchEnd', []);
      await wait(30);
      equal(await text('hold-steps'), '1:touch 1:touch 2:touch', 'a held finger stepped once held, again after 60 ms, and not at its release');
      await touch(carrierCall, 'touchStart', [{ x, y, id: 1 }]);
      await wait(30);
      await touch(carrierCall, 'touchCancel', []);
      await wait(30);
      await touch(carrierCall, 'touchStart', [{ x, y, id: 1 }]);
      await wait(30);
      await touch(carrierCall, 'touchMove', [{ x, y: y + 300, id: 1 }]);
      await wait(30);
      await touch(carrierCall, 'touchEnd', []);
      await wait(30);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      equal(await text('hold-steps'), '1:touch 1:touch 2:touch', 'neither a cancelled finger nor one lifted off the button stepped');
    },
  },
  {
    name: 'Repeat a key steps once at its keydown however often it repeats, a held key repeats like a pointer and stops at its keyup, and keys left to the browser step once a press',
    async run(t) {
      const { tap, text, wait, focus, equal } = t;
      await tap('page-hold');
      await focus('hold-zoom-in');
      await keyDown(t, 'Enter');
      await keyDown(t, 'Enter', { autoRepeat: true });
      await keyUp(t, 'Enter');
      await wait(30);
      equal([await text('hold-steps'), await text('hold-ends')], ['1:keyboard', '1:keyboard'], 'a short Enter stepped once, its repeat and its release stepped nothing');
      await keyDown(t, ' ');
      await wait(470);
      await keyUp(t, ' ');
      await wait(300);
      equal(await text('hold-steps'), '1:keyboard 1:keyboard 2:keyboard 3:keyboard', 'Space held stepped at once, at 400 and at 460 ms, and stopped at its keyup');
      await focus('hold-zoom-out');
      await t.key('hold-zoom-out', 'Enter');
      await t.key('hold-zoom-out', ' ');
      await wait(30);
      equal(await text('hold-steps'), '1:keyboard 1:keyboard 2:keyboard 3:keyboard -1:click -1:click', 'Zoom out leaves its keys to the browser, whose click steps once for each');
    },
  },
  {
    name: 'Repeat stops at the caller\'s bound, a click with no press steps once, a cancel or focus leaving stops the repeats, and a disabled button steps for nothing',
    async run(t) {
      const { tap, text, wait, evaluate, equal } = t;
      await tap('page-hold');
      const [x, y] = await centre(t, 'hold-zoom-in');
      await down(t, x, y);
      await wait(4200);
      await up(t, x, y);
      await wait(30);
      equal(await text('hold-zoom'), '400%', 'the steps stopped at 400%');
      await evaluate(`void document.querySelector('[data-testid="hold-zoom-out"]').click()`);
      await wait(30);
      equal(await text('hold-zoom'), '395%', 'a click with no press behind it stepped once');
      const [ox, oy] = await centre(t, 'hold-zoom-out');
      await down(t, ox, oy);
      await wait(450);
      await evaluate(`void document.querySelector('[data-testid="hold-lock"]').focus()`);
      await wait(500);
      await up(t, ox, oy);
      const afterFocus = await text('hold-zoom');
      equal(afterFocus, '385%', 'focus leaving stopped the repeats after the press and the step at 400 ms');
      await evaluate(`void document.querySelector('[data-testid="hold-lock"]').click()`);
      await wait(30);
      await down(t, ox, oy);
      await wait(500);
      await up(t, ox, oy);
      await evaluate(`void document.querySelector('[data-testid="hold-zoom-out"]').click()`);
      await wait(30);
      equal(await text('hold-zoom'), afterFocus, 'while disabled neither a press nor a click stepped');
    },
  },
  {
    name: 'Hold marks the press and the hold on the button for a style to read, with its delay, and a press it turns down marks nothing',
    async run(t) {
      const { tap, wait, equal } = t;
      await tap('page-hold');
      const state = (id) => t.evaluate(`((e) => [e.getAttribute('data-holding'), e.getAttribute('data-held'), getComputedStyle(e).getPropertyValue('--hold-delay').trim()])(document.querySelector('[data-testid="${id}"]'))`);
      equal(await state('hold-delete'), [null, null, '800ms'], 'at rest the delay is set and nothing is marked');
      const [x, y] = await centre(t, 'hold-delete');
      await down(t, x, y);
      await wait(100);
      equal(await state('hold-delete'), ['', null, '800ms'], 'pressed it is holding, not yet held');
      await wait(750);
      equal(await state('hold-delete'), ['', '', '800ms'], 'past its delay it is held');
      await up(t, x, y);
      await wait(50);
      equal(await state('hold-delete'), [null, null, '800ms'], 'released it is neither');
      const [mx, my] = await centre(t, 'hold-menu');
      await down(t, mx, my);
      await wait(100);
      equal(await state('hold-menu'), [null, null, '500ms'], 'a mouse press on a button that takes only touch and pen marks nothing');
      await up(t, mx, my);
      await wait(50);
      await tap('hold-lock');
      await down(t, x, y);
      await wait(100);
      equal((await state('hold-delete'))[0], null, 'a press on the disabled button marks nothing');
      await up(t, x, y);
    },
  },
  {
    name: 'Repeat marks the press and the hold on the button, and a pen holding it keeps the browser\'s menu closed',
    async run(t) {
      const { tap, wait, evaluate, equal } = t;
      await tap('page-hold');
      const state = () => evaluate(`((e) => [e.getAttribute('data-holding'), e.getAttribute('data-held'), getComputedStyle(e).getPropertyValue('--hold-delay').trim()])(document.querySelector('[data-testid="hold-zoom-in"]'))`);
      const [x, y] = await centre(t, 'hold-zoom-in');
      equal(await state(), [null, null, '400ms'], 'at rest the delay is set and nothing is marked');
      await down(t, x, y);
      await wait(100);
      equal(await state(), ['', null, '400ms'], 'pressed it is holding');
      await wait(400);
      equal(await state(), ['', '', '400ms'], 'past its delay it is held');
      await up(t, x, y);
      await wait(50);
      equal(await state(), [null, null, '400ms'], 'released it is neither');
      await down(t, x, y, { pointerType: 'pen' });
      await wait(150);
      const allowed = await evaluate(`document.querySelector('[data-testid="hold-zoom-in"]').dispatchEvent(new PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: 'pen', button: 2 }))`);
      await up(t, x, y, { pointerType: 'pen' });
      await wait(100);
      equal(allowed, false, 'a held pen kept the menu closed');
    },
  },
  ...['mouse', 'keyboard'].map((kind) => ({
    name: `Repeat a first step that moves focus away ends the press, with a ${kind}`,
    async run(t) {
      const { tap, focus, wait, text, focusedId, equal } = t;
      await tap('page-hold');
      await focus('hold-jump');
      const [x, y] = await centre(t, 'hold-jump');
      if (kind === 'mouse') await down(t, x, y);
      else await keyDown(t, 'Enter');
      await wait(700);
      equal(await text('hold-jumps'), `1:${kind} end1:${kind}`, 'one step, then the focus it moved ended the press with no repeat');
      if (kind === 'keyboard') equal(await focusedId(), 'hold-lock', 'focus is where the step moved it');
      if (kind === 'mouse') await up(t, x, y);
      else await keyUp(t, 'Enter');
      await wait(50);
      equal(await text('hold-jumps'), `1:${kind} end1:${kind}`, 'the release stepped no more');
    },
  })),
  {
    name: 'Hold and repeat answer as upstream\'s bindHold and bindRepeat over every press in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-hold-corpus');
      const wrong = [];
      const CHUNK = 100;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="hold-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 7).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="hold-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row[7]) wrong.push(`${JSON.stringify(row.slice(0, 7))}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(row[7])}`); });
      }
      equal(wrong, [], `presses that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Hold page has no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-hold');
      equal(await findings(), [], 'findings on the hold page');
      equal(await largestText('the hold page'), [], 'largest text size findings on the hold page');
    },
  },
  {
    name: 'WebKit: Hold a mouse press held past its delay holds once and its release clicks nothing',
    engine: 'webkit',
    async run({ pageAt, advance, equal }) {
      const page = await pageAt('page-hold', { clock: 'playwright' });
      const box = await page.locator('[data-testid="hold-delete"]').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await advance(page, 1000);
      await page.mouse.up();
      await advance(page, 50);
      equal([await page.locator('[data-testid="hold-log"]').textContent(), await page.locator('[data-testid="hold-clicks"]').textContent()], ['hold1 end:held', '0'], 'the log and the clicks after the press');
    },
  },
];
