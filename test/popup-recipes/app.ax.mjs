const EXACT = { exact: true };

const rectOf = (evaluate, testId) => evaluate(`(({ left, top, right, bottom }) => ({ left, top, right, bottom }))(document.querySelector('[data-testid="${testId}"]').getBoundingClientRect())`);
const near = (a, b) => Math.abs(a - b) <= 1;

const exitLog = `(() => { const d = document.querySelector('[data-testid="rename"]'); window.__renameEvents = []; if (window.__renameHeard) return; window.__renameHeard = true; const heard = (e) => window.__renameEvents.push([e.type, e.animationName ?? '', d.open, d.matches(':modal'), document.querySelector('[data-testid="own-closes"]').textContent].join(' ')); for (const type of ['animationstart', 'close']) d.addEventListener(type, heard); })()`;
const exitOrder = (events, closes) => [events.includes(`animationstart popupIn true true ${closes}`), events.filter((e) => !e.includes('popupIn'))];

export default [
  {
    name: 'Popup recipe: its trigger says it has a dialog, whether it is open and which it controls, and a press opens a dialog named by its title and described by its description, with focus on its field',
    async run({ tap, one, attribute, visible, mouseClickOn, focusedId, evaluate, text, equal }) {
      await tap('page-popup-own');
      const trigger = await one('button', 'Invite', EXACT);
      equal([trigger, await attribute(trigger, 'aria-haspopup'), await attribute(trigger, 'aria-expanded'), await attribute(trigger, 'aria-controls'), await visible('invite-content')], ['invite-trigger', 'dialog', 'false', 'invite-content', false], 'the trigger named Invite and the popup before a press');
      await mouseClickOn(trigger);
      const dialog = await one('dialog', 'Invite people', EXACT);
      const described = await evaluate(`document.getElementById(document.querySelector('[data-testid="invite-content"]').getAttribute('aria-describedby'))?.textContent ?? null`);
      equal([dialog, await visible(dialog), await attribute(dialog, 'aria-modal'), await attribute(trigger, 'aria-expanded'), described, await focusedId(), await text('own-opens')], ['invite-content', true, null, 'true', 'They get an email with a link to join.', 'invite-email', 'open;'], 'the dialog named Invite people, never modal, its description, the trigger, the focus and what its caller heard after a press');
    },
  },
  {
    name: 'Popup recipe: Escape and Done close it with focus back on its trigger, and its caller hears each opening and each closing',
    async run({ tap, mouseClickOn, keyAtFocus, keyFocused, focusedId, visible, attribute, text, equal }) {
      await tap('page-popup-own');
      await mouseClickOn('invite-trigger');
      await keyAtFocus('Escape');
      equal([await visible('invite-content'), await attribute('invite-trigger', 'aria-expanded'), await focusedId()], [false, 'false', 'invite-trigger'], 'the popup, its trigger and the focus after Escape');
      await keyFocused('invite-trigger', 'Enter');
      equal([await visible('invite-content'), await focusedId()], [true, 'invite-email'], 'the popup and the focus after Enter on the trigger');
      await keyAtFocus('Tab');
      equal([await focusedId(), await visible('invite-content')], ['invite-done', true], 'the focus and the popup after Tab from its field');
      await keyFocused('invite-done', 'Enter');
      equal([await visible('invite-content'), await focusedId(), await text('own-opens')], [false, 'invite-trigger', 'open;closed;open;closed;'], 'the popup, the focus and what its caller heard after Done');
    },
  },
  {
    name: 'Popup recipe: a press outside closes it and reaches what it pressed, and a second press of its trigger closes it',
    async run({ tap, mouseClickOn, visible, text, equal }) {
      await tap('page-popup-own');
      await mouseClickOn('invite-trigger');
      await mouseClickOn('own-after');
      equal([await visible('invite-content'), await text('own-afters'), await text('own-opens')], [false, '1', 'open;closed;'], 'the popup, the presses on After and what its caller heard after a press on After');
      await mouseClickOn('invite-trigger');
      await mouseClickOn('invite-trigger');
      equal([await visible('invite-content'), await text('own-opens')], [false, 'open;closed;open;closed;'], 'the popup and what its caller heard after two presses of its trigger');
    },
  },
  {
    name: 'Popup recipe: focus leaving the popup and its trigger closes it, by Tab past Done and by Shift+Tab before its trigger, and Tab and Shift+Tab between its trigger and its controls keep it open',
    async run({ tap, mouseClickOn, keyAtFocus, focusedId, visible, text, equal }) {
      await tap('page-popup-own');
      await mouseClickOn('invite-trigger');
      await keyAtFocus('Tab');
      equal([await focusedId(), await visible('invite-content')], ['invite-done', true], 'the focus and the popup after Tab from its field');
      await keyAtFocus('Tab');
      equal([await focusedId(), await visible('invite-content'), await text('own-opens')], ['rename-trigger', false, 'open;closed;'], 'the focus, the popup and what its caller heard after Tab past Done');
      await mouseClickOn('invite-trigger');
      await keyAtFocus('Shift+Tab');
      equal([await focusedId(), await visible('invite-content')], ['invite-trigger', true], 'the focus and the popup after Shift+Tab from its field to its trigger');
      await keyAtFocus('Shift+Tab');
      equal([await focusedId(), await visible('invite-content'), await text('own-opens')], ['own-before', false, 'open;closed;open;closed;'], 'the focus, the popup and what its caller heard after Shift+Tab before its trigger');
    },
  },
  {
    name: 'WebKit: a tap on the popup recipe\'s trigger focuses the popup itself, so no on-screen keyboard appears, and a press and Enter focus its field',
    engine: 'webkit',
    async run({ pageAt, tapOn, click, key, focusedId, equal }) {
      const touched = await pageAt('page-popup-own', { touch: true, clock: 'real' });
      await tapOn(touched, 'invite-trigger');
      equal([await focusedId(touched), await touched.locator('#invite-content').isVisible()], ['invite-content', true], 'the focus and the popup after a tap on its trigger');
      await key(touched, 'Escape');
      const pressed = await pageAt('page-popup-own', { clock: 'real' });
      await click(pressed, 'invite-trigger');
      equal(await focusedId(pressed), 'invite-email', 'the focus after a press on its trigger');
      await key(pressed, 'Escape');
      await pressed.locator('#invite-trigger').focus();
      await key(pressed, 'Enter');
      equal(await focusedId(pressed), 'invite-email', 'the focus after Enter on its trigger');
    },
  },
  {
    name: 'Popup recipe: the popup opens below its trigger, lined up with its start edge 4 px away',
    async run({ tap, mouseClickOn, evaluate, equal }) {
      await tap('page-popup-own');
      await mouseClickOn('invite-trigger');
      const [trigger, popup] = [await rectOf(evaluate, 'invite-trigger'), await rectOf(evaluate, 'invite-content')];
      equal([near(popup.top, trigger.bottom + 4), near(popup.left, trigger.left)], [true, true], `the popup at ${JSON.stringify(popup)} below the trigger at ${JSON.stringify(trigger)}`);
    },
  },
  {
    name: 'Backdrop recipe: a modal dialog over a coloured backdrop holds focus away from the page, a press on the backdrop closes it without reaching the page, the next press reaches the page, and Enter and Escape open and close it',
    async run({ tap, mouseClickOn, mouseClickAt, keyAtFocus, keyFocused, focusNamed, one, attribute, focusedId, evaluate, text, equal }) {
      await tap('page-popup-own');
      await mouseClickOn('rename-trigger');
      const dialog = await one('dialog', 'Rename file', EXACT);
      const after = await rectOf(evaluate, 'own-after');
      equal([dialog, await attribute(dialog, 'aria-modal'), await evaluate(`document.querySelector('[data-testid="rename"]').matches(':modal')`), await evaluate(`getComputedStyle(document.querySelector('[data-testid="rename"]'), '::backdrop').backgroundColor`), await focusedId()], ['rename', 'true', true, 'rgba(0, 0, 0, 0.4)', 'rename-name'], 'the dialog named Rename file, its backdrop and the focus after a press on its trigger');
      equal([await attribute(dialog, 'aria-labelledby'), await evaluate(`document.getElementById('rename-title')?.textContent ?? null`), await evaluate(`document.querySelector('[data-testid="rename"]').hasAttribute('aria-label')`)], ['rename-title', 'Rename file', false], 'the dialog labelled by its title\'s ID, with no aria-label');
      await mouseClickAt((after.left + after.right) / 2, (after.top + after.bottom) / 2);
      equal([await evaluate(`document.querySelector('[data-testid="rename"]').open`), await text('own-afters'), await text('own-closes'), await focusedId()], [false, '0', '1', 'rename-trigger'], 'the dialog, the presses on After, the closes and the focus after a press on the backdrop over After');
      await mouseClickOn('own-after');
      equal(await text('own-afters'), '1', 'the presses on After after a press on it once the dialog closed');
      await focusNamed('button', 'Rename', EXACT);
      await keyFocused('rename-trigger', 'Enter');
      equal([await evaluate(`document.querySelector('[data-testid="rename"]').open`), await focusedId()], [true, 'rename-name'], 'the dialog and the focus after Enter on its trigger');
      await keyAtFocus('Escape');
      equal([await evaluate(`document.querySelector('[data-testid="rename"]').open`), await text('own-closes'), await focusedId()], [false, '2', 'rename-trigger'], 'the dialog, the closes and the focus after Escape');
    },
  },
  {
    name: 'Popup recipe: a modal dialog of your own plays its entrance as it opens, and stays open and modal while its exit starts after Escape, Cancel, Save and a press on its backdrop, its caller hearing the close only then',
    async run({ tap, mouseClickOn, mouseClickAt, keyAtFocus, evaluate, text, equal }) {
      await tap('page-popup-own');
      const after = await rectOf(evaluate, 'own-after');
      const closings = [['Escape', () => keyAtFocus('Escape')], ['Cancel', () => mouseClickOn('rename-cancel')], ['Save', () => mouseClickOn('rename-save')], ['a press on the backdrop', () => mouseClickAt((after.left + after.right) / 2, (after.top + after.bottom) / 2)]];
      for (const [n, [how, closeIt]] of closings.entries()) {
        await evaluate(exitLog);
        await mouseClickOn('rename-trigger');
        await closeIt();
        const events = await evaluate('window.__renameEvents');
        equal([...exitOrder(events, String(n)), await evaluate(`document.querySelector('[data-testid="rename"]').open`), await text('own-closes')], [true, [`animationstart popupOut true true ${n}`, `close  false false ${n + 1}`], false, String(n + 1)], `the entrance, the exit and the close after ${how}, in ${JSON.stringify(events)}`);
      }
    },
  },
  {
    name: 'WebKit: a modal dialog of your own plays its entrance as it opens, and stays open and modal while its exit plays after Escape, Cancel and a press on its backdrop, its caller hearing the close only once it ends',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      for (const how of ['Escape', 'Cancel', 'a press on the backdrop']) {
        const page = await pageAt('page-popup-own', { clock: 'real' });
        await page.evaluate(exitLog.replace("['animationstart', 'close']", "['animationstart', 'animationend', 'close']"));
        await click(page, 'rename-trigger');
        await page.waitForTimeout(300);
        if (how === 'Escape') await page.keyboard.press('Escape');
        else if (how === 'Cancel') await click(page, 'rename-cancel');
        else await page.mouse.click(5, 5);
        await page.waitForTimeout(400);
        const events = await page.evaluate('window.__renameEvents');
        equal([events.includes('animationstart popupIn true true 0'), events.filter((e) => !e.includes('popupIn')).map((e) => e.replace(/^(animationend popupOut) \S+ \S+/, '$1')), await page.evaluate(() => document.querySelector('[data-testid="rename"]').open)], [true, ['animationstart popupOut true true 0', 'animationend popupOut 0', 'close  false false 1'], false], `the entrance, the exit and the close after ${how}, in ${JSON.stringify(events)}`);
      }
    },
  },
  {
    name: 'Popup recipe: a modal dialog of your own refuses Escape and a press on its backdrop once its field is edited, and its Save closes it and hands its caller the name; opened again, it is untouched and a press on its backdrop closes it',
    async run({ tap, mouseClickOn, mouseClickAt, keyAtFocus, focusedId, evaluate, text, equal }) {
      await tap('page-popup-own');
      const after = await rectOf(evaluate, 'own-after');
      const open = () => evaluate(`document.querySelector('[data-testid="rename"]').open`);
      await mouseClickOn('rename-trigger');
      await keyAtFocus('x');
      await keyAtFocus('Escape');
      equal([await open(), await focusedId(), await text('own-closes')], [true, 'rename-name', '0'], 'the dialog, the focus and the closes after Escape in an edited field');
      await mouseClickAt((after.left + after.right) / 2, (after.top + after.bottom) / 2);
      equal([await open(), await text('own-afters'), await text('own-closes')], [true, '0', '0'], 'the dialog, the presses on After and the closes after a press on the backdrop over After');
      await mouseClickOn('rename-save');
      equal([await open(), await text('own-renamed'), await text('own-closes'), await focusedId()], [false, '[x]', '1', 'rename-trigger'], 'the dialog, the names its caller heard, the closes and the focus after Save');
      await mouseClickOn('rename-trigger');
      equal(await evaluate(`document.querySelector('[data-testid="rename-name"]').value`), '', 'the field once the dialog opened again');
      await mouseClickAt((after.left + after.right) / 2, (after.top + after.bottom) / 2);
      equal([await open(), await text('own-afters'), await text('own-closes')], [false, '0', '2'], 'the dialog, the presses on After and the closes after a press on the backdrop once it opened again');
    },
  },
  {
    name: 'Popup recipe: a modal dialog of your own hands its caller one outcome for each opening, so two presses of Save, or Save after Cancel, during its exit rename once or not at all',
    async run({ tap, mouseClickOn, keyAtFocus, evaluate, wait, text, equal }) {
      await tap('page-popup-own');
      for (const [how, presses, renamed] of [['Save twice', ['rename-save', 'rename-save'], '[Draft]'], ['Cancel, then Save', ['rename-cancel', 'rename-save'], '[Draft]']]) {
        await mouseClickOn('rename-trigger');
        for (const k of 'Draft') await keyAtFocus(k);
        await evaluate(`(() => { for (const id of ${JSON.stringify(presses)}) document.getElementById(id).click(); })()`);
        await wait(400);
        equal([await evaluate(`document.querySelector('[data-testid="rename"]').open`), await text('own-renamed')], [false, renamed], `the dialog and the names its caller heard after ${how} in one task`);
      }
      equal(await text('own-closes'), '2', 'the closes after both');
    },
  },
  {
    name: 'WebKit: a modal dialog of your own hands its caller one outcome for each opening on the real clock: a double click and two Enters on Save rename once, and Save after Cancel, Escape or a press on its backdrop renames nothing',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      for (const how of ['a double click on Save', 'Enter twice on Save', 'Cancel, then Save', 'Escape, then Save', 'a press on the backdrop, then Save']) {
        const page = await pageAt('page-popup-own', { clock: 'real' });
        await click(page, 'rename-trigger');
        await page.waitForTimeout(250);
        if (how === 'Escape, then Save') {
          await page.keyboard.press('Escape');
        } else if (how === 'a press on the backdrop, then Save') {
          await page.mouse.click(5, 5);
        } else {
          await page.locator('#rename-name').fill('Draft');
        }
        const save = page.locator('#rename-save');
        const middle = async (id) => { const box = await page.locator(`#${id}`).boundingBox(); return [box.x + box.width / 2, box.y + box.height / 2]; };
        const [sx, sy] = await middle('rename-save');
        const [cx, cy] = await middle('rename-cancel');
        if (how === 'a double click on Save') await save.dblclick({ delay: 20 });
        else if (how === 'Enter twice on Save') { await save.focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); }
        else if (how === 'Cancel, then Save') { await page.mouse.click(cx, cy); await page.mouse.click(sx, sy); }
        else await page.mouse.click(sx, sy);
        await page.waitForTimeout(400);
        const heard = await page.evaluate(() => [document.querySelector('[data-testid="rename"]').open, document.querySelector('[data-testid="own-renamed"]').textContent, document.querySelector('[data-testid="own-closes"]').textContent]);
        equal(heard, [false, how.endsWith('then Save') ? '' : '[Draft]', '1'], `the dialog, the names its caller heard and the closes after ${how}`);
      }
    },
  },
  {
    name: 'Popup recipe: Tab and Shift+Tab stay inside a modal dialog of your own, wrapping between its field and Cancel',
    async run({ tap, mouseClickOn, keyAtFocus, focusedId, equal }) {
      await tap('page-popup-own');
      await mouseClickOn('rename-trigger');
      const seen = [await focusedId()];
      for (const k of ['Shift+Tab', 'Tab', 'Tab', 'Tab', 'Tab']) { await keyAtFocus(k); seen.push(await focusedId()); }
      equal(seen, ['rename-name', 'rename-cancel', 'rename-name', 'rename-save', 'rename-cancel', 'rename-name'], 'the focus at the start and after Shift+Tab and four Tabs');
    },
  },
  {
    name: 'Popup recipe: a modal dialog of your own without a title is a modal dialog named after its trigger\'s text, with no aria-labelledby',
    async run({ tap, mouseClickOn, one, attribute, evaluate, focusedId, equal }) {
      await tap('page-popup-own');
      await mouseClickOn('shortcuts-trigger');
      const dialog = await one('dialog', 'Help', EXACT);
      const naming = await evaluate(`(({ el, trigger }) => ({ role: el.getAttribute('role'), labelledby: el.getAttribute('aria-labelledby'), label: el.getAttribute('aria-label'), modal: el.getAttribute('aria-modal'), trigger: trigger.textContent }))({ el: document.querySelector('[data-testid="shortcuts"]'), trigger: document.querySelector('[data-testid="shortcuts-trigger"]') })`);
      equal([dialog, naming, await evaluate(`document.querySelector('[data-testid="shortcuts"]').matches(':modal')`), await focusedId()], ['shortcuts', { role: 'dialog', labelledby: null, label: 'Help', modal: 'true', trigger: 'Help' }, true, 'shortcuts-done'], 'the dialog named after its trigger, its naming attributes and the focus after a press on its trigger');
      await mouseClickOn('shortcuts-done');
      equal([await evaluate(`document.querySelector('[data-testid="shortcuts"]').open`), await focusedId(), await attribute('shortcuts-trigger', 'aria-haspopup')], [false, 'shortcuts-trigger', 'dialog'], 'the dialog, the focus and the trigger after Done');
    },
  },
  {
    name: 'Position recipe: a popup anchored at a pressed point opens 8 px below it, centred on it, and 8 px above it near the window\'s bottom',
    async run({ tap, mouseClickAt, visible, evaluate, text, equal }) {
      await tap('page-popup-pin');
      const map = await rectOf(evaluate, 'pin-map');
      const height = await evaluate('innerHeight');
      for (const [x, y, below] of [[map.left + 120, map.top + 100, true], [map.left + 200, height - 40, false]]) {
        await mouseClickAt(x, y);
        const card = await rectOf(evaluate, 'pin-card');
        const at = `At ${Math.round(x - map.left)}, ${Math.round(y - map.top)}`;
        const placed = below ? near(card.top, Math.round(y) + 1 + 8) : near(card.bottom, Math.round(y) - 8);
        equal([await visible('pin-card'), await text('pin-at'), placed, near((card.left + card.right) / 2, Math.round(x) + 0.5)], [true, at, true, true], `the card at ${JSON.stringify(card)} ${below ? 'below' : 'above'} a press at ${x}, ${y}`);
        await evaluate(`document.querySelector('[data-testid="pin-card"]').hidePopover()`);
      }
    },
  },
  {
    name: 'Arrow recipe: the popup says which side of the pressed point it lies on, and its arrow on that edge points at the point, as a resize flips the open popup, after a flip near the window\'s bottom and beside the window\'s left edge',
    async run({ tap, mouseClickAt, evaluate, wait, carrierCall, equal }) {
      await tap('page-popup-pin');
      const height = await evaluate('innerHeight');
      const read = () => evaluate(`(() => { const card = document.getElementById('pin-card'), c = card.getBoundingClientRect(), a = document.getElementById('pin-arrow').getBoundingClientRect(), k = document.getElementById('pin-anchor').getBoundingClientRect(); return { open: card.matches(':popover-open'), side: card.dataset.side, overflow: getComputedStyle(card).overflow, arrowX: a.left + a.width / 2, arrowY: a.top + a.height / 2, anchorX: k.left + 0.5, anchorY: k.top + 0.5, top: c.top, bottom: c.bottom }; })()`);
      const pointing = (got, side) => [got.open, got.side, got.overflow, near(got.arrowX, got.anchorX), Math.abs(got.arrowY - (side === 'top' ? got.bottom : got.top)) <= 2, side === 'top' ? got.arrowY < got.anchorY : got.arrowY > got.anchorY];
      const want = (side) => [true, side, 'visible', true, true, true];
      await mouseClickAt(150, 160);
      await wait(50);
      const first = await read();
      equal(pointing(first, 'bottom'), want('bottom'), `the popup's side, its overflow and its arrow after a press at 150, 160, in ${JSON.stringify(first)}`);
      await carrierCall('Emulation.setDeviceMetricsOverride', { width: 420, height: 250, deviceScaleFactor: 1, mobile: false });
      await wait(150);
      const shrunk = await read();
      await carrierCall('Emulation.clearDeviceMetricsOverride', {});
      await wait(50);
      equal(pointing(shrunk, 'top'), want('top'), `the same once the window is too short below the point, in ${JSON.stringify(shrunk)}`);
      await evaluate(`document.getElementById('pin-card').hidePopover()`);
      for (const [x, y, placed] of [[320, height - 35, 'top'], [26, 350, null]]) {
        await mouseClickAt(x, y);
        await wait(50);
        const got = await read();
        const side = placed ?? (got.top > got.anchorY ? 'bottom' : 'top');
        equal(pointing(got, side), want(side), `the popup's side, its overflow and its arrow after a press at ${x}, ${y}, in ${JSON.stringify(got)}`);
        await evaluate(`document.getElementById('pin-card').hidePopover()`);
      }
    },
  },
  {
    name: 'Position recipe: Enter on the map, which gives no pointer location, pins its centre',
    async run({ tap, focusNamed, keyAtFocus, evaluate, wait, text, equal }) {
      await tap('page-popup-pin');
      await focusNamed('button', 'Map', EXACT);
      await keyAtFocus('Enter');
      await wait(50);
      const [map, anchor, open] = await evaluate(`[document.getElementById('pin-map').getBoundingClientRect().toJSON(), document.getElementById('pin-anchor').getBoundingClientRect().toJSON(), document.getElementById('pin-card').matches(':popover-open')]`);
      equal([open, await text('pin-at'), near(anchor.left, map.left + Math.round(map.width / 2)), near(anchor.top, map.top + Math.round(map.height / 2))], [true, `At ${Math.round(map.width / 2)}, ${Math.round(map.height / 2)}`, true, true], `the card, its text and the anchor at ${JSON.stringify(anchor)} in the map at ${JSON.stringify(map)}`);
    },
  },
  {
    name: 'Layer recipe: Escape closes a menu opened inside a popup and then the popup, and a choice in the menu closes it alone',
    async run({ tap, mouseClickOn, keyAtFocus, visible, focusedId, text, equal }) {
      await tap('page-popup-layer');
      await mouseClickOn('share-trigger');
      await mouseClickOn('share-access');
      equal([await visible('share-panel'), await visible('share-menu')], [true, true], 'the popup and its menu after a press on Access');
      await keyAtFocus('Escape');
      equal([await visible('share-panel'), await visible('share-menu'), await focusedId()], [true, false, 'share-access'], 'the popup, its menu and the focus after the first Escape');
      await keyAtFocus('Escape');
      equal([await visible('share-panel'), await focusedId()], [false, 'share-trigger'], 'the popup and the focus after the second Escape');
      await mouseClickOn('share-trigger');
      await mouseClickOn('share-access');
      await mouseClickOn('share-edit');
      equal([await visible('share-panel'), await visible('share-menu'), await text('share-access-level')], [true, false, 'Can edit'], 'the popup, its menu and the access level after choosing Can edit');
    },
  },
  {
    name: 'Layer recipe: a press outside every layer closes the menu and the popup it opened in, and a press in the popup closes only the menu',
    async run({ tap, mouseClickOn, visible, equal }) {
      await tap('page-popup-layer');
      await mouseClickOn('share-trigger');
      await mouseClickOn('share-access');
      await mouseClickOn('share-title');
      equal([await visible('share-panel'), await visible('share-menu')], [true, false], 'the popup and its menu after a press on the popup title');
      await mouseClickOn('share-access');
      await mouseClickOn('layer-after');
      equal([await visible('share-panel'), await visible('share-menu')], [false, false], 'the popup and its menu after a press on After');
    },
  },
  {
    name: 'Popup recipe page has no findings, closed or open, and no layout finding at the largest text size',
    async run({ tap, mouseClickOn, keyAtFocus, findings, largestText, equal }) {
      await tap('page-popup-own');
      equal(await findings(), [], 'findings on the popup recipe page');
      equal(await largestText('the popup recipe page'), [], 'largest text size findings on the popup recipe page');
      await mouseClickOn('invite-trigger');
      equal(await findings(), [], 'findings with the Invite popup open');
      await keyAtFocus('Escape');
      for (const [dialog, close] of [['rename', 'rename-cancel'], ['shortcuts', 'shortcuts-done']]) {
        await mouseClickOn(`${dialog}-trigger`);
        equal(await findings(), [], `findings with the ${dialog} dialog open`);
        await mouseClickOn(close);
      }
    },
  },
  {
    name: 'Layer recipe page has no findings, closed or with its menu open, and no layout finding at the largest text size',
    async run({ tap, mouseClickOn, findings, largestText, equal }) {
      await tap('page-popup-layer');
      equal(await findings(), [], 'findings on the layer recipe page');
      equal(await largestText('the layer recipe page'), [], 'largest text size findings on the layer recipe page');
      await mouseClickOn('share-trigger');
      await mouseClickOn('share-access');
      equal(await findings(), [], 'findings with the Share popup and its menu open');
    },
  },
  {
    name: 'Top layer recipe: a probe popover shown as the page mounts tells it that popups use the top layer, and closes, leaving no popover open and nothing in the accessibility tree',
    async run({ tap, wait, text, evaluate, findings, equal }) {
      await tap('page-popup-top-layer');
      await wait(32);
      equal([await text('top-layer'), await evaluate(`document.getElementById('top-layer-probe').matches(':popover-open')`)], ['Popups use the top layer.', false], 'the answer and the probe once the page has mounted');
      equal(await findings(), [], 'findings on the top layer recipe page');
    },
  },
  {
    name: 'Top layer recipe: in a browser without showPopover, the probe hears nothing and the page shows its popups in the page',
    async run({ tap, wait, text, evaluate, equal }) {
      await evaluate(`delete HTMLElement.prototype.showPopover; typeof HTMLElement.prototype.showPopover`);
      await tap('page-popup-top-layer');
      await wait(32);
      equal(await text('top-layer'), 'Popups show in the page.', 'the answer once the page has mounted');
    },
  },
];
