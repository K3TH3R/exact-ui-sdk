const EXACT = { exact: true };
const TRIGGERS = ['bar-trigger-file', 'bar-trigger-edit', 'bar-trigger-view', 'bar-trigger-profiles', 'bar-trigger-help'];

const enter = async ({ focus, keyAtFocus, focusedId, equal }) => {
  await focus('menubar-before');
  await keyAtFocus('Tab');
  equal(await focusedId(), 'bar-trigger-file', 'the focus after Tab from Before');
};
const openMenus = ({ named }) => named('menu', '');
const away = ({ carrierCall }) => carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 700, button: 'none' });
const stops = ({ evaluate }) => evaluate(`[...document.querySelectorAll('[role="menubar"] [tabindex="0"]')].map((el) => el.dataset.testid)`);

export default [
  {
    name: 'Menubar is named and horizontal, and its triggers are menu items that say they open a menu and whether it is open',
    async run({ tap, one, attribute, press, equal }) {
      await tap('page-menubar');
      equal([await one('menubar', 'Editor', EXACT), await attribute('bar', 'aria-orientation')], ['bar', 'horizontal'], 'the menubar named Editor and its orientation');
      equal([await one('menuitem', 'File', EXACT), await attribute('bar-trigger-file', 'aria-haspopup'), await attribute('bar-trigger-file', 'aria-expanded')], ['bar-trigger-file', 'menu', 'false'], 'the trigger named File');
      await press('menuitem', 'View', EXACT);
      equal([await one('menu', 'View', EXACT), await attribute('bar-trigger-view', 'aria-expanded'), await attribute('bar-trigger-file', 'aria-expanded')], ['bar-menu-view', 'true', 'false'], 'the menu named View, its trigger and the trigger named File after a press on View');
    },
  },
  {
    name: 'Menubar is one Tab stop, on its first trigger, and Tab comes back to the trigger used last',
    async run(t) {
      const { tap, keyAtFocus, keyAtPage, focusedId, equal } = t;
      await tap('page-menubar');
      equal(await stops(t), ['bar-trigger-file'], 'the triggers with tabindex 0 at rest');
      await enter(t);
      await keyAtFocus('Tab');
      equal(await focusedId(), 'menubar-after', 'the focus after Tab from the trigger named File');
      await keyAtPage('Shift+Tab');
      equal(await focusedId(), 'bar-trigger-file', 'the focus after Shift+Tab from After');
      await keyAtFocus('ArrowRight');
      equal(await focusedId(), 'bar-trigger-edit', 'the focus after ArrowRight');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'menubar-after', 'the focus after Tab from the trigger named Edit');
      await keyAtPage('Shift+Tab');
      equal([await focusedId(), await stops(t)], ['bar-trigger-edit', ['bar-trigger-edit']], 'the focus and the tab stop after Shift+Tab back');
    },
  },
  {
    name: 'Menubar Left and Right move between triggers, wrapping, and Home and End go to the ends, opening nothing',
    async run(t) {
      const { tap, keyAtFocus, focusedId, equal } = t;
      await tap('page-menubar');
      await enter(t);
      const seen = [];
      for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'Home', 'End', 'ArrowRight', 'ArrowLeft']) {
        await keyAtFocus(key);
        seen.push(await focusedId());
      }
      equal(seen, ['bar-trigger-edit', 'bar-trigger-view', 'bar-trigger-edit', 'bar-trigger-file', 'bar-trigger-help', 'bar-trigger-file', 'bar-trigger-help'], 'the focus after ArrowRight, ArrowRight, ArrowLeft, Home, End, ArrowRight and ArrowLeft');
      equal(await openMenus(t), [], 'the open menus');
    },
  },
  {
    name: 'Menubar ArrowDown, Enter and Space open a menu at its first item, and ArrowUp at its last',
    async run(t) {
      const { tap, keyAtFocus, focus, focusedId, attribute, one, equal } = t;
      await tap('page-menubar');
      for (const key of ['ArrowDown', 'Enter', ' ']) {
        await focus('bar-trigger-file');
        await keyAtFocus(key);
        equal([await one('menu', 'File', EXACT), await focusedId(), await attribute('bar-trigger-file', 'aria-expanded')], ['bar-menu-file', 'bar-item-new-tab', 'true'], `the menu named File, the focus and the trigger after ${JSON.stringify(key)}`);
        await keyAtFocus('Escape');
      }
      await focus('bar-trigger-file');
      await keyAtFocus('ArrowUp');
      equal(await focusedId(), 'bar-item-print', 'the focus after ArrowUp on the trigger named File');
    },
  },
  {
    name: 'Menubar Escape closes the menu and focuses its trigger, also in a menu reached with ArrowRight',
    async run(t) {
      const { tap, keyAtFocus, focusedId, equal } = t;
      await tap('page-menubar');
      await enter(t);
      await keyAtFocus('ArrowRight');
      await keyAtFocus('Enter');
      equal(await focusedId(), 'bar-item-undo', 'the focus after Enter on the trigger named Edit');
      await keyAtFocus('Escape');
      equal([await openMenus(t), await focusedId()], [[], 'bar-trigger-edit'], 'the open menus and the focus after Escape');
      await keyAtFocus('Home');
      await keyAtFocus('ArrowDown');
      await keyAtFocus('ArrowRight');
      equal(await focusedId(), 'bar-item-undo', 'the focus after ArrowRight in the menu named File');
      await keyAtFocus('Escape');
      equal([await openMenus(t), await focusedId()], [[], 'bar-trigger-edit'], 'the open menus and the focus after Escape in the menu reached with ArrowRight');
    },
  },
  {
    name: 'Menubar Tab and Shift+Tab in an open menu close it and move past the menubar and before it',
    async run(t) {
      const { tap, keyAtFocus, keyAtPage, focusedId, equal } = t;
      await tap('page-menubar');
      await enter(t);
      await keyAtFocus('ArrowDown');
      equal(await focusedId(), 'bar-item-new-tab', 'the focus after ArrowDown');
      await keyAtFocus('Tab');
      equal([await openMenus(t), await focusedId()], [[], 'menubar-after'], 'the open menus and the focus after Tab in the menu named File');
      await keyAtPage('Shift+Tab');
      await keyAtFocus('ArrowRight');
      await keyAtFocus('ArrowDown');
      equal(await focusedId(), 'bar-item-undo', 'the focus after ArrowRight and ArrowDown');
      await keyAtPage('Shift+Tab');
      equal([await openMenus(t), await focusedId()], [[], 'menubar-before'], 'the open menus and the focus after Shift+Tab in the menu named Edit');
    },
  },
  {
    name: 'Menubar Right in an open menu opens the next menu at its first item and Left the previous, and a disabled one takes focus on its trigger with no menu',
    async run(t) {
      const { tap, keyAtFocus, focusedId, one, attribute, equal } = t;
      await tap('page-menubar');
      await enter(t);
      await keyAtFocus('ArrowDown');
      await keyAtFocus('ArrowRight');
      equal([await openMenus(t), await focusedId(), await attribute('bar-trigger-file', 'aria-expanded')], [['bar-menu-edit'], 'bar-item-undo', 'false'], 'the open menus, the focus and the trigger named File after ArrowRight in the menu named File');
      await keyAtFocus('ArrowLeft');
      equal([await openMenus(t), await focusedId()], [['bar-menu-file'], 'bar-item-new-tab'], 'the open menus and the focus after ArrowLeft in the menu named Edit');
      await keyAtFocus('ArrowLeft');
      equal([await openMenus(t), await focusedId(), await one('menuitem', 'Help', EXACT)], [[], 'bar-trigger-help', 'bar-trigger-help'], 'the open menus and the focus after ArrowLeft from the menu named File onto the disabled trigger named Help');
    },
  },
  {
    name: 'Menubar a press opens a menu with focus on the menu, ArrowDown then reaches its first item, a press on its trigger closes it, and a press outside closes it',
    async run(t) {
      const { tap, mouseClickOn, mouseClickAt, keyAtFocus, focusedId, equal } = t;
      await tap('page-menubar');
      await mouseClickOn('bar-trigger-file');
      equal([await openMenus(t), await focusedId()], [['bar-menu-file'], 'bar-menu-file'], 'the open menus and the focus after a press on File');
      await keyAtFocus('ArrowDown');
      equal(await focusedId(), 'bar-item-new-tab', 'the focus after ArrowDown');
      await mouseClickOn('bar-trigger-file');
      equal(await openMenus(t), [], 'the open menus after a second press on File');
      await mouseClickOn('bar-trigger-file');
      await mouseClickAt(5, 600);
      equal(await openMenus(t), [], 'the open menus after a press outside');
    },
  },
  {
    name: 'Menubar while a menu is open, pointing at another trigger opens its menu with focus on it, and a press on that trigger keeps it open',
    async run(t) {
      const { tap, mouseClickOn, hover, keyAtFocus, focusedId, equal } = t;
      await tap('page-menubar');
      await mouseClickOn('bar-trigger-file');
      await hover('bar-trigger-view');
      equal([await openMenus(t), await focusedId()], [['bar-menu-view'], 'bar-menu-view'], 'the open menus and the focus after pointing at View');
      await keyAtFocus('ArrowDown');
      equal(await focusedId(), 'bar-item-bookmarks', 'the focus after ArrowDown');
      await hover('bar-trigger-edit');
      await mouseClickOn('bar-trigger-edit');
      equal(await openMenus(t), ['bar-menu-edit'], 'the open menus after pointing at Edit and pressing it');
      await mouseClickOn('bar-trigger-edit');
      equal(await openMenus(t), [], 'the open menus after pressing Edit again');
    },
  },
  {
    name: 'Menubar pointing at a disabled trigger while a menu is open closes it and focuses the trigger, and pointing at another trigger then opens its menu',
    async run(t) {
      const { tap, mouseClickOn, hover, focusedId, equal } = t;
      await tap('page-menubar');
      await mouseClickOn('bar-trigger-file');
      await hover('bar-trigger-help');
      equal([await openMenus(t), await focusedId()], [[], 'bar-trigger-help'], 'the open menus and the focus after pointing at the disabled trigger named Help');
      await hover('bar-trigger-view');
      equal(await openMenus(t), ['bar-menu-view'], 'the open menus after pointing at View');
    },
  },
  {
    name: 'Menubar pointing at triggers while every menu is closed opens nothing',
    async run(t) {
      const { tap, hover, equal } = t;
      await tap('page-menubar');
      await hover('bar-trigger-file');
      await hover('bar-trigger-edit');
      equal(await openMenus(t), [], 'the open menus after pointing at File and Edit');
    },
  },
  {
    name: 'Menubar choosing an item runs it, closes the menu and focuses its trigger',
    async run(t) {
      const { tap, keyAtFocus, focusedId, lastAction, equal } = t;
      await tap('page-menubar');
      await enter(t);
      await keyAtFocus('ArrowDown');
      await keyAtFocus('ArrowDown');
      await keyAtFocus('Enter');
      equal([await lastAction(), await openMenus(t), await focusedId()], ['new-window', [], 'bar-trigger-file'], 'the last action, the open menus and the focus after Enter on New Window');
    },
  },
  {
    name: 'Menubar checkbox and radio items report their changes, keep the menu open and show what the caller holds',
    async run(t) {
      const { tap, press, mouseClickOn, keyAtFocus, one, attribute, lastAction, equal } = t;
      await tap('page-menubar');
      await mouseClickOn('bar-trigger-view');
      await press('menuitemcheckbox', 'Show full URLs');
      equal([await lastAction(), await attribute(await one('menuitemcheckbox', 'Show full URLs'), 'aria-checked'), await openMenus(t)], ['urls: on', 'true', ['bar-menu-view']], 'the last action, the checkbox item and the open menus after a press on Show full URLs');
      await keyAtFocus('Escape');
      equal(await openMenus(t), [], 'the open menus after Escape');
      await mouseClickOn('bar-trigger-profiles');
      equal(await attribute(await one('menuitemradio', 'Inès'), 'aria-checked'), 'true', 'the radio item named Inès at first');
      await press('menuitemradio', 'Kofi');
      equal([await lastAction(), await attribute('bar-item-kofi', 'aria-checked'), await attribute('bar-item-ines', 'aria-checked')], ['profile: kofi', 'true', 'false'], 'the last action and the radio items after a press on Kofi');
      equal(await openMenus(t), ['bar-menu-profiles'], 'the open menus after a press on Kofi');
    },
  },
  {
    name: 'Menubar disabled item in a menu says it is disabled, does nothing when pressed, and the arrows pass over it',
    async run(t) {
      const { tap, keyAtFocus, mouseClickOn, focusedId, attribute, lastAction, wait, equal } = t;
      await tap('page-menubar');
      await enter(t);
      await keyAtFocus('ArrowRight');
      await keyAtFocus('ArrowDown');
      await keyAtFocus('ArrowDown');
      equal([await focusedId(), await attribute('bar-item-redo', 'aria-disabled')], ['bar-item-cut', 'true'], 'the focus after ArrowDown past the disabled item named Redo');
      await mouseClickOn('bar-item-redo');
      await wait(100);
      equal([await lastAction(), await openMenus(t)], ['', ['bar-menu-edit']], 'the last action and the open menus after a press on Redo');
    },
  },
  {
    name: 'Menubar with loop off stops the arrows at the ends',
    async run(t) {
      const { tap, keyAtFocus, focusedId, equal } = t;
      await tap('page-menubar-loop-off');
      await enter(t);
      await keyAtFocus('ArrowLeft');
      equal(await focusedId(), 'bar-trigger-file', 'the focus after ArrowLeft on the first trigger');
      await keyAtFocus('End');
      await keyAtFocus('ArrowRight');
      equal(await focusedId(), 'bar-trigger-help', 'the focus after ArrowRight on the last trigger');
      await keyAtFocus('Home');
      await keyAtFocus('ArrowDown');
      await keyAtFocus('ArrowLeft');
      equal([await openMenus(t), await focusedId()], [['bar-menu-file'], 'bar-item-new-tab'], 'the open menus and the focus after ArrowLeft in the first menu');
    },
  },
  {
    name: 'Menubar vertical moves with Up and Down, opens a menu to the side with Right, and Left in it closes it',
    async run(t) {
      const { tap, keyAtFocus, focusedId, attribute, boxOf, equal } = t;
      await tap('page-menubar-vertical');
      equal(await attribute('bar', 'aria-orientation'), 'vertical', 'the orientation');
      await enter(t);
      await keyAtFocus('ArrowDown');
      equal(await focusedId(), 'bar-trigger-edit', 'the focus after ArrowDown');
      await keyAtFocus('ArrowRight');
      equal(await focusedId(), 'bar-item-undo', 'the focus after ArrowRight');
      const menu = await boxOf('bar-menu-edit');
      const trigger = await boxOf('bar-trigger-edit');
      equal(menu.x >= trigger.x + trigger.width - 1, true, 'the menu named Edit beside its trigger');
      await keyAtFocus('ArrowRight');
      equal([await openMenus(t), await focusedId()], [['bar-menu-edit'], 'bar-item-undo'], 'the open menus and the focus after ArrowRight in the menu');
      await keyAtFocus('ArrowLeft');
      equal([await openMenus(t), await focusedId()], [[], 'bar-trigger-edit'], 'the open menus and the focus after ArrowLeft in the menu');
      await keyAtFocus('ArrowUp');
      equal([await openMenus(t), await focusedId()], [[], 'bar-trigger-file'], 'the open menus and the focus after ArrowUp');
    },
  },
  {
    name: 'Menubar disabled trigger stays focusable, says it is disabled and opens nothing',
    async run(t) {
      const { tap, keyAtFocus, mouseClickOn, focusedId, attribute, ax, equal } = t;
      await tap('page-menubar');
      await enter(t);
      await keyAtFocus('ArrowLeft');
      equal([await focusedId(), await attribute('bar-trigger-help', 'aria-disabled'), (await ax('bar-trigger-help')).states.disabled], ['bar-trigger-help', 'true', true], 'the focus and the trigger named Help after ArrowLeft');
      await keyAtFocus('ArrowDown');
      await keyAtFocus('Enter');
      await keyAtFocus(' ');
      await mouseClickOn('bar-trigger-help');
      equal(await openMenus(t), [], 'the open menus after ArrowDown, Enter, Space and a press on Help');
    },
  },
  {
    name: 'Menubar disabled keeps its tab stop, says every trigger is disabled, moves with the arrows, and opens nothing, not even by a shortcut',
    async run(t) {
      const { tap, keyAtFocus, keyAtPage, mouseClickOn, focusedId, attribute, focus, equal } = t;
      await tap('page-menubar-disabled');
      equal(await stops(t), ['bar-trigger-file'], 'the triggers with tabindex 0');
      equal(await Promise.all(TRIGGERS.map((id) => attribute(id, 'aria-disabled'))), ['true', 'true', 'true', 'true', 'true'], 'aria-disabled on every trigger');
      await enter(t);
      await keyAtFocus('ArrowDown');
      await keyAtFocus('ArrowRight');
      equal([await focusedId(), await openMenus(t)], ['bar-trigger-edit', []], 'the focus and the open menus after ArrowDown and ArrowRight');
      await mouseClickOn('bar-trigger-view');
      equal(await openMenus(t), [], 'the open menus after a press on View');
      await focus('menubar-before');
      await keyAtPage('Alt+Shift+KeyV');
      equal(await openMenus(t), [], 'the open menus after Alt+Shift+V');
    },
  },
  {
    name: 'Menubar trigger with a shortcut opens its menu on that chord',
    async run(t) {
      const { tap, focus, keyAtPage, attribute, equal } = t;
      await tap('page-menubar');
      equal(await attribute('bar-trigger-view', 'aria-keyshortcuts'), 'Alt+Shift+V', 'aria-keyshortcuts on the trigger named View');
      await focus('menubar-before');
      await keyAtPage('Alt+Shift+KeyV');
      equal(await openMenus(t), ['bar-menu-view'], 'the open menus after Alt+Shift+V');
    },
  },
  {
    name: 'Menubar typing a letter focuses the next trigger that starts with it',
    async run(t) {
      const { tap, rawType, focusedId, equal } = t;
      await tap('page-menubar');
      await enter(t);
      await rawType('p');
      equal([await focusedId(), await openMenus(t)], ['bar-trigger-profiles', []], 'the focus and the open menus after p');
    },
  },
  {
    name: 'Menubar right to left moves to the next trigger with ArrowLeft and back with ArrowRight, and opens menus lined up with their trigger\'s right edge',
    async run(t) {
      const { tap, keyAtFocus, focusedId, mouseClickOn, boxOf, equal } = t;
      await tap('page-menubar-rtl');
      await enter(t);
      await keyAtFocus('ArrowLeft');
      equal(await focusedId(), 'bar-trigger-edit', 'the focus after ArrowLeft');
      await keyAtFocus('ArrowRight');
      equal(await focusedId(), 'bar-trigger-file', 'the focus after ArrowRight');
      await mouseClickOn('bar-trigger-edit');
      const menu = await boxOf('bar-menu-edit');
      const trigger = await boxOf('bar-trigger-edit');
      equal([menu.y >= trigger.y + trigger.height - 1, Math.abs(menu.x + menu.width - (trigger.x + trigger.width)) <= 1], [true, true], 'the menu named Edit below its trigger, its right edge on the trigger\'s');
    },
  },
  {
    name: 'Menubar opens menus below their trigger, lined up with its left edge',
    async run(t) {
      const { tap, mouseClickOn, boxOf, equal } = t;
      await tap('page-menubar');
      await mouseClickOn('bar-trigger-edit');
      const menu = await boxOf('bar-menu-edit');
      const trigger = await boxOf('bar-trigger-edit');
      equal([menu.y >= trigger.y + trigger.height - 1, Math.abs(menu.x - trigger.x) <= 1], [true, true], 'the menu named Edit below its trigger, its left edge on the trigger\'s');
    },
  },
  {
    name: 'Menubar exposes its triggers and an open menu\'s radio group, with no findings at rest and with a menu open',
    async run(t) {
      const { tap, mouseClickOn, elements, findings, equal } = t;
      await tap('page-menubar');
      const all = await elements();
      const bar = all.find((element) => element.testId === 'bar' && element.via === 'self');
      const parentOf = (list, element) => list.find((other) => other.i === element.parent);
      const inside = (list, element, root) => { for (let at = parentOf(list, element); at; at = parentOf(list, at)) if (at.i === root.i) return true; return false; };
      equal([bar.role, bar.name], ['menubar', 'Editor'], 'the menubar');
      equal(all.filter((element) => inside(all, element, bar) && element.role === 'menuitem').map((element) => [element.name, element.states?.disabled ?? false]), [['File', false], ['Edit', false], ['View', false], ['Profiles', false], ['Help', true]], 'the triggers in the menubar and whether each is disabled');
      equal(await findings(), [], 'findings at rest');
      await mouseClickOn('bar-trigger-profiles');
      const open = await elements();
      const menu = open.find((element) => element.testId === 'bar-menu-profiles' && element.via === 'self');
      const group = open.find((element) => inside(open, element, menu) && element.role === 'group');
      equal([menu.role, menu.name, group?.name ?? null], ['menu', 'Profiles', ''], 'the menu named Profiles and its unnamed group');
      equal(open.filter((element) => inside(open, element, group) && element.role === 'menuitemradio').map((element) => [element.name, element.states?.checked ?? null]), [['Hollis', false], ['Inès', true], ['Kofi', false]], 'the radio items in the group and whether each is checked');
      equal(await findings(), [], 'findings with the menu named Profiles open');
    },
  },
  {
    name: 'Menubar vertical has no findings',
    async run({ tap, findings, equal }) {
      await tap('page-menubar-vertical');
      equal(await findings(), [], 'findings in a vertical menubar');
    },
  },
  {
    name: 'Menubar has no clipped or overflowing layout at the largest text size, closed and with a menu open',
    async run({ tap, mouseClickOn, largestText, equal }) {
      const judged = (lines) => lines.filter((line) => !/^\s+overlap\s/.test(line));
      await tap('page-menubar');
      equal(judged(await largestText('the menubar')), [], 'largest text size findings with every menu closed');
      await mouseClickOn('bar-trigger-file');
      equal(judged(await largestText('the menubar with File open')), [], 'largest text size findings other than the open menu overlapping the page, with the menu File open');
    },
  },
  {
    name: 'Menubar after pointing from a disabled trigger to another, Escape returns focus to that trigger and choosing an item focuses its trigger',
    async run(t) {
      const { tap, mouseClickOn, hover, keyAtFocus, focusedId, lastAction, equal } = t;
      await tap('page-menubar');
      await mouseClickOn('bar-trigger-file');
      await hover('bar-trigger-help');
      await hover('bar-trigger-view');
      equal(await openMenus(t), ['bar-menu-view'], 'the open menus after pointing at Help and then View');
      await keyAtFocus('Escape');
      equal([await openMenus(t), await focusedId()], [[], 'bar-trigger-view'], 'the open menus and the focus after Escape');
      await mouseClickOn('bar-trigger-file');
      await hover('bar-trigger-help');
      await hover('bar-trigger-edit');
      await mouseClickOn('bar-item-undo');
      equal([await lastAction(), await openMenus(t), await focusedId()], ['undo', [], 'bar-trigger-edit'], 'the last action, the open menus and the focus after a press on Undo');
    },
  },
  {
    name: 'Menubar Shift+Tab in a menu the pointer switched to closes it and moves before the menubar',
    async run(t) {
      const { tap, mouseClickOn, hover, keyAtPage, focusedId, equal } = t;
      await tap('page-menubar');
      await mouseClickOn('bar-trigger-file');
      await hover('bar-trigger-view');
      await keyAtPage('Shift+Tab');
      equal([await openMenus(t), await focusedId()], [[], 'menubar-before'], 'the open menus and the focus after Shift+Tab');
    },
  },
  {
    name: 'Menubar pointing at a disabled trigger keeps switching only until Escape or focus leaving that trigger',
    async run(t) {
      const { tap, mouseClickOn, hover, keyAtFocus, focusedId, equal } = t;
      await tap('page-menubar');
      await mouseClickOn('bar-trigger-file');
      await hover('bar-trigger-help');
      await keyAtFocus('Escape');
      await hover('bar-trigger-view');
      equal(await openMenus(t), [], 'the open menus after Escape on Help and pointing at View');
      await mouseClickOn('bar-trigger-file');
      await hover('bar-trigger-help');
      await keyAtFocus('ArrowLeft');
      equal(await focusedId(), 'bar-trigger-profiles', 'the focus after ArrowLeft from Help');
      await hover('bar-trigger-view');
      equal(await openMenus(t), [], 'the open menus after focus left Help and pointing at View');
    },
  },
  {
    name: 'Menubar ArrowUp in a menu a press opened reaches its last item',
    async run(t) {
      const { tap, mouseClickOn, keyAtFocus, focusedId, equal } = t;
      await tap('page-menubar');
      await mouseClickOn('bar-trigger-file');
      equal(await focusedId(), 'bar-menu-file', 'the focus after a press on File');
      await keyAtFocus('ArrowUp');
      equal(await focusedId(), 'bar-item-print', 'the focus after ArrowUp');
    },
  },
  {
    name: 'Menubar typing a letter on a trigger whose menu is open opens the matching trigger\'s menu at its first item',
    async run(t) {
      const { tap, mouseClickOn, focus, rawType, focusedId, equal } = t;
      await tap('page-menubar');
      await mouseClickOn('bar-trigger-file');
      await focus('bar-trigger-file');
      await rawType('p');
      equal([await openMenus(t), await focusedId()], [['bar-menu-profiles'], 'bar-item-hollis'], 'the open menus and the focus after p on File with its menu open');
    },
  },
  {
    name: 'Menubar right to left moves to the next menu with ArrowLeft inside an open menu and back with ArrowRight',
    async run(t) {
      const { tap, keyAtFocus, focusedId, equal } = t;
      await tap('page-menubar-rtl');
      await away(t);
      await enter(t);
      await keyAtFocus('ArrowDown');
      equal(await focusedId(), 'bar-item-new-tab', 'the focus after ArrowDown on File');
      await keyAtFocus('ArrowLeft');
      equal([await openMenus(t), await focusedId()], [['bar-menu-edit'], 'bar-item-undo'], 'the open menus and the focus after ArrowLeft in the menu named File');
      await keyAtFocus('ArrowRight');
      equal([await openMenus(t), await focusedId()], [['bar-menu-file'], 'bar-item-new-tab'], 'the open menus and the focus after ArrowRight in the menu named Edit');
    },
  },
  {
    name: 'Menubar vertical right to left opens a menu to the trigger\'s left with ArrowLeft and closes it with ArrowRight',
    async run(t) {
      const { tap, keyAtFocus, focusedId, boxOf, carrierCall, equal } = t;
      await carrierCall('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
      await tap('page-menubar-vertical-rtl');
      await away(t);
      await enter(t);
      await keyAtFocus('ArrowRight');
      equal([await openMenus(t), await focusedId()], [[], 'bar-trigger-file'], 'the open menus and the focus after ArrowRight on File');
      await keyAtFocus('ArrowLeft');
      equal(await focusedId(), 'bar-item-new-tab', 'the focus after ArrowLeft on File');
      const menu = await boxOf('bar-menu-file');
      const trigger = await boxOf('bar-trigger-file');
      equal(menu.x + menu.width <= trigger.x + 1, true, 'the menu named File to the left of its trigger');
      await keyAtFocus('ArrowLeft');
      equal([await openMenus(t), await focusedId()], [['bar-menu-file'], 'bar-item-new-tab'], 'the open menus and the focus after ArrowLeft in the menu');
      await keyAtFocus('ArrowRight');
      equal([await openMenus(t), await focusedId()], [[], 'bar-trigger-file'], 'the open menus and the focus after ArrowRight in the menu');
    },
  },
  {
    name: 'Menubar keeps a named group\'s items in one group under its name, even past an ungrouped separator, and gives the separator its item ID',
    async run(t) {
      const { tap, mouseClickOn, elements, evaluate, equal } = t;
      await tap('page-menubar-groups');
      await mouseClickOn('bar-trigger-view');
      const all = await elements();
      const parentOf = (element) => all.find((other) => other.i === element.parent);
      const inside = (element, root) => { for (let at = parentOf(element); at; at = parentOf(at)) if (at.i === root.i) return true; return false; };
      const groups = all.filter((element) => element.role === 'group');
      equal(groups.map((group) => [group.name, all.filter((element) => element.role === 'menuitemradio' && inside(element, group)).map((element) => element.name)]), [['Theme', ['Light', 'Dark', 'System']]], 'the groups of the menu named View and their radio items');
      equal(await evaluate(`[...document.querySelectorAll('[role="menu"] hr')].map((el) => el.id)`), ['bar-item-sep'], 'the IDs of the separators in the menu');
    },
  },
  {
    name: 'Menubar PageDown and PageUp in an open menu reach its last and first items',
    async run(t) {
      const { tap, keyAtFocus, focusedId, equal } = t;
      await tap('page-menubar');
      await enter(t);
      await keyAtFocus('ArrowDown');
      await keyAtFocus('PageDown');
      equal(await focusedId(), 'bar-item-print', 'the focus after PageDown');
      await keyAtFocus('PageUp');
      equal(await focusedId(), 'bar-item-new-tab', 'the focus after PageUp');
    },
  },
  {
    name: 'Menubar trigger shortcut closes its menu when pointing opened it',
    async run(t) {
      const { tap, mouseClickOn, hover, keyAtPage, equal } = t;
      await tap('page-menubar');
      await mouseClickOn('bar-trigger-file');
      await hover('bar-trigger-view');
      equal(await openMenus(t), ['bar-menu-view'], 'the open menus after pointing at View');
      await keyAtPage('Alt+Shift+KeyV');
      equal(await openMenus(t), [], 'the open menus after Alt+Shift+V');
    },
  },
  {
    name: 'Menubar in WebKit opens a menu with ArrowDown, moves to the next menu with ArrowRight and returns to its trigger with Escape',
    engine: 'webkit',
    async run({ pageAt, focus, key, focusedId, equal }) {
      const page = await pageAt('page-menubar');
      await focus(page, 'bar-trigger-file');
      await key(page, 'ArrowDown');
      equal(await focusedId(page), 'bar-item-new-tab', 'the focus after ArrowDown on File');
      await key(page, 'ArrowRight');
      equal(await focusedId(page), 'bar-item-undo', 'the focus after ArrowRight in the menu named File');
      await key(page, 'Escape');
      equal(await focusedId(page), 'bar-trigger-edit', 'the focus after Escape');
    },
  },
];
