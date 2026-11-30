import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./transfer-corpus.json', import.meta.url), 'utf8'));
const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1 });
const press = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseMoved', x, y); await mouse(carrierCall, 'mousePressed', x, y); await wait(20); };
const moveTo = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseMoved', x, y, { held: true }); await wait(20); };
const lift = async ({ carrierCall, wait }, x, y) => { await mouse(carrierCall, 'mouseReleased', x, y); await wait(20); };
const touch = (carrierCall, type, points) => carrierCall('Input.dispatchTouchEvent', { type, touchPoints: points });
const rawKey = async ({ carrierCall, wait }, key, code) => { for (const type of ['rawKeyDown', 'keyUp']) await carrierCall('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); await wait(30); };
const heard = (evaluate) => evaluate(`document.querySelector('[data-testid="transfer-announcements-assertive"]')?.textContent ?? ''`);
const shown = (evaluate, id) => evaluate(`[...document.querySelectorAll('[data-testid="${id}"] [role="list"]')].map((list) => list.getAttribute('aria-label') + ': ' + [...list.querySelectorAll('[data-testid$="-name"]')].map((el) => el.textContent).join(' ')).join(' | ')`);
const counts = (evaluate) => evaluate(`['packing-changes', 'packing-dones'].map((id) => document.querySelector('[data-testid="' + id + '"]').scrollTop).join(' ')`);
const click = (evaluate, testId) => evaluate(`void document.querySelector('[data-testid="${testId}"]').click()`);
const centre = async (boxOf, testId) => { const b = await boxOf(testId); return [b.x + b.width / 2, b.y + b.height / 2]; };

export default [
  {
    name: 'Transfer Space picks a card up, the arrows move it within its list and across lists, and Space drops it in one change that names both lists',
    async run(t) {
      const { tap, focus, key, text, evaluate, wait, equal } = t;
      await tap('page-transfer');
      await focus('packing-Shirt-handle');
      await key('packing-Shirt-handle', ' ');
      await wait(150);
      equal(await heard(evaluate), 'Picked up Shirt, Clothes, position 1 of 2.', 'the pickup names the list');
      await key('packing-Shirt-handle', 'ArrowDown');
      equal(await text('packing-value'), 'Clothes: Shirt Socks | Gear: Tent | ', 'nothing asked while it moves');
      await key('packing-Shirt-handle', 'ArrowRight');
      await wait(150);
      equal(await heard(evaluate), 'Shirt, Gear, position 2 of 2.', 'the move names the list it went to');
      await key('packing-Shirt-handle', ' ');
      equal(await text('packing-value'), 'Clothes: Socks | Gear: Tent Shirt | move-key Shirt Clothes Gear 1', 'one change from Clothes to Gear at 1');
      equal(await counts(evaluate), '1 0', 'the drop asked for its change once');
    },
  },
  {
    name: 'Transfer focus on a card\'s handle follows the card into another list, where it renders as a new element',
    async run({ tap, focus, key, focusedId, equal }) {
      await tap('page-transfer');
      await focus('packing-Tent-handle');
      await key('packing-Tent-handle', ' ');
      await key('packing-Tent-handle', 'ArrowLeft');
      equal(await focusedId(), 'packing-Tent-handle', 'focus on the handle after the card moved to Clothes');
      await key('packing-Tent-handle', ' ');
      equal(await focusedId(), 'packing-Tent-handle', 'and after the drop');
    },
  },
  {
    name: 'Transfer Escape puts the card back, a full list is skipped, and a card that can\'t be picked up stays',
    async run({ tap, focus, key, text, evaluate, equal }) {
      await tap('page-transfer-board');
      await focus('rules-Login-handle');
      await key('rules-Login-handle', ' ');
      await key('rules-Login-handle', 'ArrowRight');
      await key('rules-Login-handle', ' ');
      equal(await text('rules-value'), 'Todo: Search Billing | Doing: Onboarding Login | Done:  | move-key Login Todo Doing 1', 'Login went into Doing, which then holds two');
      await focus('rules-Search-handle');
      await key('rules-Search-handle', ' ');
      await key('rules-Search-handle', 'ArrowRight');
      equal(await shown(evaluate, 'rules'), 'Todo: Billing | Doing: Onboarding Login | Done: Search', 'full Doing was skipped for Done');
      await key('rules-Search-handle', 'Escape');
      equal([await shown(evaluate, 'rules'), await text('rules-value')], ['Todo: Search Billing | Doing: Onboarding Login | Done: ', 'Todo: Search Billing | Doing: Onboarding Login | Done:  | move-key Login Todo Doing 1'], 'Escape put Search back and asked nothing');
      await focus('rules-Billing-handle');
      await key('rules-Billing-handle', ' ');
      await key('rules-Billing-handle', 'ArrowRight');
      equal(await shown(evaluate, 'rules'), 'Todo: Search Billing | Doing: Onboarding Login | Done: ', 'Billing can\'t be picked up');
    },
  },
  {
    name: 'Transfer lists the owner changes mid-move stay changed, with the moved card where the user put it, and a card the owner deletes ends the move',
    async run({ tap, focus, key, text, evaluate, equal }) {
      await tap('page-transfer');
      await focus('packing-Shirt-handle');
      await key('packing-Shirt-handle', ' ');
      await click(evaluate, 'packing-add');
      await key('packing-Shirt-handle', ' ');
      equal(await text('packing-value'), 'Clothes: Shirt Socks | Gear: Tent Stove | ', 'a drop where it was asks nothing');
      await focus('packing-Shirt-handle');
      await key('packing-Shirt-handle', ' ');
      await key('packing-Shirt-handle', 'ArrowRight');
      await key('packing-Shirt-handle', 'Home');
      await click(evaluate, 'packing-add');
      await key('packing-Shirt-handle', ' ');
      equal(await text('packing-value'), 'Clothes: Socks | Gear: Shirt Tent Stove Stove | move-key Shirt Clothes Gear 0', 'Shirt landed where the user put it among the owner\'s cards');
      await focus('packing-Shirt-handle');
      await key('packing-Shirt-handle', ' ');
      await key('packing-Shirt-handle', 'ArrowLeft');
      await click(evaluate, 'packing-remove');
      equal(await shown(evaluate, 'packing'), 'Clothes: Socks | Gear: Tent Stove Stove', 'the deleted card\'s move ended');
    },
  },
  {
    name: 'Transfer a list the owner fills mid-move ends the move into it',
    async run({ tap, focus, key, text, evaluate, equal }) {
      await tap('page-transfer-board');
      await focus('rules-Search-handle');
      await key('rules-Search-handle', ' ');
      await key('rules-Search-handle', 'ArrowRight');
      equal(await shown(evaluate, 'rules'), 'Todo: Billing Login | Doing: Search Onboarding | Done: ', 'Search moved into Doing at the place it had in Todo');
      await click(evaluate, 'rules-fill');
      equal(await shown(evaluate, 'rules'), 'Todo: Search Billing Login | Doing: Onboarding Review | Done: ', 'Doing filled up, so the move into it ended');
      await key('rules-Search-handle', ' ');
      equal(await text('rules-value'), 'Todo: Search Billing Login | Doing: Onboarding Review | Done:  | ', 'nothing asked');
    },
  },
  {
    name: 'Transfer a move from code commits at once, and the message names the list',
    async run({ tap, text, evaluate, wait, equal }) {
      await tap('page-transfer-board');
      await tap('rules-Search-done');
      equal(await text('rules-value'), 'Todo: Billing Login | Doing: Onboarding | Done: Search | imperative Search Todo Done 0', 'Search went straight to Done');
      await wait(150);
      equal(await heard(evaluate), 'Dropped Search in Done, position 1 of 1.', 'the message names the list');
    },
  },
  {
    name: 'Transfer a pointer drag shows a copy over the page, moves the card between lists, and drops once',
    async run(t) {
      const { tap, boxOf, text, attribute, evaluate, equal } = t;
      await tap('page-transfer');
      const [x, y] = await centre(boxOf, 'packing-Shirt-handle');
      const gear = await boxOf('packing-list-Gear');
      const card = await boxOf('packing-Shirt');
      await press(t, x, y);
      await moveTo(t, x + 10, y);
      equal(await attribute('packing-copy', 'aria-hidden'), 'true', 'the copy is hidden from assistive technology');
      await moveTo(t, gear.x + 20, gear.y + gear.height - 10);
      equal(await evaluate(`(() => { const el = document.querySelector('[data-testid="packing-copy"]'); const c = getComputedStyle(el); const r = el.getBoundingClientRect(); return [el.matches(':popover-open'), c.pointerEvents, el.textContent]; })()`), [true, 'none', 'Shirt'], 'the copy is open in the top layer, takes no pointer and shows the card');
      const copy = await boxOf('packing-copy');
      equal([Math.round(copy.x - card.x), Math.round(copy.y - card.y)], [Math.round(gear.x + 20 - x), Math.round(gear.y + gear.height - 10 - y)], 'the copy moved from the card as far as the pointer did');
      equal([await shown(evaluate, 'packing'), await evaluate(`document.querySelector('[data-testid="packing-list-Gear"] [data-testid="packing-Shirt-drop"]') !== null`)], ['Clothes: Shirt Socks | Gear: Tent', true], 'the card stays in Clothes, dimmed, holding the pointer, while its place in Gear shows where it would drop');
      const tree = await t.carrierCall('Accessibility.getFullAXTree', {});
      const handles = tree.nodes.filter((node) => !node.ignored && node.name?.value === 'Move Shirt');
      equal([handles.length, await evaluate(`document.activeElement?.dataset.testid ?? null`), await evaluate(`document.activeElement?.closest('[aria-hidden="true"]') ?? null`)], [1, 'packing-Shirt-handle', null], 'the pressed handle keeps focus and stays in the accessibility tree, outside anything hidden from it');
      equal(await text('packing-value'), 'Clothes: Shirt Socks | Gear: Tent | ', 'nothing asked during the drag');
      await lift(t, gear.x + 20, gear.y + gear.height - 10);
      equal([await text('packing-value'), await evaluate(`document.querySelector('[data-testid="packing-copy"]').matches(':popover-open')`)], ['Clothes: Socks | Gear: Tent Shirt | drag Shirt Clothes Gear 1', false], 'one change on the lift, and the copy is gone');
      const [sx, sy] = await centre(boxOf, 'packing-Socks-handle');
      const into = await boxOf('packing-list-Gear');
      await press(t, sx, sy);
      await moveTo(t, into.x + 20, into.y + into.height - 10);
      await t.wait(150);
      equal(await heard(evaluate), 'Socks, Gear, position 3 of 3.', 'a first move that already crosses into Gear is heard as the move, as upstream\'s live region reads its pickup and move');
      await rawKey(t, 'Escape', 27);
      await lift(t, into.x + 20, into.y + into.height - 10);
      equal(await text('packing-value'), 'Clothes: Socks | Gear: Tent Shirt | drag Shirt Clothes Gear 1', 'Escape put Socks back');
      equal(await counts(evaluate), '1 0', 'the drag asked for its change once, and its lift pressed no Done');
    },
  },
  {
    name: 'Transfer a cross-list keyboard drop the owner refuses puts the card back with focus on its handle and says it moved back',
    async run({ tap, focus, key, focusedId, evaluate, wait, equal }) {
      await tap('page-transfer');
      await tap('packing-refuse');
      await focus('packing-Shirt-handle');
      await key('packing-Shirt-handle', ' ');
      await key('packing-Shirt-handle', 'ArrowRight');
      await key('packing-Shirt-handle', 'Enter');
      await wait(160);
      equal([await shown(evaluate, 'packing'), await focusedId(), await heard(evaluate)], ['Clothes: Shirt Socks | Gear: Tent', 'packing-Shirt-handle', 'Moved Shirt back to Clothes, position 1 of 2.'], 'Shirt is back in Clothes, its handle focused');
    },
  },
  {
    name: 'Transfer a move from code into a list the lists lack makes that list, as upstream\'s move does',
    async run({ tap, text, evaluate, equal }) {
      await tap('page-transfer');
      await tap('packing-archive');
      equal([await text('packing-value'), await counts(evaluate)], ['Clothes: Socks | Gear: Tent | Archive: Shirt | imperative Shirt Clothes Archive 0', '1 0'], 'Shirt is in a new Archive list');
    },
  },
  {
    name: 'Transfer a drag ends at once when the owner removes the card it holds or the list under it, closing the copy, and the next Escape reaches the page',
    async run(t) {
      const { tap, boxOf, text, focus, evaluate, equal } = t;
      const open = () => evaluate(`document.querySelector('[data-testid="packing-copy"]').matches(':popover-open')`);
      await tap('page-transfer');
      for (const [card, remove] of [['Shirt', 'packing-remove'], ['Socks', 'packing-remove-gear']]) {
        const [x, y] = await centre(boxOf, `packing-${card}-handle`);
        const gear = await boxOf('packing-list-Gear');
        await press(t, x, y);
        await moveTo(t, gear.x + 20, gear.y + gear.height - 10);
        equal(await open(), true, `the copy of ${card} is open before ${remove}`);
        await click(evaluate, remove);
        await t.wait(40);
        equal(await open(), false, `${remove} closed the copy at once`);
        await lift(t, gear.x + 20, gear.y + gear.height - 10);
        equal(await counts(evaluate), '0 0', `the lift after ${remove} asked nothing`);
        await focus('packing-Socks-handle');
        const before = Number(await text('packing-escapes'));
        await rawKey(t, 'Escape', 27);
        equal(Number(await text('packing-escapes')), before + 1, `the first Escape after ${remove} reached the page`);
      }
    },
  },
  {
    name: 'Transfer a second finger or a mouse press while a touch drags a card leaves the drag to the first finger',
    async run(t) {
      const { tap, boxOf, text, evaluate, carrierCall, wait, equal } = t;
      await tap('page-transfer');
      const cases = [['Shirt', 'Socks', 'finger', 'Clothes: Socks | Gear: Tent Shirt | drag Shirt Clothes Gear 1', '1 0'], ['Socks', 'Tent', 'mouse', 'Clothes:  | Gear: Tent Shirt Socks | drag Socks Clothes Gear 2', '2 0']];
      for (const [card, other, second, lists, asked] of cases) {
        await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
        await wait(30);
        const [x, y] = await centre(boxOf, `packing-${card}-handle`);
        const gear = await boxOf('packing-list-Gear');
        const at = { x: gear.x + 20, y: gear.y + gear.height - 10, id: 1 };
        await touch(carrierCall, 'touchStart', [{ x, y, id: 1 }]);
        await wait(30);
        await touch(carrierCall, 'touchMove', [at]);
        await wait(30);
        const [ox, oy] = await centre(boxOf, `packing-${other}-handle`);
        if (second === 'finger') await touch(carrierCall, 'touchStart', [at, { x: ox, y: oy, id: 2 }]);
        else await mouse(carrierCall, 'mousePressed', ox, oy);
        await wait(30);
        await touch(carrierCall, 'touchEnd', []);
        await wait(30);
        if (second === 'mouse') await lift(t, ox, oy);
        await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
        equal([await text('packing-value'), await counts(evaluate)], [lists, asked], `the first finger dropped ${card} in Gear once, with a second ${second} on ${other}`);
      }
    },
  },
  {
    name: 'Transfer Escape during a drag puts the card back wherever focus is, a touch drags a card, and right to left Left goes to the next list',
    async run(t) {
      const { tap, boxOf, text, focus, key, carrierCall, wait, evaluate, equal } = t;
      await tap('page-transfer-board');
      const [x, y] = await centre(boxOf, 'rules-Search-handle');
      const done = await boxOf('rules-list-Done');
      await press(t, x, y);
      await moveTo(t, done.x + 20, done.y + 40);
      await t.evaluate(`void document.querySelector('[data-testid="rules-rtl"]').focus()`);
      await rawKey(t, 'Escape', 27);
      await lift(t, done.x + 20, done.y + 40);
      equal(await text('rules-value'), 'Todo: Search Billing Login | Doing: Onboarding | Done:  | ', 'Escape put Search back and the lift asked nothing');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await wait(20);
      const [tx, ty] = await centre(boxOf, 'rules-Login-handle');
      const doing = await boxOf('rules-list-Doing');
      await touch(carrierCall, 'touchStart', [{ x: tx, y: ty, id: 1 }]);
      await wait(20);
      await touch(carrierCall, 'touchMove', [{ x: doing.x + 20, y: doing.y + doing.height - 10, id: 1 }]);
      await wait(20);
      await touch(carrierCall, 'touchEnd', [{ x: doing.x + 20, y: doing.y + doing.height - 10, id: 1 }]);
      await wait(20);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      equal(await text('rules-value'), 'Todo: Search Billing | Doing: Onboarding Login | Done:  | drag Login Todo Doing 1', 'a touch dragged Login into Doing');
      await tap('rules-rtl');
      await focus('rules-Onboarding-handle');
      await key('rules-Onboarding-handle', ' ');
      await key('rules-Onboarding-handle', 'ArrowLeft');
      equal(await shown(evaluate, 'rules'), 'Todo: Search Billing | Doing: Login | Done: Onboarding', 'right to left, Left went on to Done');
      await key('rules-Onboarding-handle', 'Escape');
    },
  },
  {
    name: 'Transfer picks up, moves and drops as upstream\'s createTransfer over every session in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-transfer-corpus');
      const wrong = [];
      const CHUNK = 50;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="transfer-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 5).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="transfer-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row[5]) wrong.push(`${JSON.stringify(row.slice(0, 5))}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(row[5])}`); });
      }
      equal(wrong.slice(0, 5), [], `sessions that differ from upstream's, ${wrong.length} of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Transfer moves a card out of a list of 2,000 with the keyboard and with a mouse',
    async run(t) {
      const { tap, focus, key, text, boxOf, evaluate, equal } = t;
      await tap('page-transfer-size');
      await tap('transfer-size-build');
      await focus('big-L0-handle');
      await key('big-L0-handle', ' ');
      await key('big-L0-handle', 'ArrowRight');
      await key('big-L0-handle', ' ');
      equal(await text('transfer-size-value'), 'Left 1999 Right 2 Right', 'the keyboard moved L0 to Right');
      const [x, y] = await centre(boxOf, 'big-L1-handle');
      const right = await boxOf('big-list-Right');
      await press(t, x, y);
      await moveTo(t, right.x + 20, right.y + 30);
      await lift(t, right.x + 20, right.y + 30);
      equal(await text('transfer-size-value'), 'Left 1998 Right 3 Right', 'the mouse moved L1 to Right, and nothing was refused');
      await tap('transfer-size-spread');
      const list = (id) => evaluate(`document.querySelector('[data-testid="${id}"]').closest('[role="list"]').getAttribute('aria-label')`);
      await focus('big-item0-0-handle');
      await key('big-item0-0-handle', ' ');
      await key('big-item0-0-handle', 'ArrowRight');
      await key('big-item0-0-handle', ' ');
      equal(await list('big-item0-0'), 'list1', 'in forty lists of fifty, Right moved item0-0 to the next list');
      const [cx, cy] = await centre(boxOf, 'big-item0-1-handle');
      const next = await boxOf('big-list-list1');
      await press(t, cx, cy);
      await moveTo(t, next.x + 20, next.y + 30);
      await lift(t, next.x + 20, next.y + 30);
      equal(await list('big-item0-1'), 'list1', 'the mouse moved item0-1 to the next list, and nothing was refused');
    },
  },
  {
    name: 'Transfer pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-transfer-board');
      equal(await findings(), [], 'findings on the board page');
      equal(await largestText('the transfer board page'), [], 'largest text size findings on the board page');
    },
  },
  {
    name: 'WebKit: Transfer a mouse drag moves a card into another list in one change',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-transfer');
      const a = await page.locator('[data-testid="packing-Shirt-handle"]').boundingBox();
      const b = await page.locator('[data-testid="packing-list-Gear"]').boundingBox();
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + 20, b.y + b.height - 10, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      equal(await page.locator('[data-testid="packing-value"]').textContent(), 'Clothes: Socks | Gear: Tent Shirt | drag Shirt Clothes Gear 1', 'the lists after the drag');
    },
  },
];
