import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./lasso-corpus.json', import.meta.url), 'utf8'));
const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1, modifiers: extra.modifiers ?? 0 });
const press = async ({ carrierCall, wait }, x, y, modifiers = 0) => { await mouse(carrierCall, 'mouseMoved', x, y); await mouse(carrierCall, 'mousePressed', x, y, { modifiers }); await wait(20); };
const moveTo = async ({ carrierCall, wait }, x, y, modifiers = 0) => { await mouse(carrierCall, 'mouseMoved', x, y, { held: true, modifiers }); await wait(20); };
const lift = async ({ carrierCall, wait }, x, y, modifiers = 0) => { await mouse(carrierCall, 'mouseReleased', x, y, { modifiers }); await wait(20); };
const touch = (carrierCall, type, points) => carrierCall('Input.dispatchTouchEvent', { type, touchPoints: points });

export default [
  {
    name: 'Lasso a rectangle drawn from empty space previews the cards it touches and selects them once, when the pointer lifts, and says how many',
    async run(t) {
      const { tap, boxOf, text, attribute, exposed, wait, equal } = t;
      await tap('page-lasso');
      const box = await boxOf('shapes');
      await press(t, box.x + 8, box.y + 8);
      await moveTo(t, box.x + 60, box.y + 40);
      await moveTo(t, box.x + 130, box.y + 64);
      equal(await text('shapes-draft'), 'circle,square', 'the cards the rectangle touches while drawn');
      equal([await attribute('shapes-circle', 'data-lassoed'), await attribute('shapes-star', 'data-lassoed')], ['', null], 'data-lassoed on a touched card and an untouched one');
      equal(await text('shapes-value'), '', 'nothing selected before the pointer lifts');
      equal(await exposed('shapes-rect'), false, 'the rectangle is hidden from assistive technology');
      const drawn = await t.evaluate(`(() => { const s = document.querySelector('[data-testid="shapes"]'); const r = document.querySelector('[data-testid="shapes-rect"]').getBoundingClientRect(); return [Math.round(r.left - s.getBoundingClientRect().left - s.clientLeft), Math.round(r.top - s.getBoundingClientRect().top - s.clientTop), Math.round(r.width), Math.round(r.height)]; })()`);
      equal(drawn, [8, 8, 124, 58], 'the rectangle drawn from the press to the pointer, inside the surface, 122 by 56 with its 1 px border');
      equal(await t.evaluate(`(({ position, pointerEvents }) => [position, pointerEvents])(getComputedStyle(document.querySelector('[data-testid="shapes-rect"]')))`), ['absolute', 'none'], 'the rectangle is laid over the surface and takes no pointer');
      await lift(t, box.x + 130, box.y + 64);
      equal(await text('shapes-value'), 'circle,square', 'the selection after the lift');
      equal(await text('shapes-ended'), '1', 'one change for one rectangle');
      equal([await text('shapes-draft'), await t.evaluate(`document.querySelector('[data-testid="shapes-rect"]') === null`)], ['-', true], 'no rectangle after the lift');
      await wait(150);
      equal(await text('lasso-announcements-polite'), '2 items selected.', 'what the lift announced');
    },
  },
  {
    name: 'Lasso with Shift adds to what was selected, and a press on a card starts no rectangle',
    async run(t) {
      const { tap, boxOf, mouseAt, text, equal } = t;
      await tap('page-lasso');
      const box = await boxOf('shapes');
      await mouseAt(box.x + 300, box.y + 8, { to: [box.x + 160, box.y + 64], steps: 4 });
      equal(await text('shapes-value'), 'star', 'the selection after the first rectangle');
      await press(t, box.x + 8, box.y + 210, 8);
      await moveTo(t, box.x + 80, box.y + 110, 8);
      equal(await text('shapes-draft'), 'star,moon', 'the preview with Shift keeps the star');
      await lift(t, box.x + 80, box.y + 110, 8);
      equal(await text('shapes-value'), 'star,moon', 'the selection after a rectangle with Shift');
      const card = await boxOf('shapes-heart');
      await mouseAt(card.x + 10, card.y + 10, { to: [card.x + 120, card.y + 80], steps: 4 });
      equal(await text('shapes-value'), 'star,moon', 'the selection after a drag that started on a card');
    },
  },
  {
    name: 'Lasso passes over the photos that cannot be selected, and the caller announces its own message once it keeps the change',
    async run(t) {
      const { tap, boxOf, mouseAt, text, wait, equal } = t;
      await tap('page-lasso-photos');
      const box = await boxOf('photos');
      await mouseAt(box.x + 4, box.y + 4, { to: [box.x + 300, box.y + 200], steps: 5 });
      equal(await text('photos-value'), 'beach,forest,desert', 'the photos selected, without City and Lake');
      await wait(150);
      equal(await text('lasso-announcements-polite'), '3 photos selected', 'what the caller announced');
    },
  },
  {
    name: 'Lasso Escape lets go of the rectangle without selecting and keeps the key from the page around it, and a refused change announces nothing',
    async run(t) {
      const { tap, boxOf, key, text, mouseAt, wait, equal } = t;
      await tap('page-lasso');
      const box = await boxOf('shapes');
      await press(t, box.x + 8, box.y + 8);
      await moveTo(t, box.x + 130, box.y + 64);
      equal(await text('shapes-draft'), 'circle,square', 'the preview before Escape');
      await key('shapes', 'Escape');
      equal(await text('shapes-draft'), '-', 'no rectangle after Escape');
      await lift(t, box.x + 130, box.y + 64);
      equal(await text('shapes-value'), '', 'nothing selected after Escape and the lift');
      equal(await text('shapes-escapes'), '0', 'the page did not hear the Escape');
      await key('shapes', 'Escape');
      equal(await text('shapes-escapes'), '1', 'an Escape with no rectangle reaches the page');
      await tap('shapes-refuse');
      await mouseAt(box.x + 8, box.y + 8, { to: [box.x + 130, box.y + 64], steps: 4 });
      equal(await text('shapes-value'), '', 'nothing selected while the caller refuses');
      await wait(150);
      equal(await text('lasso-announcements-polite'), '', 'nothing announced for a refused change');
    },
  },
  {
    name: 'Lasso Escape lets go of the rectangle wherever focus is while it is drawn',
    async run(t) {
      const { tap, boxOf, carrierCall, focusedId, text, wait, equal } = t;
      await tap('page-lasso');
      const box = await boxOf('shapes');
      await press(t, box.x + 8, box.y + 8);
      await moveTo(t, box.x + 130, box.y + 64);
      equal(await text('shapes-draft'), 'circle,square', 'the preview before focus leaves');
      for (const [k, code] of [['Tab', 9], ['Escape', 27]]) {
        for (const type of ['rawKeyDown', 'keyUp']) await carrierCall('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: code });
        await wait(30);
      }
      equal([await focusedId(), await text('shapes-draft')], ['shapes-refuse', '-'], 'Tab moved focus to the checkbox, and Escape there let go of the rectangle');
      await lift(t, box.x + 130, box.y + 64);
      equal([await text('shapes-value'), await text('shapes-ended'), await text('shapes-escapes')], ['', '0', '0'], 'nothing selected after the lift, and the page did not hear the Escape');
    },
  },
  {
    name: 'Lasso starts and draws over 10,000 items, 1,000 of them locked, in one action',
    async run({ tap, evaluate, text, equal }) {
      await tap('page-lasso-size');
      await evaluate(`((el) => { el.value = '10000'; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="lasso-size-count"]'))`);
      await tap('lasso-size-run');
      equal(await text('lasso-size-result'), '9000 9000', 'the items left once the locked go, and the keys the rectangle touches');
    },
  },
  {
    name: 'Lasso a press that moves less than the threshold selects nothing and draws no rectangle',
    async run(t) {
      const { tap, boxOf, text, equal } = t;
      await tap('page-lasso');
      const box = await boxOf('shapes');
      await press(t, box.x + 80, box.y + 90);
      await moveTo(t, box.x + 82, box.y + 92);
      equal(await text('shapes-draft'), '-', 'no rectangle after a move of 2 px');
      await lift(t, box.x + 82, box.y + 92);
      equal([await text('shapes-value'), await text('shapes-ended')], ['', '0'], 'the selection and the changes after the press');
    },
  },
  {
    name: 'Lasso draws with a touch, and a second finger pressing the surface mid-rectangle leaves it to the first',
    async run(t) {
      const { tap, boxOf, carrierCall, wait, text, equal } = t;
      await tap('page-lasso');
      const box = await boxOf('shapes');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
      const a = { x: box.x + 8, y: box.y + 8, id: 1 };
      await touch(carrierCall, 'touchStart', [a]);
      await wait(20);
      await touch(carrierCall, 'touchMove', [{ ...a, x: box.x + 60, y: box.y + 40 }]);
      await wait(20);
      await touch(carrierCall, 'touchMove', [{ ...a, x: box.x + 130, y: box.y + 64 }]);
      await wait(20);
      equal(await text('shapes-draft'), 'circle,square', 'the preview under the first finger');
      const b = { x: box.x + 300, y: box.y + 210, id: 2 };
      await touch(carrierCall, 'touchStart', [{ ...a, x: box.x + 130, y: box.y + 64 }, b]);
      await wait(20);
      await touch(carrierCall, 'touchMove', [{ ...a, x: box.x + 130, y: box.y + 64 }, { ...b, x: box.x + 200, y: box.y + 150 }]);
      await wait(20);
      equal(await text('shapes-draft'), 'circle,square', 'the preview after the second finger moved');
      await touch(carrierCall, 'touchEnd', [{ ...b, x: box.x + 200, y: box.y + 150 }]);
      await wait(20);
      equal([await text('shapes-draft'), await text('shapes-value'), await text('shapes-ended')], ['circle,square', '', '0'], 'the second finger lifting ends nothing and changes nothing');
      await touch(carrierCall, 'touchEnd', [{ ...a, x: box.x + 130, y: box.y + 64 }]);
      await wait(20);
      equal([await text('shapes-value'), await text('shapes-ended')], ['circle,square', '1'], 'the selection the first finger made, in one change');
    },
  },
  {
    name: 'Lasso previews, selects, lets go and announces as upstream\'s createLasso over every drag in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-lasso-corpus');
      const wrong = [];
      const CHUNK = 100;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="lasso-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 9).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="lasso-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row.slice(9).join('\u001f')) wrong.push(`${JSON.stringify(row.slice(0, 9))}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(row.slice(9).join('\u001f'))}`); });
      }
      equal(wrong, [], `drags that differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Lasso pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-lasso');
      equal(await findings(), [], 'findings on the shapes page');
      equal(await largestText('the lasso shapes page'), [], 'largest text size findings on the shapes page');
    },
  },
  {
    name: 'WebKit: Lasso selects the cards a mouse rectangle touches',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-lasso');
      const box = await page.locator('[data-testid="shapes"]').boundingBox();
      await page.mouse.move(box.x + 8, box.y + 8);
      await page.mouse.down();
      await page.mouse.move(box.x + 60, box.y + 40, { steps: 3 });
      await page.mouse.move(box.x + 130, box.y + 64, { steps: 3 });
      await page.mouse.up();
      await page.waitForTimeout(50);
      equal(await page.locator('[data-testid="shapes-value"]').textContent(), 'circle,square', 'the selection after the drag');
    },
  },
];
