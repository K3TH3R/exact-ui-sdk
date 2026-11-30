import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./reorder-corpus.json', import.meta.url), 'utf8'));
const mouse = (carrierCall, type, x, y, extra = {}) => carrierCall('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.held ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : extra.held || type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: extra.pointerType ?? 'mouse' });
const press = async ({ carrierCall, wait }, x, y, pointerType) => { await mouse(carrierCall, 'mouseMoved', x, y, { pointerType }); await mouse(carrierCall, 'mousePressed', x, y, { pointerType }); await wait(20); };
const moveTo = async ({ carrierCall, wait }, x, y, pointerType) => { await mouse(carrierCall, 'mouseMoved', x, y, { held: true, pointerType }); await wait(20); };
const lift = async ({ carrierCall, wait }, x, y, pointerType) => { await mouse(carrierCall, 'mouseReleased', x, y, { pointerType }); await wait(20); };
const touch = (carrierCall, type, points) => carrierCall('Input.dispatchTouchEvent', { type, touchPoints: points });
const rawKey = async ({ carrierCall, wait }, key, code) => { for (const type of ['rawKeyDown', 'keyUp']) await carrierCall('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); await wait(30); };
const shown = (evaluate, id) => evaluate(`[...document.querySelectorAll('[data-testid="${id}"] [role="option"]')].map((el, i) => [Number(getComputedStyle(el).order), el.textContent]).sort((a, b) => a[0] - b[0]).map(([, name]) => name).join(',')`);
const finger = async ({ carrierCall, wait }, type, points) => { await touch(carrierCall, type, points); await wait(30); };
const touchOn = async ({ carrierCall, wait }, points) => { await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: points }); await wait(40); };
const logPointer = (evaluate) => evaluate(`(() => { window.__pointer = []; for (const type of ['lostpointercapture', 'pointerup', 'pointercancel']) document.addEventListener(type, (e) => window.__pointer.push(type + ' ' + e.pointerType), true); })()`);
const centre = async (boxOf, testId) => { const b = await boxOf(testId); return [b.x + b.width / 2, b.y + b.height / 2]; };
const heard = (evaluate) => evaluate(`document.querySelector('[data-testid="reorder-announcements-assertive"]')?.textContent ?? ''`);
const seasons = async (text) => (await text('seasons-value')).replaceAll(', ', ',');
const click = (evaluate, testId) => evaluate(`void document.querySelector('[data-testid="${testId}"]').click()`);

export default [
  {
    name: 'Reorder Space picks an item up, the arrows move it, Space drops it in one change, and focus stays on it while the list moves it',
    async run(t) {
      const { tap, focus, key, text, attribute, focusedId, evaluate, wait, equal } = t;
      await tap('page-reorder');
      await focus('seasons-Spring');
      await key('seasons-Spring', ' ');
      equal(await attribute('seasons-Spring', 'aria-selected'), 'true', 'the picked-up item is selected');
      await wait(150);
      equal(await heard(evaluate), 'Picked up Spring, position 1 of 4.', 'the pickup is announced');
      await key('seasons-Spring', 'ArrowDown');
      await key('seasons-Spring', 'ArrowDown');
      equal([await shown(evaluate, 'seasons'), await focusedId()], ['Summer,Autumn,Spring,Winter', 'seasons-Spring'], 'the draft order shows as it moves, with focus on the moved item');
      equal(await seasons(text), 'Spring,Summer,Autumn,Winter 0 ', 'nothing asked for while it moves');
      await key('seasons-Spring', ' ');
      equal(await seasons(text), 'Summer,Autumn,Spring,Winter 1 move-key', 'one change on the drop, from a key');
      await wait(150);
      equal([await heard(evaluate), await attribute('seasons-Spring', 'aria-selected'), await focusedId()], ['Dropped Spring at position 3 of 4.', 'false', 'seasons-Spring'], 'the drop is announced and the item let go, with focus on it');
    },
  },
  {
    name: 'Reorder Home and End move the item to either end and the arrows stop there, Escape puts it back with no change, and Tab puts it back and moves on',
    async run(t) {
      const { tap, focus, key, text, focusedId, evaluate, wait, equal } = t;
      await tap('page-reorder');
      await focus('seasons-Autumn');
      await key('seasons-Autumn', ' ');
      await key('seasons-Autumn', 'Home');
      equal(await shown(evaluate, 'seasons'), 'Autumn,Spring,Summer,Winter', 'Home moves it to the start');
      await key('seasons-Autumn', 'ArrowUp');
      equal(await shown(evaluate, 'seasons'), 'Autumn,Spring,Summer,Winter', 'ArrowUp at the start stays');
      await key('seasons-Autumn', 'End');
      equal(await shown(evaluate, 'seasons'), 'Spring,Summer,Winter,Autumn', 'End moves it to the end');
      await key('seasons-Autumn', 'Escape');
      equal([await shown(evaluate, 'seasons'), await seasons(text), await text('seasons-escapes'), await focusedId()], ['Spring,Summer,Autumn,Winter', 'Spring,Summer,Autumn,Winter 0 ', '0', 'seasons-Autumn'], 'Escape put it back, asked nothing, kept the key from the page and left focus on it');
      await wait(150);
      equal(await heard(evaluate), 'Moved Autumn back to position 3 of 4.', 'putting it back is announced');
      await key('seasons-Autumn', ' ');
      await key('seasons-Autumn', 'ArrowUp');
      await rawKey(t, 'Tab', 9);
      equal([await shown(evaluate, 'seasons'), await seasons(text), await focusedId() === 'seasons-Autumn'], ['Spring,Summer,Autumn,Winter', 'Spring,Summer,Autumn,Winter 0 ', false], 'Tab put it back and moved focus on');
    },
  },
  {
    name: 'Reorder the arrows move focus between items until one is picked up, and other keys are swallowed while it is up',
    async run(t) {
      const { tap, focus, key, focusedId, evaluate, equal } = t;
      await tap('page-reorder');
      await focus('seasons-Spring');
      await key('seasons-Spring', 'ArrowDown');
      equal(await focusedId(), 'seasons-Summer', 'ArrowDown moved focus');
      await key('seasons-Summer', 'ArrowDown');
      await key('seasons-Autumn', ' ');
      await key('seasons-Autumn', 'ArrowRight');
      await key('seasons-Autumn', 'Control+ArrowDown');
      equal([await focusedId(), await shown(evaluate, 'seasons')], ['seasons-Autumn', 'Spring,Summer,Autumn,Winter'], 'ArrowRight and Control+ArrowDown moved nothing and left focus on the item');
      await key('seasons-Autumn', 'Escape');
    },
  },
  {
    name: 'Reorder a disabled item can\'t be picked up but others move past it, and a refused change puts the item back and says so',
    async run(t) {
      const { tap, focus, key, text, attribute, evaluate, wait, equal } = t;
      await tap('page-reorder');
      await focus('seasons-Summer');
      await key('seasons-Summer', ' ');
      equal(await attribute('seasons-Summer', 'aria-selected'), 'false', 'the disabled item is not picked up');
      await focus('seasons-Spring');
      await key('seasons-Spring', ' ');
      await key('seasons-Spring', 'ArrowDown');
      await key('seasons-Spring', ' ');
      equal(await seasons(text), 'Summer,Spring,Autumn,Winter 1 move-key', 'another item moved past the disabled one');
      await tap('seasons-refuse');
      await focus('seasons-Spring');
      await key('seasons-Spring', ' ');
      await key('seasons-Spring', 'ArrowDown');
      await key('seasons-Spring', ' ');
      await wait(150);
      equal([await shown(evaluate, 'seasons'), await seasons(text), await heard(evaluate)], ['Summer,Spring,Autumn,Winter', 'Summer,Spring,Autumn,Winter 2 move-key', 'Moved Spring back to position 2 of 4.'], 'the refused drop asked once, shows the old order and says the item went back');
    },
  },
  {
    name: 'Reorder Winter to top commits at once as a call from code, and asks nothing when it is already there',
    async run({ tap, text, equal }) {
      await tap('page-reorder');
      await tap('seasons-top');
      equal(await seasons(text), 'Winter,Spring,Summer,Autumn 1 imperative', 'the move from code');
      await tap('seasons-top');
      equal(await seasons(text), 'Winter,Spring,Summer,Autumn 1 none', 'nothing asked for a move to where it is');
    },
  },
  {
    name: 'Reorder a mouse drag past the threshold picks the item up, reorders by the items\' middles, keeps it under the pointer and drops in one change',
    async run(t) {
      const { tap, boxOf, text, attribute, evaluate, equal } = t;
      await tap('page-reorder');
      const [x, y] = await centre(boxOf, 'seasons-Spring');
      const spring = await boxOf('seasons-Spring');
      const autumn = await boxOf('seasons-Autumn');
      await press(t, x, y);
      await moveTo(t, x, y + 2);
      equal(await attribute('seasons-Spring', 'aria-selected'), 'false', 'a move of 2 px picks nothing up');
      await moveTo(t, x + 5, autumn.y + autumn.height / 2 + 4);
      equal([await shown(evaluate, 'seasons'), await attribute('seasons-Spring', 'aria-selected')], ['Summer,Autumn,Spring,Winter', 'true'], 'past the middles of Summer and Autumn');
      await t.wait(150);
      equal(await heard(evaluate), 'Spring, position 3 of 4.', 'a first move that already reorders is heard as the move, as upstream\'s live region reads its pickup and move');
      const placed = await boxOf('seasons-Spring');
      equal([Math.round(placed.x - spring.x), Math.round(placed.y + placed.height / 2 - (autumn.y + autumn.height / 2 + 4))], [5, 0], 'the item drawn under the pointer, as far right and as low as it went');
      equal(await seasons(text), 'Spring,Summer,Autumn,Winter 0 ', 'nothing asked while dragging');
      await lift(t, x + 5, autumn.y + autumn.height / 2 + 4);
      equal(await seasons(text), 'Summer,Autumn,Spring,Winter 1 drag', 'one change on the lift, from a drag');
      equal(await evaluate(`getComputedStyle(document.querySelector('[data-testid="seasons-Spring"]')).translate`), '0px', 'the item is drawn in its place again');
      await press(t, x, y);
      await lift(t, x, y);
      equal(await seasons(text), 'Summer,Autumn,Spring,Winter 1 drag', 'a press that doesn\'t move is a click and changes nothing');
    },
  },
  {
    name: 'Reorder Escape during a drag puts the item back wherever focus is, and the window losing focus or the pointer leaving it does too',
    async run(t) {
      const { tap, boxOf, text, focusedId, evaluate, equal } = t;
      await tap('page-reorder');
      const [x, y] = await centre(boxOf, 'seasons-Spring');
      const last = await boxOf('seasons-Winter');
      await press(t, x, y);
      await moveTo(t, x, last.y + last.height - 2);
      equal(await shown(evaluate, 'seasons'), 'Summer,Autumn,Winter,Spring', 'dragged to the end');
      await t.focus('seasons-refuse');
      equal(await focusedId(), 'seasons-refuse', 'focus moved to the checkbox mid-drag');
      await rawKey(t, 'Escape', 27);
      await lift(t, x, last.y + last.height - 2);
      equal([await shown(evaluate, 'seasons'), await seasons(text), await text('seasons-escapes')], ['Spring,Summer,Autumn,Winter', 'Spring,Summer,Autumn,Winter 0 ', '0'], 'Escape put it back, the lift asked nothing and the page did not hear the key');
      for (const end of ['blur', 'leave']) {
        await press(t, x, y);
        await moveTo(t, x, last.y + last.height - 2);
        if (end === 'blur') await evaluate("void window.dispatchEvent(new Event('blur'))");
        else await evaluate(`void document.querySelector('[data-testid="seasons-Spring"]').dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerId: 1, pointerType: 'mouse', relatedTarget: null, button: -1, buttons: 1, clientX: ${x}, clientY: ${last.y + last.height - 2} }))`);
        await t.wait(20);
        await lift(t, x, last.y + last.height - 2);
        equal([await shown(evaluate, 'seasons'), await seasons(text)], ['Spring,Summer,Autumn,Winter', 'Spring,Summer,Autumn,Winter 0 '], `the ${end} put the item back with no change`);
      }
    },
  },
  {
    name: 'Reorder a touch and a pen drag an item, and the press on a checkbox inside an item checks it without picking the item up',
    async run(t) {
      const { tap, boxOf, text, carrierCall, wait, evaluate, equal } = t;
      await tap('page-reorder-group');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await wait(20);
      const [x, y] = await centre(boxOf, 'tasks-Plan');
      const draft = await boxOf('tasks-Draft');
      await touch(carrierCall, 'touchStart', [{ x, y, id: 1 }]);
      await wait(20);
      await touch(carrierCall, 'touchMove', [{ x, y: draft.y + draft.height / 2 + 4, id: 1 }]);
      await wait(20);
      await touch(carrierCall, 'touchEnd', [{ x, y: draft.y + draft.height / 2 + 4, id: 1 }]);
      await wait(20);
      equal(await text('tasks-value'), 'Draft,Plan,Review,Edit,Ship,Rest 1 ', 'a touch dragged Plan below Draft');
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      await wait(20);
      const [px, py] = await centre(boxOf, 'tasks-Plan');
      const review = await boxOf('tasks-Review');
      await press(t, px, py, 'pen');
      await moveTo(t, px, review.y + review.height / 2 + 4, 'pen');
      await lift(t, px, review.y + review.height / 2 + 4, 'pen');
      equal(await text('tasks-value'), 'Draft,Review,Plan,Edit,Ship,Rest 2 ', 'a pen dragged it below Review');
      const box = await evaluate(`(() => { const r = document.querySelector('[data-testid="tasks-Edit"] input').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
      await press(t, box[0], box[1]);
      await moveTo(t, box[0], box[1] + 80);
      await lift(t, box[0], box[1] + 80);
      equal([await shown(evaluate, 'tasks'), await text('tasks-value')], ['Draft,Review,Plan,Edit,Ship,Rest', 'Draft,Review,Plan,Edit,Ship,Rest 2 '], 'a drag from the checkbox picks nothing up');
      await press(t, box[0], box[1]);
      await lift(t, box[0], box[1]);
      equal([await shown(evaluate, 'tasks'), await text('tasks-value')], ['Draft,Review,Plan,Edit,Ship,Rest', 'Draft,Review,Plan,Edit,Ship,Rest 2 Edit'], 'a click on the checkbox checks Edit and moves nothing');
    },
  },
  {
    name: 'Reorder picking up a checked task gathers the checked ones where it is, moves them as one block, Escape puts each back, and the messages count them',
    async run(t) {
      const { tap, focus, key, text, evaluate, wait, equal } = t;
      await tap('page-reorder-group');
      await evaluate(`void document.querySelector('[data-testid="tasks-Draft"] input').click()`);
      await evaluate(`void document.querySelector('[data-testid="tasks-Ship"] input').click()`);
      equal(await text('tasks-value'), 'Plan,Draft,Review,Edit,Ship,Rest 0 Draft,Ship', 'Draft and Ship are checked');
      await focus('tasks-Ship');
      await key('tasks-Ship', ' ');
      equal(await shown(evaluate, 'tasks'), 'Plan,Review,Edit,Draft,Ship,Rest', 'the group gathered where Ship is, in list order');
      await wait(150);
      equal(await heard(evaluate), 'Picked up 2 items, position 5 of 6.', 'the pickup counts the items');
      await key('tasks-Ship', 'ArrowDown');
      await key('tasks-Ship', ' ');
      equal(await text('tasks-value'), 'Plan,Review,Edit,Rest,Draft,Ship 1 Draft,Ship', 'the group dropped as one block in one change');
      await focus('tasks-Draft');
      await key('tasks-Draft', ' ');
      await key('tasks-Draft', 'Home');
      await key('tasks-Draft', 'Escape');
      equal(await shown(evaluate, 'tasks'), 'Plan,Review,Edit,Rest,Draft,Ship', 'Escape put each back where it was');
    },
  },
  {
    name: 'Reorder in a grid Left and Right move by one, Up and Down by a row, a row past either end stays, and a drag finds its place by rows, then by the middles on the pointer\'s row',
    async run(t) {
      const { tap, focus, key, text, boxOf, evaluate, equal } = t;
      await tap('page-reorder-grid');
      await focus('photos-Beach');
      await key('photos-Beach', ' ');
      await key('photos-Beach', 'ArrowDown');
      equal(await shown(evaluate, 'photos'), 'City,Forest,Lake,Beach,Desert,Snow', 'ArrowDown moves a row');
      await key('photos-Beach', 'ArrowDown');
      equal(await shown(evaluate, 'photos'), 'City,Forest,Lake,Beach,Desert,Snow', 'a row past the end stays');
      await key('photos-Beach', 'ArrowRight');
      equal(await shown(evaluate, 'photos'), 'City,Forest,Lake,Desert,Beach,Snow', 'ArrowRight moves one');
      await key('photos-Beach', 'ArrowUp');
      equal(await shown(evaluate, 'photos'), 'City,Beach,Forest,Lake,Desert,Snow', 'ArrowUp moves a row up');
      await key('photos-Beach', 'Escape');
      const [x, y] = await centre(boxOf, 'photos-Beach');
      const desert = await boxOf('photos-Desert');
      await press(t, x, y);
      await moveTo(t, desert.x + desert.width / 2 + 6, desert.y + desert.height / 2);
      await lift(t, desert.x + desert.width / 2 + 6, desert.y + desert.height / 2);
      equal(await text('photos-value'), 'City,Forest,Lake,Desert,Beach,Snow', 'a drag onto the second row past the middle of Desert');
    },
  },
  {
    name: 'Reorder a horizontal list right to left moves forward with Left and back with Right',
    async run({ tap, focus, key, text, evaluate, equal }) {
      await tap('page-reorder-grid');
      await focus('strip-One');
      await key('strip-One', ' ');
      await key('strip-One', 'ArrowLeft');
      equal(await shown(evaluate, 'strip'), 'Two,One,Three,Four', 'Left moved One forward');
      await key('strip-One', 'ArrowRight');
      await key('strip-One', 'ArrowLeft');
      await key('strip-One', 'ArrowLeft');
      await key('strip-One', ' ');
      equal(await text('strip-value'), 'Two,Three,One,Four', 'the drop');
    },
  },
  {
    name: 'Reorder a controlled list shows the dropped order until its value arrives, without the old order between, a caller keeping the old value shows it again, and one whose value also drops an item lets go of it',
    async run(t) {
      const { tap, focus, key, text, evaluate, wait, equal } = t;
      await tap('page-reorder-controlled');
      const watch = () => evaluate(`(() => { window.__orders = []; const list = document.querySelector('[data-testid="letters"]'); window.__seen?.disconnect(); window.__seen = new MutationObserver(() => window.__orders.push([...list.querySelectorAll('[role="option"]')].map((el) => el.textContent).join(','))); window.__seen.observe(list, { childList: true, subtree: true, characterData: true }); })()`);
      const orders = () => evaluate('window.__orders');
      await tap('mode-later');
      await focus('letters-a');
      await key('letters-a', ' ');
      await key('letters-a', 'ArrowDown');
      await watch();
      await key('letters-a', ' ');
      await wait(100);
      equal(await text('letters-value'), 'b,a,c,d 1', 'the value arrived 50 ms later');
      equal((await orders()).filter((o) => o.startsWith('a')).length > 0, true, 'a value that arrives after a task shows the old order until it lands, as upstream\'s draft gives way a task after the drop');
      await tap('mode-refuse');
      await focus('letters-c');
      await key('letters-c', ' ');
      await key('letters-c', 'Home');
      await key('letters-c', ' ');
      await wait(150);
      equal([await shown(evaluate, 'letters'), await heard(evaluate)], ['b,a,c,d', 'Moved c back to position 3 of 4.'], 'a caller that keeps its value shows it again a task later, and the drop says it went back');
      await tap('mode-drop-d');
      await focus('letters-a');
      await key('letters-a', ' ');
      await key('letters-a', 'ArrowUp');
      await key('letters-a', ' ');
      await wait(150);
      equal([await shown(evaluate, 'letters'), await text('letters-value'), await heard(evaluate)], ['a,b,c', 'a,b,c 3', 'Dropped a at position 1 of 4.'], 'the new value without d shows, nothing is held, and the earlier refusal settled once, so only this drop is announced');
      await tap('mode-keep');
      await focus('letters-c');
      await key('letters-c', ' ');
      await watch();
      await key('letters-c', 'ArrowUp');
      await key('letters-c', ' ');
      await wait(150);
      equal([await shown(evaluate, 'letters'), (await orders()).filter((o) => o === 'a,b,c')], ['a,c,b', []], 'a caller keeping the value at once shows no old order between');
    },
  },
  {
    name: 'Reorder an item the owner removes mid-drag stays removed when the drag drops, and an order the owner reverses keeps the moved item where it was put',
    async run(t) {
      const { tap, boxOf, text, focus, key, evaluate, equal } = t;
      await tap('page-reorder');
      const [x, y] = await centre(boxOf, 'seasons-Spring');
      const summer = await boxOf('seasons-Summer');
      await press(t, x, y);
      await moveTo(t, x, summer.y + summer.height / 2 + 4);
      equal(await shown(evaluate, 'seasons'), 'Summer,Spring,Autumn,Winter', 'Spring dragged below Summer');
      await click(evaluate, 'seasons-remove');
      equal(await shown(evaluate, 'seasons'), 'Summer,Spring,Winter', 'Autumn went from the draft');
      await lift(t, x, summer.y + summer.height / 2 + 4);
      equal(await seasons(text), 'Summer,Spring,Winter 1 drag', 'the drop asks for the order without the removed item');
      await focus('seasons-Spring');
      await key('seasons-Spring', ' ');
      await key('seasons-Spring', 'ArrowDown');
      equal(await shown(evaluate, 'seasons'), 'Summer,Winter,Spring', 'Spring moved below Winter');
      await click(evaluate, 'seasons-reverse');
      equal(await shown(evaluate, 'seasons'), 'Winter,Summer,Spring', 'the owner reversed the order and Spring stays last, where the user put it');
      await key('seasons-Spring', ' ');
      equal(await seasons(text), 'Winter,Summer,Spring 2 move-key', 'the drop commits it among the owner\'s order');
    },
  },
  {
    name: 'Reorder an item picked up and moved nowhere follows the owner\'s new order, as upstream\'s unmoved draft does',
    async run({ tap, focus, key, evaluate, equal }) {
      await tap('page-reorder');
      await focus('seasons-Winter');
      await key('seasons-Winter', ' ');
      await key('seasons-Winter', 'ArrowDown');
      await click(evaluate, 'seasons-reverse');
      equal(await shown(evaluate, 'seasons'), 'Winter,Autumn,Summer,Spring', 'Winter, which an ArrowDown at the end left where it was, takes its place in the reversed order');
      await key('seasons-Winter', 'Escape');
    },
  },
  {
    name: 'Reorder a fast touch straight past the last item\'s middle drops once, the pressed item keeping its pointer while the list reorders',
    async run(t) {
      const { tap, boxOf, text, attribute, evaluate, carrierCall, equal } = t;
      await tap('page-reorder');
      await touchOn(t, 1);
      const [x, y] = await centre(boxOf, 'seasons-Spring');
      const [wx, wy] = await centre(boxOf, 'seasons-Winter');
      await logPointer(evaluate);
      await finger(t, 'touchStart', [{ x, y, id: 1 }]);
      await finger(t, 'touchMove', [{ x: wx, y: wy + 4, id: 1 }]);
      equal([await attribute('seasons-Spring', 'aria-selected'), await shown(evaluate, 'seasons')], ['true', 'Summer,Autumn,Winter,Spring'], 'Spring is up and drawn last');
      await finger(t, 'touchEnd', []);
      await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      equal([await text('seasons-value'), (await evaluate('window.__pointer'))[0]], ['Summer, Autumn, Winter, Spring 1 drag', 'pointerup touch'], 'one change at the lift, which came before any lost capture');
    },
  },
  {
    name: 'Reorder a second finger or a mouse press while a touch drags an item leaves the drag to the first finger',
    async run(t) {
      const { tap, boxOf, text, carrierCall, equal } = t;
      await tap('page-reorder');
      for (const [held, past, other, second, after] of [['Spring', 'Winter', 'Summer', 'finger', 'Summer, Autumn, Winter, Spring 1 drag'], ['Autumn', 'Spring', 'Winter', 'mouse', 'Summer, Winter, Spring, Autumn 2 drag']]) {
        await touchOn(t, 2);
        const [x, y] = await centre(boxOf, `seasons-${held}`);
        const [px, py] = await centre(boxOf, `seasons-${past}`);
        const [ox, oy] = await centre(boxOf, `seasons-${other}`);
        await finger(t, 'touchStart', [{ x, y, id: 1 }]);
        await finger(t, 'touchMove', [{ x: px, y: py + 4, id: 1 }]);
        if (second === 'finger') await finger(t, 'touchStart', [{ x: px, y: py + 4, id: 1 }, { x: ox, y: oy, id: 2 }]);
        else await mouse(carrierCall, 'mousePressed', ox, oy);
        await finger(t, 'touchEnd', []);
        if (second === 'mouse') await lift(t, ox, oy);
        await carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
        equal(await text('seasons-value'), after, `the first finger dropped ${held} once, with a second ${second} on ${other}`);
      }
    },
  },
  {
    name: 'Reorder removing the held item mid-drag ends the drag, and the next Escape reaches the page',
    async run(t) {
      const { tap, boxOf, text, attribute, focus, key, evaluate, wait, equal } = t;
      await tap('page-reorder');
      const [x, y] = await centre(boxOf, 'seasons-Autumn');
      await press(t, x, y);
      await moveTo(t, x + 8, y);
      equal(await attribute('seasons-Autumn', 'aria-selected'), 'true', 'Autumn is up');
      await click(evaluate, 'seasons-remove');
      await wait(40);
      await lift(t, x + 8, y);
      await focus('seasons-top');
      await key('seasons-top', 'Escape');
      equal([await text('seasons-escapes'), await text('seasons-value')], ['1', 'Spring, Summer, Winter 0 '], 'the first Escape after the lift reached the page, and nothing was asked');
    },
  },
  {
    name: 'Reorder a new pen press ends a pen drag that missed its release without committing it and picks up the item it pressed',
    async run({ tap, text, attribute, evaluate, equal }) {
      await tap('page-reorder');
      const pen = (type, id, pointerId, dy) => `(() => { const el = document.querySelector('[data-testid="${id}"]'); const r = el.getBoundingClientRect(); el.dispatchEvent(new PointerEvent('${type}', { bubbles: true, isPrimary: true, pointerId: ${pointerId}, pointerType: 'pen', clientX: r.x + 10, clientY: r.y + r.height / 2 + ${dy}, button: ${type === 'pointermove' ? -1 : 0}, buttons: 1 })); })()`;
      await evaluate(pen('pointerdown', 'seasons-Spring', 41, 0));
      await evaluate(pen('pointermove', 'seasons-Spring', 41, 20));
      equal(await attribute('seasons-Spring', 'aria-selected'), 'true', 'the first pen picked Spring up');
      await evaluate(pen('pointerdown', 'seasons-Autumn', 42, 0));
      await evaluate(pen('pointermove', 'seasons-Autumn', 42, 20));
      equal([await attribute('seasons-Autumn', 'aria-selected'), await attribute('seasons-Spring', 'aria-selected'), await text('seasons-value')], ['true', 'false', 'Spring, Summer, Autumn, Winter 0 '], 'the new pen press put Spring back, asked nothing and picked Autumn up');
    },
  },
  {
    name: 'Reorder Space on a checkbox inside an item checks it and leaves the item where it is',
    async run({ tap, text, attribute, evaluate, carrierCall, wait, equal }) {
      await tap('page-reorder-group');
      await evaluate(`void document.querySelector('[data-testid="tasks-Draft"] input').focus()`);
      await carrierCall('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' });
      await carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
      await wait(160);
      equal([await text('tasks-value'), await attribute('tasks-Draft', 'aria-selected')], ['Plan,Draft,Review,Edit,Ship,Rest 0 Draft', 'false'], 'Space checked Draft and picked nothing up');
    },
  },
  {
    name: 'Reorder a controlled list whose value arrives from a keyed change task keeps the dropped order shown throughout and announces the drop',
    async run(t) {
      const { tap, focus, key, text, evaluate, wait, equal } = t;
      await tap('page-reorder-controlled');
      await tap('mode-soon');
      await focus('letters-a');
      await key('letters-a', ' ');
      await key('letters-a', 'ArrowDown');
      await evaluate(`(() => { window.__orders = []; const list = document.querySelector('[data-testid="letters"]'); new MutationObserver(() => window.__orders.push([...list.querySelectorAll('[role="option"]')].map((el) => el.textContent).join(','))).observe(list, { childList: true, subtree: true, characterData: true }); })()`);
      await key('letters-a', ' ');
      await wait(170);
      equal([await text('letters-value'), (await evaluate('window.__orders')).filter((o) => o !== 'b,a,c,d'), await heard(evaluate)], ['b,a,c,d 1', [], 'Dropped a at position 2 of 4.'], 'the value arrived after the drop\'s commit, the old order never showed, and the drop was announced');
    },
  },
  {
    name: 'Reorder picks up, moves and drops as upstream\'s createReorder over every session in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-reorder-corpus');
      const wrong = [];
      const CHUNK = 50;
      for (let at = 0; at < CORPUS.cases.length; at += CHUNK) {
        const chunk = CORPUS.cases.slice(at, at + CHUNK);
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="reorder-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 8).join('\u001f')).join('\u001c'))})`);
        const got = await evaluate(`[...document.querySelectorAll('[data-testid^="reorder-corpus-"]')].map((el) => el.textContent)`);
        equal(got.length, chunk.length, `the number of answers from ${at}`);
        chunk.forEach((row, i) => { if (got[i] !== row[8]) wrong.push(`${JSON.stringify(row.slice(0, 8))}: ${JSON.stringify(got[i])} where upstream gives ${JSON.stringify(row[8])}`); });
      }
      equal(wrong.slice(0, 5), [], `sessions that differ from upstream's, ${wrong.length} of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Reorder picks up, moves and drops an item in a list of 6,000 with the keyboard and with a mouse, and two selected items as one block',
    async run(t) {
      const { tap, focus, key, text, boxOf, equal } = t;
      await tap('page-reorder-size');
      await tap('reorder-size-build');
      await focus('rows-row0');
      await key('rows-row0', ' ');
      await key('rows-row0', 'ArrowDown');
      await key('rows-row0', 'End');
      await key('rows-row0', ' ');
      equal(await text('reorder-size-value'), '6000 moved 5999', 'the keyboard moved the first row to the end');
      const [x, y] = await centre(boxOf, 'rows-row1');
      const next = await boxOf('rows-row3');
      await press(t, x, y);
      await moveTo(t, x, next.y + next.height / 2 + 4);
      await lift(t, x, next.y + next.height / 2 + 4);
      equal(await text('reorder-size-value'), '6000 moved 5999', 'the mouse moved a row, and nothing was refused');
      equal(await t.evaluate(`[...document.querySelectorAll('[data-testid="rows"] [role="option"]')].slice(0, 3).map((el) => el.textContent).join(',')`), 'row2,row3,row1', 'row1 dropped below row3');
      await tap('reorder-size-build');
      await tap('reorder-size-group');
      const [gx, gy] = await centre(boxOf, 'rows-row0');
      const past = await boxOf('rows-row3');
      await press(t, gx, gy);
      await moveTo(t, gx, past.y + past.height / 2 + 4);
      await lift(t, gx, past.y + past.height / 2 + 4);
      equal([await text('reorder-size-value'), await t.evaluate(`[...document.querySelectorAll('[data-testid="rows"] [role="option"]')].slice(0, 6).map((el) => el.textContent).join(',')`)], ['6000 moved 3', 'row1,row2,row3,row0,row5,row4'], 'row0 and row5, selected, dropped together below row3, and nothing was refused');
    },
  },
  {
    name: 'Reorder pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-reorder');
      equal(await findings(), [], 'findings on the seasons page');
      equal(await largestText('the reorder page'), [], 'largest text size findings on the seasons page');
    },
  },
  {
    name: 'WebKit: Reorder a mouse drag moves an item and drops it in one change',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-reorder');
      const a = await page.locator('[data-testid="seasons-Spring"]').boundingBox();
      const b = await page.locator('[data-testid="seasons-Autumn"]').boundingBox();
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(a.x + a.width / 2, b.y + b.height / 2 + 4, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      equal((await page.locator('[data-testid="seasons-value"]').textContent()).replaceAll(', ', ','), 'Summer,Autumn,Spring,Winter 1 drag', 'the order after the drag');
    },
  },
];
