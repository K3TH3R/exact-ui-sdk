const EXACT = { exact: true };

export default [
  {
    name: 'Menu trigger named File advertises its menu, reflects whether it is open, and a click opens it with focus inside and closes it again',
    async run({ tap, press, one, named, attribute, visible, focusWithin, equal }) {
      await tap('page-menu');
      const trigger = await one('button', 'File', EXACT);
      equal([trigger, await attribute(trigger, 'aria-haspopup'), await attribute(trigger, 'aria-expanded')], ['menu-file-trigger', 'menu', 'false'], 'the trigger named File before it opens');
      await press('button', 'File', EXACT);
      equal([await attribute(trigger, 'aria-expanded'), await one('menu', 'File', EXACT), await visible('menu-file'), await focusWithin('menu')], ['true', 'menu-file', true, true], 'the trigger, the menu named File and the focus after a click on the trigger');
      await press('button', 'File', EXACT);
      equal([await named('menu', 'File', EXACT), await visible('menu-file'), await attribute(trigger, 'aria-expanded')], [[], false, 'false'], 'the menu and the trigger after a second click');
    },
  },
  {
    name: 'Menu opens on Enter, Space and ArrowDown at its trigger with the first item focused, and on ArrowUp with the last',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, focusedId, equal }) {
      await tap('page-menu');
      for (const key of ['Enter', ' ', 'ArrowDown']) {
        await focusNamed('button', 'File', EXACT);
        await keyFocused('menu-file-trigger', key);
        equal([await one('menuitem', 'New file'), await focusedId()], ['menu-new', 'menu-new'], `the item named New file after ${JSON.stringify(key)} on the trigger`);
        await keyAtFocus('Escape');
        equal(await focusedId(), 'menu-file-trigger', `the trigger named File after Escape, opened by ${JSON.stringify(key)}`);
      }
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'ArrowUp');
      equal([await one('menuitem', 'Delete'), await focusedId()], ['menu-delete', 'menu-delete'], 'the item named Delete after ArrowUp on the trigger');
    },
  },
  {
    name: 'Menu arrow keys skip separators, group labels and a disabled item, wrap at both ends, and Home and End reach the ends',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, focusedId, equal }) {
      await tap('page-menu');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'Enter');
      equal(await focusedId(), 'menu-new', 'the item named New file after Enter on the trigger');
      await keyAtFocus('ArrowDown');
      equal([await one('menuitem', 'Open…'), await focusedId()], ['menu-open', 'menu-open'], 'the item named Open… after ArrowDown');
      await keyAtFocus('ArrowDown');
      equal([await one('menuitemcheckbox', 'Show sidebar'), await focusedId()], ['menu-sidebar', 'menu-sidebar'], 'the checkbox item named Show sidebar after ArrowDown past Save, a separator and the label View');
      await keyAtFocus('ArrowUp');
      equal(await focusedId(), 'menu-open', 'the item named Open… after ArrowUp');
      await keyAtFocus('ArrowUp');
      await keyAtFocus('ArrowUp');
      equal([await one('menuitem', 'Delete'), await focusedId()], ['menu-delete', 'menu-delete'], 'the item named Delete after ArrowUp from the first item');
      await keyAtFocus('ArrowDown');
      equal(await focusedId(), 'menu-new', 'the item named New file after ArrowDown from the last item');
      await keyAtFocus('End');
      equal(await focusedId(), 'menu-delete', 'the item named Delete after End');
      await keyAtFocus('Home');
      equal(await focusedId(), 'menu-new', 'the item named New file after Home');
    },
  },
  {
    name: 'Menu typing a character moves to the next item that starts with it',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, focusedId, equal }) {
      await tap('page-menu');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'Enter');
      await keyAtFocus('d');
      equal([await one('menuitemradio', 'Date'), await focusedId()], ['menu-by-date', 'menu-by-date'], 'the radio item named Date after d');
      await new Promise((resolve) => setTimeout(resolve, 800));
      await keyAtFocus('d');
      equal([await one('menuitem', 'Delete'), await focusedId()], ['menu-delete', 'menu-delete'], 'the item named Delete after d again');
      await new Promise((resolve) => setTimeout(resolve, 800));
      await keyAtFocus('s');
      equal([await one('menuitemcheckbox', 'Show sidebar'), await focusedId()], ['menu-sidebar', 'menu-sidebar'], 'the checkbox item named Show sidebar after s, past the disabled item named Save');
    },
  },
  {
    name: 'Menu typing several characters quickly matches the whole prefix',
    async run({ tap, focusNamed, keyFocused, rawType, one, focusedId, equal }) {
      await tap('page-menu');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'Enter');
      await rawType('sho');
      equal([await one('menuitemcheckbox', 'Show sidebar'), await focusedId()], ['menu-sidebar', 'menu-sidebar'], 'the checkbox item named Show sidebar after sho');
    },
  },
  {
    name: 'Menu Enter on an item runs it, closes the menu and returns focus to the trigger',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, named, lastAction, focusedId, visible, equal }) {
      await tap('page-menu');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'Enter');
      await keyAtFocus('ArrowDown');
      await keyAtFocus('Enter');
      equal([await lastAction(), await named('menu', 'File', EXACT), await visible('menu-file'), await one('button', 'File', EXACT), await focusedId()], ['open', [], false, 'menu-file-trigger', 'menu-file-trigger'], 'the last action, the menu and the trigger after Enter on Open…');
    },
  },
  {
    name: 'Menu a click on an item runs it and closes the menu, and a click on a disabled item does nothing',
    async run({ tap, press, mouseClickOn, one, named, attribute, lastAction, visible, wait, equal }) {
      await tap('page-menu');
      await press('button', 'File', EXACT);
      const save = await one('menuitem', 'Save');
      equal(await attribute(save, 'aria-disabled'), 'true', 'aria-disabled on the item named Save');
      await mouseClickOn(save);
      await wait(100);
      equal([await lastAction(), await one('menu', 'File', EXACT), await visible('menu-file')], ['', 'menu-file', true], 'the last action and the menu after a click on the disabled item named Save');
      await press('menuitem', 'Delete');
      equal([await lastAction(), await named('menu', 'File', EXACT), await visible('menu-file')], ['delete', [], false], 'the last action and the menu after a click on Delete');
      await press('button', 'File', EXACT);
      equal(await lastAction(), 'delete', 'the last action after a quick click opens the menu again');
    },
  },
  {
    name: 'Menu checkbox items toggle on a click and on Space, and radio items check one value, keeping the menu open',
    async run({ tap, press, focusNamed, keyFocused, one, attribute, visible, equal }) {
      await tap('page-menu');
      await press('button', 'File', EXACT);
      const sidebar = await one('menuitemcheckbox', 'Show sidebar');
      equal(await attribute(sidebar, 'aria-checked'), 'true', 'the checkbox item named Show sidebar at first');
      await press('menuitemcheckbox', 'Show sidebar');
      equal([await attribute(sidebar, 'aria-checked'), await visible('menu-file')], ['false', true], 'the checkbox item and the menu after a click');
      await focusNamed('menuitemcheckbox', 'Show sidebar');
      await keyFocused('menu-sidebar', ' ');
      equal([await attribute(sidebar, 'aria-checked'), await visible('menu-file')], ['true', true], 'the checkbox item and the menu after Space');
      const name = await one('menuitemradio', 'Name');
      const date = await one('menuitemradio', 'Date');
      equal(await attribute(name, 'aria-checked'), 'true', 'the radio item named Name at first');
      await press('menuitemradio', 'Date');
      equal([await attribute(date, 'aria-checked'), await attribute(name, 'aria-checked'), await visible('menu-file')], ['true', 'false', true], 'the radio items and the menu after a click on Date');
    },
  },
  {
    name: 'Menu hovering an item focuses it',
    async run({ tap, press, hover, one, focusedId, equal }) {
      await tap('page-menu');
      await press('button', 'File', EXACT);
      await hover(await one('menuitem', 'Open…'));
      equal(await focusedId(), 'menu-open', 'the focus after hovering the item named Open…');
    },
  },
  {
    name: 'Menu closes on Escape with focus back on its trigger, on a click outside, and on Tab and Shift+Tab, which move on from the trigger',
    async run({ tap, press, focusNamed, keyFocused, keyAtFocus, one, named, focusedId, focusWithin, mouseClickAt, equal }) {
      await tap('page-menu');
      await press('button', 'File', EXACT);
      await keyAtFocus('Escape');
      equal([await named('menu', 'File', EXACT), await one('button', 'File', EXACT), await focusedId()], [[], 'menu-file-trigger', 'menu-file-trigger'], 'the menu and the trigger after Escape');
      await press('button', 'File', EXACT);
      await mouseClickAt(5, 5);
      equal([await named('menu', 'File', EXACT), await focusedId() === 'menu-file-trigger', await focusWithin('menu')], [[], false, false], 'the menu, and focus off the trigger and the menu, after a click at 5, 5');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'Enter');
      equal(await focusedId(), 'menu-new', 'the item named New file after Enter on the trigger');
      await keyAtFocus('Tab');
      equal([await named('menu', 'File', EXACT), await focusWithin('menu'), await one('button', 'After', EXACT), await focusedId()], [[], false, 'menu-after', 'menu-after'], 'the menu and the focus after Tab');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'Enter');
      await keyAtFocus('Shift+Tab');
      equal([await named('menu', 'File', EXACT), await one('button', 'Before', EXACT), await focusedId()], [[], 'menu-before', 'menu-before'], 'the menu and the focus after Shift+Tab');
    },
  },
  {
    name: 'Menu stays open on an Escape keydown an input method is composing, and closes on the next Escape',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, named, evaluate, wait, equal }) {
      await tap('page-menu');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'Enter');
      await evaluate(`document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, cancelable: true }))`);
      await wait(100);
      equal(await one('menu', 'File', EXACT), 'menu-file', 'the menu after a composing Escape');
      await keyAtFocus('Escape');
      equal(await named('menu', 'File', EXACT), [], 'the menu after Escape');
    },
  },
  {
    name: 'Menu opened by a virtual click on its trigger or from code focuses its first item',
    async run({ tap, press, one, focusedId, evaluate, keyAtFocus, equal }) {
      await tap('page-menu');
      await evaluate(`document.querySelector('[data-testid="${await one('button', 'File', EXACT)}"]').click()`);
      equal(await focusedId(), 'menu-new', 'the focus after a virtual click on the trigger');
      await keyAtFocus('Escape');
      await press('button', 'Open with controller');
      equal([await one('menuitem', 'New file'), await focusedId()], ['menu-new', 'menu-new'], 'the item named New file after Open with controller');
    },
  },
  {
    name: 'Menu opens below its trigger, lined up with its left edge',
    async run({ tap, press, boxOf, equal }) {
      await tap('page-menu');
      await press('button', 'File', EXACT);
      const menu = await boxOf('menu-file');
      const anchor = await boxOf('menu-file-trigger');
      equal([menu.y >= anchor.y + anchor.height - 1, Math.abs(menu.x - anchor.x) <= 1], [true, true], 'the menu below the trigger, its left edge on the trigger\'s');
    },
  },
  {
    name: 'Menu checkbox item whose caller keeps it checked stays checked, and radio items follow the caller and a choice',
    async run({ tap, press, one, attribute, lastAction, equal }) {
      await tap('page-menu-cases');
      await press('button', 'Edit', EXACT);
      const pinned = await one('menuitemcheckbox', 'Pinned');
      equal(await attribute(pinned, 'aria-checked'), 'true', 'the checkbox item named Pinned at first');
      await press('menuitemcheckbox', 'Pinned');
      equal([await attribute(pinned, 'aria-checked'), await lastAction()], ['true', 'unpinned'], 'the checkbox item named Pinned and the reported change after a click');
      await press('menuitemradio', 'Right');
      equal([await attribute(await one('menuitemradio', 'Right'), 'aria-checked'), await attribute(await one('menuitemradio', 'Left'), 'aria-checked')], ['true', 'false'], 'the radio items named Right and Left after a click on Right');
    },
  },
  {
    name: 'Menu radio items follow a value the caller changes while the menu is closed',
    async run({ tap, press, one, attribute, equal }) {
      await tap('page-menu-cases');
      await press('button', 'Align right');
      await press('button', 'Edit', EXACT);
      equal([await attribute(await one('menuitemradio', 'Right'), 'aria-checked'), await attribute(await one('menuitemradio', 'Left'), 'aria-checked')], ['true', 'false'], 'the radio items named Right and Left after Align right');
    },
  },
  {
    name: 'Menu with a disabled trigger is a disabled button that opens nothing',
    async run({ tap, one, ax, named, mouseClickOn, equal }) {
      await tap('page-menu-cases');
      const locked = await one('button', 'Locked', EXACT);
      equal((await ax(locked)).states.disabled, true, 'the trigger named Locked, disabled');
      await mouseClickOn(locked);
      equal(await named('menu', 'Locked', EXACT), [], 'the menu named Locked after a click on its trigger');
    },
  },
  {
    name: 'Menu opens again after each way it closes: its trigger, Escape and an item',
    async run({ tap, press, keyAtFocus, one, named, equal }) {
      await tap('page-menu');
      for (const [how, close] of [['its trigger', () => press('button', 'File', EXACT)], ['Escape', () => keyAtFocus('Escape')], ['an item', () => press('menuitem', 'New file')]]) {
        await press('button', 'File', EXACT);
        equal(await one('menu', 'File', EXACT), 'menu-file', `the menu once opened before closing by ${how}`);
        await close();
        equal(await named('menu', 'File', EXACT), [], `the menu after closing by ${how}`);
      }
      await press('button', 'File', EXACT);
      equal(await one('menu', 'File', EXACT), 'menu-file', 'the menu opened once more');
    },
  },
  {
    name: 'Menu is named by its trigger and exposes its items, separators and groups, with no findings',
    async run({ tap, press, one, ax, elements, findings, equal }) {
      await tap('page-menu');
      equal(await findings(), [], 'findings while closed');
      await press('button', 'File', EXACT);
      const id = await one('menu', 'File', EXACT);
      const menu = await ax(id);
      const all = await elements();
      const parentOf = (element) => all.find((other) => other.i === element.parent);
      const depth = (element) => { let n = 0; for (let at = parentOf(element); at && at.i !== menu.i; at = parentOf(at)) if (!['generic', 'none'].includes(at.role)) n += 1; return n; };
      const inside = (element) => { for (let at = parentOf(element); at; at = parentOf(at)) if (at.i === menu.i) return true; return false; };
      const tree = all.filter((element) => inside(element) && ['menuitem', 'menuitemcheckbox', 'menuitemradio', 'separator', 'group'].includes(element.role)).map((element) => [depth(element), element.role, element.name ?? '', element.states?.checked ?? null, element.states?.disabled ?? null]);
      equal([id, menu.role, menu.name], ['menu-file', 'menu', 'File'], 'the menu');
      equal(tree, [
        [0, 'menuitem', 'New file', null, null], [0, 'menuitem', 'Open…', null, null], [0, 'menuitem', 'Save', null, true], [0, 'separator', '', null, null],
        [0, 'group', 'View', null, null], [1, 'menuitemcheckbox', 'Show sidebar', true, null], [1, 'menuitemcheckbox', 'Show status bar', false, null], [0, 'separator', '', null, null],
        [0, 'group', 'Sort by', null, null], [1, 'menuitemradio', 'Name', true, null], [1, 'menuitemradio', 'Date', false, null], [1, 'menuitemradio', 'Size', false, null], [0, 'separator', '', null, null],
        [0, 'menuitem', 'Delete', null, null],
      ], 'the accessibility tree of the menu named File');
      equal(await findings(), [], 'findings while open');
    },
  },
  {
    name: 'Menu has no clipped or overflowing layout at the largest text size',
    async run({ tap, press, largestText, evaluate, equal }) {
      const judged = (lines) => lines.filter((line) => !/^\s+overlap\s/.test(line));
      await tap('page-menu');
      await press('button', 'File', EXACT);
      equal(judged(await largestText('the menu File')), [], 'largest text size findings other than the open menu overlapping the page, with the menu File open');
      equal(await evaluate(`(() => { const r = document.querySelector('[data-testid="menu-file"]').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })()`), true, 'the menu File inside the viewport\'s width');
    },
  },
  {
    name: 'Largest text size: the menu Edit has no layout finding',
    async run({ tap, press, largestText, equal }) {
      await tap('page-menu-cases');
      await press('button', 'Edit', EXACT);
      equal((await largestText('the menu Edit')).filter((line) => !/^\s+overlap\s/.test(line)), [], 'largest text size findings other than the open menu overlapping the page, with the menu Edit open');
    },
  },
  {
    name: 'Menu submenu advertises its panel and opens on ArrowRight, Enter and Space with focus on the first item',
    async run({ tap, focus, keyFocused, keyAtFocus, rawType, one, attribute, focusedId, findings, equal }) {
      await tap('page-menu-cases');
      await focus('actions-trigger');
      await keyFocused('actions-trigger', 'Enter');
      await rawType('sha');
      const trigger = await one('menuitem', 'Share', EXACT);
      equal([await focusedId(), await attribute(trigger, 'aria-haspopup'), await attribute(trigger, 'aria-controls'), await attribute('share-chevron', 'aria-hidden')], [trigger, 'menu', 'share', 'true'], 'the focused Share trigger and decorative chevron');
      for (const key of ['ArrowRight', 'Enter', ' ']) {
        equal(await attribute(trigger, 'aria-expanded'), 'false', 'collapsed before opening');
        await keyFocused(trigger, key);
        const panel = await one('menu', 'Share', EXACT);
        equal([await attribute(trigger, 'aria-expanded'), await attribute(panel, 'aria-labelledby'), await focusedId()], ['true', trigger, await one('menuitem', 'Email', EXACT)], `Share after ${JSON.stringify(key)}`);
        equal(await findings(), [], 'accessibility findings with a submenu open');
        await keyAtFocus('ArrowLeft');
        equal([await focusedId(), await one('menu', 'Actions', EXACT)], [trigger, 'actions'], 'ArrowLeft restores focus inside the parent');
      }
    },
  },
  {
    name: 'Menu submenu wraps within its own items and Escape or ArrowLeft returns one level at a time',
    async run({ tap, focus, keyFocused, focusedId, named, equal }) {
      await tap('page-menu-cases');
      await tap('actions-trigger');
      await focus('share-trigger');
      await keyFocused('share-trigger', 'ArrowRight');
      await keyFocused('email', 'ArrowUp');
      await keyFocused('more-trigger', 'ArrowDown');
      await keyFocused('email', 'End');
      for (const back of ['ArrowLeft', 'Escape']) {
        await keyFocused('more-trigger', 'ArrowRight');
        await keyFocused('embed', back);
        equal([await focusedId(), await named('menu', '')], ['more-trigger', ['actions', 'share']], `only More closes on ${back}`);
      }
      await keyFocused('more-trigger', 'Escape');
      equal([await focusedId(), await named('menu', '')], ['share-trigger', ['actions']], 'Escape leaves Actions open');
      await keyFocused('share-trigger', 'Escape');
      equal([await focusedId(), await named('menu', '')], ['actions-trigger', []], 'Escape closes Actions');
    },
  },
  {
    name: 'Menu submenu selection by click or keyboard closes the whole chain and returns focus to the root trigger',
    async run({ tap, press, focusedId, keyFocused, lastAction, named, equal }) {
      await tap('page-menu-cases');
      await tap('actions-trigger');
      await press('menuitem', 'Share', EXACT);
      equal(await focusedId(), 'email', 'clicking Share focuses Email');
      await press('menuitem', 'Email', EXACT);
      equal([await lastAction(), await named('menu', ''), await focusedId()], ['email', [], 'actions-trigger'], 'Email closes both menus');
      await keyFocused('actions-trigger', 'Enter');
      await keyFocused('new', 'ArrowDown');
      await keyFocused('share-trigger', 'ArrowRight');
      await keyFocused('email', 'End');
      await keyFocused('more-trigger', 'ArrowRight');
      await keyFocused('embed', 'Enter');
      equal([await lastAction(), await named('menu', ''), await focusedId()], ['embed', [], 'actions-trigger'], 'Embed closes all three menus');
    },
  },
  {
    name: 'Menu submenu opens on hover, aligns its first item with the trigger and closes with the root on an outside click',
    async run({ tap, hover, boxOf, one, mouseClickAt, named, equal }) {
      await tap('page-menu-cases');
      await tap('actions-trigger');
      await hover('share-trigger');
      const parent = await boxOf('actions');
      const child = await boxOf(await one('menu', 'Share', EXACT));
      equal([child.x >= parent.x + parent.width - 8, Math.abs((await boxOf('email')).y - (await boxOf('share-trigger')).y) <= 1], [true, true], 'Share to the right, with Email aligned to its trigger');
      await mouseClickAt(5, 5);
      equal(await named('menu', ''), [], 'outside click closes both menus');
    },
  },
  {
    name: 'Menu submenu with a disabled trigger ignores hover, click, ArrowRight, Enter and Space',
    async run({ tap, hover, mouseClickOn, focus, keyFocused, one, attribute, focusedId, named, equal }) {
      await tap('page-menu-cases');
      await tap('actions-trigger');
      const trigger = await one('menuitem', 'Publish', EXACT);
      equal(await attribute(trigger, 'aria-disabled'), 'true', 'Publish is disabled');
      await hover(trigger);
      equal(await named('menu', ''), ['actions'], 'no submenu on hover');
      await mouseClickOn(trigger);
      equal(await named('menu', ''), ['actions'], 'no submenu on click');
      await focus(trigger);
      for (const key of ['ArrowRight', 'Enter', ' ']) {
        await keyFocused(trigger, key);
        equal([await focusedId(), await attribute(trigger, 'aria-expanded'), await named('menu', '')], [trigger, 'false', ['actions']], `Publish stays closed after ${JSON.stringify(key)}`);
      }
    },
  },
  {
    name: 'Menu action items keep their names, hide icons and shortcut hints, expose platform shortcuts and respect disabled',
    async run({ tap, one, ax, attribute, text, visible, boxOf, mouseClickOn, lastAction, focusedId, named, equal }) {
      await tap('page-menu-cases');
      await tap('actions-trigger');
      const create = await one('menuitem', 'New file', EXACT);
      const erase = await one('menuitem', 'Erase', EXACT);
      equal([await visible('new-icon'), await attribute('new-icon', 'aria-hidden'), await visible('new-shortcut'), await attribute('new-shortcut', 'aria-hidden')], [true, 'true', true, 'true'], 'the symbol and hint are visible decorations');
      const icon = await boxOf('new-icon');
      const hint = await boxOf('new-shortcut');
      equal([await attribute('new-icon', 'data-symbol-source'), icon.x + icon.width < hint.x, Math.abs(icon.y + icon.height / 2 - hint.y - hint.height / 2) <= 1], ['symbol:pencil', true, true], 'leading symbol and trailing shortcut on one line');
      equal([await text('new-shortcut'), await attribute(create, 'aria-keyshortcuts')], ['\u2066⌘N\u2069', 'Meta+N'], 'Apple shortcut');
      equal([await visible('erase-icon'), await text('erase-shortcut'), await attribute(erase, 'aria-keyshortcuts'), (await ax(erase)).states.disabled], [false, '\u2066Ctrl+Backspace\u2069', 'Control+Backspace', true], 'disabled action with a special key and no icon');
      await mouseClickOn(erase);
      equal([await lastAction(), await named('menu', '')], ['', ['actions']], 'Erase does nothing');
      await mouseClickOn(create);
      equal([await lastAction(), await named('menu', ''), await focusedId()], ['new', [], 'actions-trigger'], 'New file runs and closes the menu');
    },
  },
  {
    name: 'Menu submenu reverses arrow keys and placement in RTL while shortcut glyphs stay left to right',
    async run({ tap, evaluate, carrierCall, focus, keyFocused, focusedId, boxOf, named, equal }) {
      await tap('page-menu-cases');
      await carrierCall('Emulation.setDeviceMetricsOverride', { width: 1000, height: 900, deviceScaleFactor: 1, mobile: false });
      await evaluate(`Object.assign(document.getElementById('actions').parentElement.style, { direction: 'rtl', alignSelf: 'center' })`);
      await tap('actions-trigger');
      const glyphs = await evaluate(`(() => {
        const node = document.querySelector('[data-testid="new-shortcut"]').firstChild;
        const range = document.createRange();
        return [1, 2].map(i => { range.setStart(node, i); range.setEnd(node, i + 1); return range.getBoundingClientRect().x; });
      })()`);
      equal(glyphs[0] < glyphs[1], true, 'the Command symbol precedes N');
      await focus('share-trigger');
      await keyFocused('share-trigger', 'ArrowLeft');
      const parent = await boxOf('actions');
      const child = await boxOf('share');
      equal([await focusedId(), child.x + child.width <= parent.x + 8], ['email', true], 'Share opens to the left on ArrowLeft');
      await keyFocused('email', 'ArrowRight');
      equal([await focusedId(), await named('menu', '')], ['share-trigger', ['actions']], 'ArrowRight returns to Share');
    },
  },
  {
    name: 'Menu submenu flips at the right edge and closes when the pointer highlights a sibling',
    async run({ tap, evaluate, hover, boxOf, one, focusedId, named, equal }) {
      await tap('page-menu-cases');
      await evaluate(`document.getElementById('actions').parentElement.style.alignSelf = 'flex-end'`);
      await tap('actions-trigger');
      await hover('share-trigger');
      const parent = await boxOf('actions');
      const child = await boxOf(await one('menu', 'Share', EXACT));
      equal(child.x + child.width <= parent.x + 8, true, 'Share flips to the left');
      await hover('delete');
      equal([await focusedId(), await named('menu', '')], ['delete', ['actions']], 'pointing at Delete closes Share');
    },
  },
  {
    name: 'Menu and submenu stay mounted during menuOut and disappear when the exit animation finishes',
    async run({ tap, focus, keyFocused, evaluate, until, visible, named, equal }) {
      await tap('page-menu-cases');
      await tap('actions-trigger');
      await focus('share-trigger');
      await keyFocused('share-trigger', 'ArrowRight');
      await evaluate(`(() => {
        window.menuExits = [];
        document.addEventListener('animationstart', e => {
          if (e.animationName === 'menuOut') window.menuExits.push([e.target.id, e.target.isConnected, e.target.getBoundingClientRect().width > 0, e.target.matches(':popover-open')]);
        });
      })()`);
      const exits = [];
      for (const [item, menu] of [['email', 'share'], ['share-trigger', 'actions']]) {
        await keyFocused(item, 'Escape');
        exits.push([menu, true, true, false]);
        await until(() => evaluate('window.menuExits'), exits, 'the closing panel still paints during menuOut');
        await until(() => visible(menu), false, 'the panel disappears after menuOut');
      }
      equal(await named('menu', ''), [], 'both menus are closed');
    },
  },
  {
    name: 'WebKit Menu submenus open by pointer or key, restore focus and close the chain on selection',
    engine: 'webkit',
    async run({ pageAt, click, focus, key, hoverOn, focusedId, equal }) {
      const page = await pageAt('page-menu-cases', { clock: 'real' });
      const menus = () => page.getByRole('menu').count();
      await click(page, 'actions-trigger');
      await hoverOn(page, 'publish-trigger');
      await click(page, 'publish-trigger', { force: true });
      equal(await menus(), 1, 'disabled Publish stays closed');
      await hoverOn(page, 'share-trigger');
      equal(await menus(), 2, 'hover opens Share');
      await key(page, 'Escape');
      equal([await menus(), await focusedId(page)], [1, 'share-trigger'], 'Escape closes only Share');
      await click(page, 'share-trigger');
      equal(await focusedId(page), 'email', 'click focuses Email');
      await key(page, 'ArrowLeft');
      for (const open of ['Enter', 'Space', 'ArrowRight']) {
        await key(page, open);
        equal([await menus(), await focusedId(page)], [2, 'email'], `Share on ${open}`);
        await key(page, 'ArrowLeft');
        equal(await focusedId(page), 'share-trigger', 'ArrowLeft restores focus');
      }
      await key(page, 'ArrowRight');
      await key(page, 'End');
      await key(page, 'ArrowRight');
      equal([await menus(), await focusedId(page)], [3, 'embed'], 'More focuses Embed');
      await key(page, 'Enter');
      equal([await menus(), await focusedId(page), await page.getByTestId('last-action').textContent()], [0, 'actions-trigger', 'embed'], 'Embed closes the chain');
      await click(page, 'actions-trigger');
      const create = page.getByRole('menuitem', { name: 'New file', exact: true });
      equal([await create.getAttribute('aria-keyshortcuts'), await page.getByTestId('new-icon').getAttribute('aria-hidden'), await page.getByTestId('new-shortcut').textContent()], ['Meta+N', 'true', '\u2066⌘N\u2069'], 'the action name excludes the icon and hint');
      await click(page, 'erase', { force: true });
      equal([await menus(), await page.getByTestId('last-action').textContent()], [1, 'embed'], 'disabled Erase does nothing');
      await focus(page, 'new');
      await key(page, 'Enter');
      equal([await menus(), await page.getByTestId('last-action').textContent()], [0, 'new'], 'New file runs');
    },
  },
];
