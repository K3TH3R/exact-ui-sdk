import { readFileSync } from 'node:fs';

const TIPS = JSON.parse(readFileSync(new URL('./tooltip-corpus.json', import.meta.url), 'utf8'));
const tipLines = (c) => ['reset', ...c.steps.map(([at, kind, id]) => [at, kind, id || '-', id ? c.delay[id] : 0, c.closeDelay, id && TIPS.tooltips[id].toggleable ? 1 : 0, id && !TIPS.tooltips[id].closeOnPress ? 0 : 1].join(' '))];
const tipMismatches = (answers) => TIPS.cases.flatMap((c, n) => c.steps.map(([at, kind, id, expected], i) => [n, i, at, kind, id, expected, answers[n][i]]).filter(([, , , , , expected, answer]) => answer !== expected).slice(0, 1).map(([n, i, at, kind, id, expected, answer]) => `case ${n} step ${i} (${at} ms ${kind} ${id}) gave ${answer}, expected ${expected}`));
const pick = (element, keys) => element && Object.fromEntries(keys.map((key) => [key, key === 'states' ? element.states : element[key]]));

export default [
  {
    name: 'Tooltip describes a trigger with a name of its own before it opens and while it is open, where it is a tooltip named by its text, and writes no open state on the trigger',
    async run({ tap, hover, wait, ax, elements, findings, attribute, equal }) {
      await tap('page-tooltip');
      equal(pick(await ax('save'), ['role', 'name', 'description']), { role: 'button', name: 'Save', description: 'Save your changes' }, 'Save before its tooltip opens');
      equal(await findings(), [], 'findings while every tooltip is closed');
      await hover('save');
      await wait(150);
      equal((await elements()).filter((e) => e.role === 'tooltip').map((e) => [e.testId, e.name]), [['save-tip', 'Save your changes']], 'the open tooltips');
      equal(pick(await ax('save'), ['role', 'name', 'description']), { role: 'button', name: 'Save', description: 'Save your changes' }, 'Save while its tooltip is open');
      equal([await attribute('save', 'aria-expanded'), await attribute('save', 'aria-haspopup'), await attribute('save', 'aria-labelledby')], [null, null, null], 'open state and naming on Save');
      equal(await findings(), [], 'findings while the Save tooltip is open');
    },
  },
  {
    name: 'Tooltip names an icon trigger that has no name of its own and adds no description to it, and an icon Button named by its label keeps that name',
    async run({ tap, ax, equal }) {
      await tap('page-tooltip');
      for (const [id, name] of [['bold', 'Bold'], ['italic', 'Italic'], ['underline', 'Underline']]) {
        equal(pick(await ax(id), ['role', 'name', 'description']), { role: 'button', name, description: undefined }, `the icon trigger named ${name}`);
      }
      equal(pick(await ax('info'), ['role', 'name', 'description']), { role: 'button', name: 'About billing', description: 'Billing runs on the first of the month.' }, 'the info trigger with a name of its own');
      equal(pick(await ax('rename'), ['role', 'name', 'description']), { role: 'button', name: 'Rename session', description: undefined }, 'the icon Button whose label its tooltip repeats');
    },
  },
  {
    name: 'Tooltip content stays out of sight and out of the accessibility tree while closed, whatever its display, and still describes its trigger',
    async run({ tap, hover, wait, visible, exposed, attribute, ax, equal }) {
      await tap('page-tooltip');
      equal([await visible('save-tip'), await exposed('save-tip'), await attribute('save-tip', 'role')], [false, false, 'tooltip'], 'the closed Save tooltip');
      await hover('save');
      await wait(150);
      equal([await visible('save-tip'), await exposed('save-tip')], [true, true], 'the open Save tooltip');
      await hover('tooltip-after');
      await wait(20);
      equal([await visible('save-tip'), await exposed('save-tip')], [false, false], 'the Save tooltip once the pointer left');
      equal((await ax('save')).description, 'Save your changes', 'the description of Save once its tooltip closed');
    },
  },
  {
    name: 'Tooltip opens above its trigger, below it on request, and flips below when there is no room above',
    async run({ tap, hover, wait, boxOf, equal }) {
      const placed = async (page) => {
        await tap(page);
        await hover('save');
        await wait(150);
        return [await boxOf('save-tip-text'), await boxOf('save')];
      };
      const [above, trigger] = await placed('page-tooltip');
      equal(above.y + above.height <= trigger.y + 1, true, `the tooltip's bottom (${above.y + above.height}) at or above the trigger's top (${trigger.y})`);
      await tap('tooltip-back');
      const [below, bottomTrigger] = await placed('page-tooltip-bottom');
      equal(below.y >= bottomTrigger.y + bottomTrigger.height - 1, true, `the tooltip's top (${below.y}) at or below the trigger's bottom (${bottomTrigger.y + bottomTrigger.height}) with side bottom`);
      await tap('tooltip-back');
      const [flipped, topTrigger] = await placed('page-tooltip-top');
      equal(flipped.y >= topTrigger.y + topTrigger.height - 1, true, `the tooltip's top (${flipped.y}) at or below the trigger's bottom (${topTrigger.y + topTrigger.height}) with no room above`);
    },
  },
  {
    name: 'Tooltip closes on Escape with focus on the page when the pointer opened it',
    async run({ tap, hover, wait, keyAtPage, focusedId, text, equal }) {
      await tap('page-tooltip');
      await hover('save');
      await wait(150);
      equal([await focusedId(), await text('tooltip-state')], [null, 'save-tip|hover|'], 'the focus and the tooltip state once the pointer opened Save');
      await keyAtPage('Escape');
      equal(await text('tooltip-state'), '||', 'the tooltip state after Escape');
    },
  },
  {
    name: 'Tooltip Escape on the trigger closes an open tooltip with defaultPrevented set for ancestors, and leaves Escape unhandled while closed',
    async run({ tap, focus, keyAtFocus, evaluate, text, equal }) {
      await tap('page-tooltip');
      await evaluate(`(() => { window.__escSeen = []; window.__escListen = (e) => { if (e.key === 'Escape') window.__escSeen.push(e.defaultPrevented); }; document.body.addEventListener('keydown', window.__escListen); })()`);
      await focus('save');
      equal(await text('tooltip-state'), 'save-tip|focus|', 'tooltip opened on focus');
      await keyAtFocus('Escape');
      equal(await text('tooltip-state'), '||', 'tooltip closed on Escape at trigger');
      await keyAtFocus('Escape');
      const seen = await evaluate(`(() => { document.body.removeEventListener('keydown', window.__escListen); return window.__escSeen; })()`);
      equal(seen, [true, false], 'ancestor heard defaultPrevented true while open, then false while closed');
    },
  },
  {
    name: 'Tooltip opened by keyboard focus inside an open popover closes alone on Escape, and the popover stays open',
    async run({ tap, keyAtPage, focusedId, evaluate, text, equal }) {
      await tap('page-tooltip');
      await tap('profile');
      const open = () => evaluate(`document.querySelector('[data-testid="profile-popover"]').matches(':popover-open')`);
      equal(await open(), true, 'the popover after a press on Profile');
      await keyAtPage('Tab');
      equal([await focusedId(), await text('tooltip-state')], ['help', 'help-tip|focus|'], 'the focus and the tooltip after Tab into the popover');
      await keyAtPage('Escape');
      equal([await focusedId(), await text('tooltip-state'), await open()], ['help', '||', true], 'the focus, the tooltip and the popover after Escape');
      await keyAtPage('Escape');
      equal(await open(), false, 'the popover after a second Escape');
    },
  },
  {
    name: 'Tooltip on a plain trigger tapped on a touch screen only presses it, and a toggleable one opens and closes on taps',
    async run({ tap, touchTap, wait, text, equal }) {
      await tap('page-tooltip-0');
      await touchTap('save');
      await wait(200);
      equal([await text('last-action'), await text('tooltip-state')], ['save', '||'], 'the last action and the tooltip after a tap on Save with no delay');
      await touchTap('info');
      await wait(200);
      equal(await text('tooltip-state'), 'info-tip|press|', 'the tooltip after a tap on About billing');
      await touchTap('info');
      await wait(200);
      equal(await text('tooltip-state'), '||', 'the tooltip after a second tap on About billing');
    },
  },
  {
    name: 'Tooltip browsers send hover events to a natively disabled button, and no click',
    async run({ evaluate, mouseAt, carrierCall, equal }) {
      await evaluate(`(() => { const button = document.createElement('button'); button.disabled = true; button.textContent = 'Disabled'; button.style.cssText = 'position: fixed; left: 300px; top: 300px; width: 80px; height: 30px'; document.body.append(button); const seen = []; for (const type of ['pointerenter', 'pointerleave', 'mouseenter', 'click']) button.addEventListener(type, () => seen.push(type)); window.seen = seen; })()`);
      for (const [x, y] of [[300, 300], [320, 305], [340, 315]]) await carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      await carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x: 340, y: 315, button: 'left', buttons: 1, clickCount: 1 });
      await carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 340, y: 315, button: 'left', buttons: 0, clickCount: 1 });
      for (const [x, y] of [[200, 200], [100, 100], [5, 5]]) await carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      equal(await evaluate('window.seen'), ['pointerenter', 'mouseenter', 'pointerleave'], 'the events a natively disabled button heard');
    },
  },
  {
    name: 'Tooltip page has no layout finding at the largest text size, with a tooltip open, other than the tooltip lying over the page',
    async run({ tap, hover, wait, largestText, equal }) {
      await tap('page-tooltip');
      await hover('save');
      await wait(150);
      equal((await largestText('the tooltip page with a tooltip open')).filter((line) => !/save-tip/.test(line)), [], 'largest text size findings on the tooltip page, other than the open tooltip overlapping the page under it');
    },
  },
  {
    name: 'Tooltip open state follows upstream\'s tooltip over every pointer sequence in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-tooltip-replay');
      const answers = [];
      for (const c of TIPS.cases) {
        answers.push(await evaluate(`((el, out, lines) => lines.map((line) => { el.value = line; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); return out.textContent; }).slice(1))(document.querySelector('[data-testid="tooltip-replay"]'), document.querySelector('[data-testid="tooltip-replay-result"]'), ${JSON.stringify(tipLines(c))})`));
      }
      equal(tipMismatches(answers), [], `cases whose open tooltip differs from upstream's, first step each, of ${TIPS.cases.length}`);
    },
  },
  {
    name: 'Tooltip on a popover trigger closes before a click or Enter opens the popover, and Tab then reaches the popover\'s first control',
    async run({ tap, hover, wait, focus, keyAtPage, keyFocused, mouseClickOn, evaluate, focusedId, text, equal }) {
      const log = () => evaluate(`(() => { window.__toggles = []; for (const id of ['profile-tip', 'profile-popover']) document.getElementById(id).addEventListener('beforetoggle', (e) => window.__toggles.push(id + ':' + e.newState)); })()`);
      const order = () => evaluate('window.__toggles');
      await tap('page-tooltip');
      await log();
      await hover('profile');
      await wait(150);
      equal(await text('tooltip-state'), 'profile-tip|hover|', 'the tooltip once the pointer rested on Profile');
      await mouseClickOn('profile');
      equal([await order(), await text('tooltip-state')], [['profile-tip:open', 'profile-tip:closed', 'profile-popover:open'], '||'], 'the toggles and the tooltip after a click on Profile');
      await keyAtPage('Tab');
      equal(await focusedId(), 'help', 'the focus after Tab from Profile once a click opened its popover');
      await tap('tooltip-back');
      await tap('page-tooltip');
      await log();
      await focus('underline');
      await keyAtPage('Tab');
      equal([await focusedId(), await text('tooltip-state')], ['profile', 'profile-tip|focus|'], 'the focus and the tooltip after Tab to Profile');
      await keyFocused('profile', 'Enter');
      equal([await order(), await text('tooltip-state')], [['profile-tip:open', 'profile-tip:closed', 'profile-popover:open'], '||'], 'the toggles and the tooltip after Enter on Profile');
      await keyAtPage('Tab');
      equal(await focusedId(), 'help', 'the focus after Tab from Profile once Enter opened its popover');
    },
  },
  {
    name: 'Tooltip on a link or a text area stays open on Space and while text is typed, and a toggleable one follows its trigger\'s activation rather than the press',
    async run({ tap, focus, keyAtPage, rawType, mouseAt, boxOf, wait, value, focusedId, text, equal }) {
      await tap('page-tooltip');
      await focus('rename');
      await keyAtPage('Tab');
      equal([await focusedId(), await text('tooltip-state')], ['changelog', 'changelog-tip|focus|'], 'the focus and the tooltip after Tab to the Changelog link');
      await rawType(' ');
      equal([await focusedId(), await text('tooltip-state')], ['changelog', 'changelog-tip|focus|'], 'the focus and the tooltip after Space on the link');
      await keyAtPage('Tab');
      await rawType('Ada Lovelace');
      equal([await focusedId(), await value('note'), await text('tooltip-state')], ['note', 'Ada Lovelace', 'note-tip|focus|'], 'the focus, the note and the tooltip after typing Ada Lovelace');
      await focus('tooltip-before');
      const info = await boxOf('info');
      await mouseAt(info.x + info.width / 2, info.y + info.height / 2, { to: [info.x + info.width / 2 + 80, info.y + info.height / 2], steps: 4 });
      await wait(20);
      equal(await text('tooltip-state'), '||', 'the tooltip after a press on About billing released beside it');
      await focus('tooltip-before');
      await keyAtPage('Alt+KeyB');
      equal(await text('tooltip-state'), 'info-tip|press|', 'the tooltip after Alt+B');
      await keyAtPage('Alt+KeyB');
      equal(await text('tooltip-state'), '||', 'the tooltip after Alt+B again');
    },
  },
  {
    name: 'Tooltip group mounted again shows the tooltip its state names as open at once, and opens one whose delay was running when its screen left once that delay ends',
    async run({ tap, hover, wait, visible, text, evaluate, carrierCall, equal }) {
      const pointerAway = () => carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0, button: 'none' });
      const screenBack = () => evaluate(`document.querySelector('[data-testid="tooltip-screen-back"]').click()`);
      await tap('page-tooltip-remount');
      await tap('tooltip-screen-away');
      await hover('save');
      await wait(150);
      equal([await visible('save-tip'), await text('tooltip-screen-state')], [true, 'save-tip|hover|'], 'the Save tooltip and the tooltip state before the screen leaves');
      await wait(200);
      equal([await visible('save'), await text('tooltip-screen-state')], [false, 'save-tip|hover|'], 'the Save trigger and the tooltip state once the screen left');
      await pointerAway();
      await screenBack();
      await wait(0);
      equal([await visible('save-tip'), await text('tooltip-screen-state')], [true, 'save-tip|hover|'], 'the Save tooltip and the tooltip state as the screen returns, before the clock moves');
      await hover('save');
      await hover('tooltip-after');
      equal(await text('tooltip-screen-state'), '||', 'the tooltip state once the pointer passed over Save and left');
      await tap('tooltip-back');
      await tap('page-tooltip-remount-2000');
      await wait(500);
      await tap('tooltip-screen-away');
      await hover('save');
      await wait(100);
      equal([await visible('save-tip'), await text('tooltip-screen-state')], [false, '||save-tip'], 'the Save tooltip and the tooltip state while its 2000 ms delay runs');
      await wait(250);
      equal([await visible('save'), await text('tooltip-screen-state')], [false, '||save-tip'], 'the Save trigger and the tooltip state once the screen left');
      await pointerAway();
      await wait(400);
      await screenBack();
      await wait(0);
      equal([await visible('save-tip'), await text('tooltip-screen-state')], [false, '||save-tip'], 'the Save tooltip and the tooltip state as the screen returns, 750 ms into the delay');
      await wait(1100);
      equal([await visible('save-tip'), await text('tooltip-screen-state')], [false, '||save-tip'], 'the Save tooltip and the tooltip state 1850 ms into the delay');
      await wait(250);
      equal([await visible('save-tip'), await text('tooltip-screen-state')], [true, 'save-tip|hover|'], 'the Save tooltip and the tooltip state 2100 ms into the delay');
    },
  },
  {
    name: 'Tooltip group mounted again after its caller reset the tooltips as their screen left shows neither the tooltip that was open nor the one whose delay was running',
    async run({ tap, hover, wait, visible, text, evaluate, carrierCall, equal }) {
      const pointerAway = () => carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0, button: 'none' });
      const screenBack = () => evaluate(`document.querySelector('[data-testid="tooltip-screen-back"]').click()`);
      await tap('page-tooltip-remount');
      await tap('tooltip-screen-away-reset');
      await hover('save');
      await wait(150);
      equal([await visible('save-tip'), await text('tooltip-screen-state')], [true, 'save-tip|hover|'], 'the Save tooltip and the tooltip state before the screen leaves');
      await wait(200);
      equal([await visible('save'), await text('tooltip-screen-state')], [false, '||'], 'the Save trigger and the tooltip state once the screen left');
      await pointerAway();
      await screenBack();
      await wait(0);
      equal([await visible('save'), await visible('save-tip'), await text('tooltip-screen-state')], [true, false, '||'], 'the Save trigger, its tooltip and the tooltip state as the screen returns, before the clock moves');
      await wait(200);
      equal([await visible('save-tip'), await text('tooltip-screen-state')], [false, '||'], 'the Save tooltip and the tooltip state 200 ms after the screen returned');
      await tap('tooltip-back');
      await tap('page-tooltip-remount-2000');
      await wait(500);
      await tap('tooltip-screen-away-reset');
      await hover('save');
      await wait(100);
      equal([await visible('save-tip'), await text('tooltip-screen-state')], [false, '||save-tip'], 'the Save tooltip and the tooltip state while its 2000 ms delay runs');
      await wait(250);
      equal([await visible('save'), await text('tooltip-screen-state')], [false, '||'], 'the Save trigger and the tooltip state once the screen left');
      await pointerAway();
      await wait(400);
      await screenBack();
      await wait(1750);
      equal([await visible('save'), await visible('save-tip'), await text('tooltip-screen-state')], [true, false, '||'], 'the Save trigger, its tooltip and the tooltip state 2500 ms after the pointer came onto its trigger');
    },
  },
  {
    name: 'WebKit: tooltip opens after its delay on hover, closes when the pointer leaves, opens on keyboard focus and closes on Escape with focus kept',
    engine: 'webkit',
    async run({ pageAt, advance, advanceTo, alignDeadline, frameAtOrAfter, stamp, hoverOn, moveAway, focus, key, focusedId, equal }) {
      const page = await pageAt('page-tooltip', { clock: 'playwright' });
      const state = () => page.locator('[data-testid="tooltip-state"]').textContent();
      const shown = () => page.locator('[data-testid="save-tip"]').isVisible();
      const opens = async (side, which) => {
        await alignDeadline(page, 100, side);
        const entered = await stamp(page, 'save', 'pointerover');
        await hoverOn(page, 'save');
        const start = await entered();
        equal((start + 100) % 16, side === 'early' ? 1 : 0, `where the 100 ms deadline of the hover ${which} falls in its 16 ms frame, for a pointer arriving at ${start} ms`);
        const due = start + 100;
        await advanceTo(page, due - 1);
        equal([await state(), await shown()], ['||save-tip', false], `the Save tooltip, pending and closed, 99 ms after the pointer came onto Save ${which}, 1 ms before its 100 ms delay`);
        await advanceTo(page, due);
        equal(await state(), 'save-tip|hover|', `the tooltip state 100 ms after the pointer came onto Save ${which}, at its 100 ms delay`);
        await advanceTo(page, due + 1);
        equal([await state(), await shown()], ['save-tip|hover|', true], `the Save tooltip 101 ms after the pointer came onto Save ${which}, once the host's 0 ms timer after that delay showed it`);
        await moveAway(page);
        equal([await state(), await shown()], ['||', false], `the Save tooltip once the pointer left it ${which}`);
      };
      await opens('early', 'first');
      await advance(page, 400);
      await opens('late', 'again');
      await focus(page, 'tooltip-before');
      await key(page, 'Tab');
      equal([await focusedId(page), await state(), await shown()], ['save', 'save-tip|focus|', true], 'the focus and the Save tooltip after Tab');
      await key(page, 'Escape');
      equal([await focusedId(page), await state(), await shown()], ['save', '||', false], 'the focus and the Save tooltip after Escape');
    },
  },
  {
    name: 'WebKit: tooltip on a plain trigger tapped on a touch screen only presses it, and a toggleable one opens and closes on taps and closes on a tap outside',
    engine: 'webkit',
    async run({ pageAt, advance, tapOn, equal }) {
      const page = await pageAt('page-tooltip-0', { touch: true, clock: 'playwright' });
      const state = () => page.locator('[data-testid="tooltip-state"]').textContent();
      await tapOn(page, 'save');
      await advance(page, 200);
      equal([await page.locator('[data-testid="last-action"]').textContent(), await state()], ['save', '||'], 'the last action and the tooltip after a tap on Save');
      await tapOn(page, 'info');
      await advance(page, 200);
      equal([await state(), await page.locator('[data-testid="info-tip"]').isVisible()], ['info-tip|press|', true], 'the tooltip after a tap on About billing');
      await tapOn(page, 'info');
      await advance(page, 200);
      equal(await state(), '||', 'the tooltip after a second tap on About billing');
      await tapOn(page, 'info');
      await advance(page, 200);
      await tapOn(page, 'tooltip-after');
      await advance(page, 200);
      equal([await state(), await page.locator('[data-testid="info-tip"]').isVisible()], ['||', false], 'the tooltip after a tap outside');
    },
  },
  {
    name: 'WebKit: tooltip on a popover trigger closes before Enter or a click opens the popover, and Tab after Enter reaches the popover\'s first control',
    engine: 'webkit',
    async run({ pageAt, advance, hoverOn, focus, key, focusedId, equal }) {
      const state = (page) => page.locator('[data-testid="tooltip-state"]').textContent();
      const log = (page) => page.evaluate(() => { window.__toggles = []; for (const id of ['profile-tip', 'profile-popover']) document.getElementById(id).addEventListener('beforetoggle', (e) => window.__toggles.push(id + ':' + e.newState)); });
      const order = (page) => page.evaluate(() => window.__toggles);
      const keyboard = await pageAt('page-tooltip', { clock: 'playwright' });
      await log(keyboard);
      await focus(keyboard, 'underline');
      await key(keyboard, 'Tab');
      equal([await focusedId(keyboard), await state(keyboard)], ['profile', 'profile-tip|focus|'], 'the focus and the tooltip after Tab to Profile');
      await key(keyboard, 'Enter');
      equal([await order(keyboard), await state(keyboard)], [['profile-tip:open', 'profile-tip:closed', 'profile-popover:open'], '||'], 'the toggles and the tooltip after Enter');
      await key(keyboard, 'Tab');
      equal(await focusedId(keyboard), 'help', 'the focus after Tab from Profile with its popover open');
      const mouse = await pageAt('page-tooltip', { clock: 'playwright' });
      await hoverOn(mouse, 'profile');
      await advance(mouse, 300);
      await log(mouse);
      equal(await state(mouse), 'profile-tip|hover|', 'the tooltip after the pointer rested on Profile');
      await mouse.mouse.down();
      await mouse.mouse.up();
      await advance(mouse, 150);
      equal([await order(mouse), await state(mouse)], [['profile-tip:closed', 'profile-popover:open'], '||'], 'the toggles and the tooltip after a click on Profile where the pointer rests');
    },
  },
  {
    name: 'WebKit: tooltip on a link or a text area stays open on Space and while text is typed, and a toggleable one follows its trigger\'s activation rather than the press',
    engine: 'webkit',
    async run({ pageAt, advance, focus, focusedId, equal }) {
      const page = await pageAt('page-tooltip', { clock: 'playwright' });
      const state = () => page.locator('[data-testid="tooltip-state"]').textContent();
      await focus(page, 'changelog');
      equal([await focusedId(page), await state()], ['changelog', 'changelog-tip|focus|'], 'the focus and the tooltip once the Changelog link has focus');
      await page.keyboard.press('Space');
      await advance(page, 150);
      equal([await focusedId(page), await state()], ['changelog', 'changelog-tip|focus|'], 'the focus and the tooltip after Space on the link');
      await focus(page, 'note');
      await page.keyboard.type('Ada Lovelace');
      await advance(page, 150);
      equal([await focusedId(page), await page.locator('[data-testid="note"]').inputValue(), await state()], ['note', 'Ada Lovelace', 'note-tip|focus|'], 'the focus, the note and the tooltip after typing Ada Lovelace');
      await focus(page, 'tooltip-before');
      const info = await page.locator('[data-testid="info"]').boundingBox();
      await page.mouse.move(info.x + info.width / 2, info.y + info.height / 2);
      await page.mouse.down();
      await page.mouse.move(info.x + info.width / 2 + 80, info.y + info.height / 2, { steps: 4 });
      await page.mouse.up();
      await advance(page, 150);
      equal(await state(), '||', 'the tooltip after a press on About billing released beside it');
      await focus(page, 'tooltip-before');
      await page.keyboard.press('Alt+KeyB');
      await advance(page, 150);
      equal(await state(), 'info-tip|press|', 'the tooltip after Alt+B');
      await page.keyboard.press('Alt+KeyB');
      await advance(page, 150);
      equal(await state(), '||', 'the tooltip after Alt+B again');
    },
  },
];
