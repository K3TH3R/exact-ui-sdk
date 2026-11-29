const EXACT = { exact: true };

export default [
  {
    name: 'Tabs have no layout finding at the largest text size, horizontal or vertical, with a field in a panel or focus on a tab',
    async run({ tap, press, focusNamed, keyAtPage, largestText, equal }) {
      await tap('page-tabs');
      equal(await largestText('the tabs page'), [], 'largest text size findings on the tabs page');
      await press('tab', 'Password', EXACT);
      equal(await largestText('the tabs page with the panel Password'), [], 'largest text size findings with the panel that holds a field');
      await tap('tabs-back');
      await tap('page-tabs-manual');
      await focusNamed('tab', 'Account', EXACT);
      await keyAtPage('End');
      equal(await largestText('the tabs page with focus on Notifications'), [], 'largest text size findings with focus on the tab Notifications');
      await tap('tabs-back');
      await tap('page-tabs-vertical');
      equal(await largestText('the vertical tabs page'), [], 'largest text size findings on the vertical tabs page');
    },
  },
  {
    name: 'Tabs start on the default tab, selected, with only its panel shown',
    async run({ tap, one, named, attribute, visible, equal }) {
      await tap('page-tabs');
      equal(await attribute(await one('tab', 'Account', EXACT), 'aria-selected'), 'true', 'aria-selected on the tab named Account');
      for (const name of ['Password', 'Billing', 'Notifications']) equal(await attribute(await one('tab', name, EXACT), 'aria-selected'), 'false', `aria-selected on the tab named ${name}`);
      equal(await visible(await one('tabpanel', 'Account', EXACT)), true, 'the panel named Account shown');
      equal((await named('tabpanel', '')).length, 1, 'the panels in the accessibility tree');
    },
  },
  {
    name: 'Tabs select a clicked tab and show its panel, reporting its value',
    async run({ tap, press, one, named, attribute, visible, lastAction, equal }) {
      await tap('page-tabs');
      await press('tab', 'Password', EXACT);
      equal([await attribute(await one('tab', 'Password', EXACT), 'aria-selected'), await attribute(await one('tab', 'Account', EXACT), 'aria-selected')], ['true', 'false'], 'aria-selected on Password and Account after a click on Password');
      equal(await visible(await one('tabpanel', 'Password', EXACT)), true, 'the panel named Password shown');
      equal(await named('tabpanel', 'Account', EXACT), [], 'the panel named Account after a click on Password');
      equal(await lastAction(), 'password', 'the last action');
    },
  },
  {
    name: 'Tabs ignore a click on a disabled tab',
    async run({ tap, one, mouseClickOn, attribute, visible, lastAction, equal }) {
      await tap('page-tabs');
      await mouseClickOn(await one('tab', 'Billing', EXACT));
      equal(await attribute(await one('tab', 'Billing', EXACT), 'aria-selected'), 'false', 'aria-selected on Billing after a click on it');
      equal(await visible(await one('tabpanel', 'Account', EXACT)), true, 'the panel named Account still shown');
      equal(await lastAction(), '', 'the last action');
    },
  },
  {
    name: 'Tabs keep the selected tab selected when it is clicked again',
    async run({ tap, press, one, attribute, visible, lastAction, equal }) {
      await tap('page-tabs');
      await press('tab', 'Account', EXACT);
      equal(await attribute(await one('tab', 'Account', EXACT), 'aria-selected'), 'true', 'aria-selected on Account after a click on it');
      equal([await visible(await one('tabpanel', 'Account', EXACT)), await lastAction()], [true, ''], 'the panel named Account and the last action');
    },
  },
  {
    name: 'Tabs whose caller refuses a change keep the selection, and take the next change',
    async run({ tap, press, one, attribute, visible, equal }) {
      await tap('page-tabs-cancel');
      await press('tab', 'Notifications', EXACT);
      equal(await attribute(await one('tab', 'Notifications', EXACT), 'aria-selected'), 'false', 'aria-selected on Notifications after a refused click');
      equal(await visible(await one('tabpanel', 'Account', EXACT)), true, 'the panel named Account still shown');
      await press('tab', 'Password', EXACT);
      equal(await visible(await one('tabpanel', 'Password', EXACT)), true, 'the panel named Password after a click on it');
    },
  },
  {
    name: 'Tabs without a default select the first enabled tab, already at their first render',
    async run({ tap, one, attribute, visible, evaluate, equal }) {
      await evaluate(`(() => {
        window.__tabChanges = [];
        new MutationObserver((records) => {
          for (const record of records) {
            const role = record.target.getAttribute?.('role');
            if (record.type === 'attributes' && record.oldValue !== null && (role === 'tab' || role === 'tabpanel')) window.__tabChanges.push(record.target.textContent.trim() + ' ' + record.attributeName + ' was ' + record.oldValue);
            for (const node of record.addedNodes) if (node instanceof Element && node.getAttribute('role') === 'tabpanel') window.__tabChanges.push(node.textContent.trim() + ' added');
          }
        }).observe(document, { subtree: true, childList: true, attributeOldValue: true, attributeFilter: ['aria-selected', 'hidden'] });
      })()`);
      await tap('page-tabs-no-default');
      equal(await attribute(await one('tab', 'Account', EXACT), 'aria-selected'), 'true', 'aria-selected on Account without a default');
      equal(await visible(await one('tabpanel', 'Account', EXACT)), true, 'the panel named Account without a default');
      equal(await evaluate('window.__tabChanges'), [], 'changes to the tabs and panels after their first render');
    },
  },
  {
    name: 'Tabs take Tab from Before to the selected tab',
    async run({ tap, press, focusNamed, keyAtPage, one, focusedId, equal }) {
      await tap('page-tabs');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      equal(await focusedId(), await one('tab', 'Account', EXACT), 'the focus after Tab from Before');
      await press('tab', 'Notifications', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      equal(await focusedId(), await one('tab', 'Notifications', EXACT), 'the focus after Tab from Before once Notifications is selected');
    },
  },
  {
    name: 'Tabs move focus with ArrowRight and ArrowLeft and select the focused tab',
    async run({ tap, focusNamed, keyAtPage, one, attribute, visible, focusedId, lastAction, equal }) {
      await tap('page-tabs');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      await keyAtPage('ArrowRight');
      equal([await focusedId(), await attribute(await one('tab', 'Password', EXACT), 'aria-selected')], [await one('tab', 'Password', EXACT), 'true'], 'the tab named Password after ArrowRight');
      equal([await visible(await one('tabpanel', 'Password', EXACT)), await lastAction()], [true, 'password'], 'the panel named Password and the last action after ArrowRight');
      await keyAtPage('ArrowLeft');
      equal(await focusedId(), await one('tab', 'Account', EXACT), 'the tab named Account after ArrowLeft');
      equal(await visible(await one('tabpanel', 'Account', EXACT)), true, 'the panel named Account after ArrowLeft');
    },
  },
  {
    name: 'Tabs pass a disabled tab by with the arrow keys and never select it',
    async run({ tap, focusNamed, keyAtPage, one, attribute, visible, focusedId, equal }) {
      await tap('page-tabs');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      await keyAtPage('ArrowRight');
      equal(await focusedId(), await one('tab', 'Password', EXACT), 'the tab named Password after ArrowRight');
      await keyAtPage('ArrowRight');
      const billing = await one('tab', 'Billing', EXACT);
      equal([await attribute(billing, 'aria-disabled'), await attribute(billing, 'aria-selected')], ['true', 'false'], 'aria-disabled and aria-selected on Billing');
      equal(await focusedId(), await one('tab', 'Notifications', EXACT), 'the focus after a second ArrowRight, past Billing');
      equal(await visible(await one('tabpanel', 'Notifications', EXACT)), true, 'the panel named Notifications after it');
    },
  },
  {
    name: 'Tabs wrap focus and selection at both ends',
    async run({ tap, focusNamed, keyAtPage, one, attribute, focusedId, equal }) {
      await tap('page-tabs');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      await keyAtPage('ArrowLeft');
      equal([await focusedId(), await attribute(await one('tab', 'Notifications', EXACT), 'aria-selected')], [await one('tab', 'Notifications', EXACT), 'true'], 'the tab named Notifications after ArrowLeft on the first tab');
      await keyAtPage('ArrowRight');
      equal([await focusedId(), await attribute(await one('tab', 'Account', EXACT), 'aria-selected')], [await one('tab', 'Account', EXACT), 'true'], 'the tab named Account after ArrowRight on the last tab');
    },
  },
  {
    name: 'Tabs move to the last tab on End and the first on Home',
    async run({ tap, focusNamed, keyAtPage, one, visible, focusedId, equal }) {
      await tap('page-tabs');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      await keyAtPage('End');
      equal([await focusedId(), await visible(await one('tabpanel', 'Notifications', EXACT))], [await one('tab', 'Notifications', EXACT), true], 'the tab and panel named Notifications after End');
      await keyAtPage('Home');
      equal([await focusedId(), await visible(await one('tabpanel', 'Account', EXACT))], [await one('tab', 'Account', EXACT), true], 'the tab and panel named Account after Home');
    },
  },
  {
    name: 'Tabs in a horizontal list ignore ArrowUp and ArrowDown',
    async run({ tap, focusNamed, keyAtPage, one, attribute, focusedId, equal }) {
      await tap('page-tabs');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      await keyAtPage('ArrowDown');
      await keyAtPage('ArrowUp');
      equal([await focusedId(), await attribute(await one('tab', 'Account', EXACT), 'aria-selected')], [await one('tab', 'Account', EXACT), 'true'], 'the tab named Account after ArrowDown and ArrowUp');
    },
  },
  {
    name: 'Tabs leave an arrow key with Alt to the browser',
    async run({ tap, focusNamed, keyAtPage, one, attribute, focusedId, equal }) {
      await tap('page-tabs');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      await keyAtPage('Alt+ArrowRight');
      equal([await focusedId(), await attribute(await one('tab', 'Account', EXACT), 'aria-selected')], [await one('tab', 'Account', EXACT), 'true'], 'the tab named Account after Alt+ArrowRight');
    },
  },
  {
    name: 'Tabs lose no key pressed in quick succession',
    async run({ tap, focusNamed, keyAtPage, one, visible, focusedId, equal }) {
      await tap('page-tabs');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'End']) await keyAtPage(key);
      equal([await focusedId(), await visible(await one('tabpanel', 'Notifications', EXACT))], [await one('tab', 'Notifications', EXACT), true], 'the tab and panel named Notifications after the keys');
    },
  },
  {
    name: 'Tabs take Tab from the list to the selected panel, and Shift+Tab back to the selected tab',
    async run({ tap, focusNamed, keyAtPage, one, focusedId, equal }) {
      await tap('page-tabs');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      await keyAtPage('Tab');
      equal(await focusedId(), await one('tabpanel', 'Account', EXACT), 'the focus after Tab from the tab named Account');
      await keyAtPage('Shift+Tab');
      equal(await focusedId(), await one('tab', 'Account', EXACT), 'the focus after Shift+Tab from the panel');
    },
  },
  {
    name: 'Tabs with manual activation move focus with the arrow keys without selecting',
    async run({ tap, focusNamed, keyAtPage, one, attribute, visible, focusedId, equal }) {
      await tap('page-tabs-manual');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      equal(await focusedId(), await one('tab', 'Account', EXACT), 'the focus after Tab from Before');
      await keyAtPage('ArrowRight');
      equal([await focusedId(), await attribute(await one('tab', 'Password', EXACT), 'aria-selected')], [await one('tab', 'Password', EXACT), 'false'], 'the tab named Password after ArrowRight');
      equal(await visible(await one('tabpanel', 'Account', EXACT)), true, 'the panel named Account still shown');
    },
  },
  {
    name: 'Tabs with manual activation select the focused tab on Enter and on Space',
    async run({ tap, focusNamed, keyAtPage, keyAtFocus, one, attribute, visible, focusedId, lastAction, equal }) {
      for (const key of ['Enter', ' ']) {
        await tap('page-tabs-manual');
        await focusNamed('button', 'Before', EXACT);
        await keyAtPage('Tab');
        await keyAtPage('ArrowRight');
        equal(await focusedId(), await one('tab', 'Password', EXACT), `the tab named Password before ${JSON.stringify(key)}`);
        await keyAtFocus(key);
        equal([await attribute(await one('tab', 'Password', EXACT), 'aria-selected'), await visible(await one('tabpanel', 'Password', EXACT)), await lastAction()], ['true', true, 'password'], `the tab and panel named Password after ${JSON.stringify(key)}`);
        await tap('tabs-back');
      }
    },
  },
  {
    name: 'Tabs in a vertical list say so, move with ArrowDown and ArrowUp, and ignore ArrowLeft and ArrowRight',
    async run({ tap, focusNamed, keyAtPage, one, named, attribute, visible, focusedId, equal }) {
      await tap('page-tabs-vertical');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      equal(await focusedId(), await one('tab', 'Account', EXACT), 'the focus after Tab from Before');
      const [list] = await named('tablist', '');
      equal(await attribute(list, 'aria-orientation'), 'vertical', 'aria-orientation on the tab list');
      await keyAtPage('ArrowRight');
      await keyAtPage('ArrowLeft');
      equal([await focusedId(), await attribute(await one('tab', 'Account', EXACT), 'aria-selected')], [await one('tab', 'Account', EXACT), 'true'], 'the tab named Account after ArrowRight and ArrowLeft');
      await keyAtPage('ArrowDown');
      equal([await focusedId(), await visible(await one('tabpanel', 'Password', EXACT))], [await one('tab', 'Password', EXACT), true], 'the tab and panel named Password after ArrowDown');
      await keyAtPage('ArrowUp');
      equal([await focusedId(), await visible(await one('tabpanel', 'Account', EXACT))], [await one('tab', 'Account', EXACT), true], 'the tab and panel named Account after ArrowUp');
      await tap('tabs-back');
      await tap('page-tabs-vertical-rtl');
      await focusNamed('tab', 'Account', EXACT);
      await keyAtPage('ArrowDown');
      equal(await focusedId(), await one('tab', 'Password', EXACT), 'the tab named Password after ArrowDown in a right-to-left vertical list');
    },
  },
  {
    name: 'Tabs pair the selected tab and its panel by ID',
    async run({ tap, one, attribute, evaluate, equal }) {
      await tap('page-tabs');
      const tab = await one('tab', 'Account', EXACT);
      const panel = await one('tabpanel', 'Account', EXACT);
      const tabId = await attribute(tab, 'id');
      const panelId = await attribute(panel, 'id');
      equal([Boolean(tabId), Boolean(panelId)], [true, true], 'the tab and panel IDs');
      equal([await attribute(tab, 'aria-controls'), await attribute(panel, 'aria-labelledby')], [panelId, tabId], 'aria-controls on the tab and aria-labelledby on the panel');
      const dangling = await evaluate(`[...document.querySelectorAll('[role="tab"]')].filter((tab) => (tab.getAttribute('aria-controls') ?? '').split(/\\s+/).some((ref) => ref && !document.getElementById(ref))).map((tab) => tab.dataset.testid)`);
      equal(dangling, [], 'tabs whose aria-controls names an element missing from the page');
    },
  },
  {
    name: 'Tabs are a tab list named Settings whose panels are named by their tabs, with no findings in any configuration',
    async run({ tap, press, focusNamed, keyAtPage, one, findings, equal }) {
      await tap('page-tabs');
      equal(Boolean(await one('tablist', 'Settings')), true, 'the tab list named Settings');
      equal(Boolean(await one('tabpanel', 'Account')), true, 'the panel named Account');
      equal(await findings(), [], 'findings with the default tab selected');
      await press('tab', 'Password', EXACT);
      equal(await findings(), [], 'findings with the panel that holds a field');
      await press('tab', 'Notifications', EXACT);
      equal(Boolean(await one('tabpanel', 'Notifications')), true, 'the panel named Notifications after a click on its tab');
      await tap('tabs-back');
      await tap('page-tabs-vertical');
      equal(await findings(), [], 'findings in a vertical tab list');
      await tap('tabs-back');
      await tap('page-tabs-manual');
      await focusNamed('tab', 'Account', EXACT);
      await keyAtPage('End');
      await keyAtPage('ArrowLeft');
      equal(await findings(), [], 'findings after End and ArrowLeft with manual activation');
    },
  },
  {
    name: 'Tabs expose a tab list of four tabs with Account selected and Billing disabled, and the panel of Account',
    async run({ tap, elements, equal }) {
      await tap('page-tabs');
      const all = await elements();
      const list = all.find((element) => element.role === 'tablist');
      equal(list?.name, 'Settings', 'the tab list');
      const tabs = all.filter((element) => element.role === 'tab').map((element) => [element.name, element.states?.selected ?? null, element.states?.disabled ?? null]);
      equal(tabs, [['Account', true, null], ['Password', false, null], ['Billing', false, true], ['Notifications', false, null]], 'the tabs, their selected and disabled states');
      const panels = all.filter((element) => element.role === 'tabpanel').map((element) => element.name);
      equal(panels, ['Account'], 'the panels');
    },
  },
  {
    name: 'Tabs with manual activation give the selected tab back its Tab stop when Shift+Tab re-enters the list',
    async run({ tap, focusNamed, keyAtPage, one, focusedId, equal }) {
      await tap('page-tabs-manual');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      await keyAtPage('ArrowRight');
      equal(await focusedId(), await one('tab', 'Password', EXACT), 'the tab named Password after ArrowRight');
      await keyAtPage('Tab');
      equal(await focusedId(), await one('tabpanel', 'Account', EXACT), 'the panel named Account after Tab');
      await keyAtPage('Shift+Tab');
      equal(await focusedId(), await one('tab', 'Account', EXACT), 'the tab named Account after Shift+Tab');
    },
  },
  {
    name: 'Tabs whose panel holds a field take Tab from the tab straight to the field',
    async run({ tap, press, focusNamed, keyAtPage, one, focusedId, equal }) {
      await tap('page-tabs');
      await press('tab', 'Password', EXACT);
      await focusNamed('tab', 'Password', EXACT);
      await keyAtPage('Tab');
      equal(await focusedId(), await one('textbox', 'Current password'), 'the focus after Tab from the tab named Password');
    },
  },
  {
    name: 'Tabs select the tab their caller sets from outside',
    async run({ tap, press, one, attribute, visible, equal }) {
      await tap('page-tabs');
      await press('button', 'Show notifications');
      equal(await attribute(await one('tab', 'Notifications', EXACT), 'aria-selected'), 'true', 'aria-selected on Notifications after Show notifications');
      equal(await visible(await one('tabpanel', 'Notifications', EXACT)), true, 'the panel named Notifications');
    },
  },
  {
    name: 'Tabs in a right-to-left layout move to the next tab on ArrowLeft and the previous on ArrowRight',
    async run({ tap, focusNamed, keyAtPage, one, visible, focusedId, equal }) {
      await tap('page-tabs-rtl');
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Tab');
      equal(await focusedId(), await one('tab', 'Account', EXACT), 'the focus after Tab from Before');
      await keyAtPage('ArrowLeft');
      equal([await focusedId(), await visible(await one('tabpanel', 'Password', EXACT))], [await one('tab', 'Password', EXACT), true], 'the tab and panel named Password after ArrowLeft');
      await keyAtPage('ArrowRight');
      equal(await focusedId(), await one('tab', 'Account', EXACT), 'the tab named Account after ArrowRight');
    },
  },
  {
    name: 'Tabs select a tab that takes focus after a right click on it',
    async run({ tap, one, attribute, focusedId, evaluate, focusNamed, equal }) {
      await tap('page-tabs');
      const password = await one('tab', 'Password', EXACT);
      await evaluate(`(() => { const el = document.querySelector('[data-testid="${password}"]'); const r = el.getBoundingClientRect(); const init = { bubbles: true, cancelable: true, clientX: r.x + 4, clientY: r.y + 4, button: 2, buttons: 2, pointerType: 'mouse', isPrimary: true }; el.dispatchEvent(new PointerEvent('pointerdown', init)); el.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 })); })()`);
      await focusNamed('button', 'Before', EXACT);
      await evaluate(`document.querySelector('[data-testid="${password}"]').focus()`);
      equal([await focusedId(), await attribute(password, 'aria-selected')], [password, 'true'], 'the focus and the selection after a right click on Password and a later focus');
    },
  },
  {
    name: 'Tabs ask their caller once for each choice it refuses, by a click, a key or Enter with manual activation',
    async run({ tap, press, focusNamed, keyAtPage, keyAtFocus, text, equal }) {
      await tap('page-tabs-cancel');
      await press('tab', 'Notifications', EXACT);
      equal(await text('tabs-asks'), '1', 'the requests after one click on Notifications, refused');
      await press('tab', 'Notifications', EXACT);
      equal(await text('tabs-asks'), '2', 'the requests after a second click on it');
      await focusNamed('tab', 'Account', EXACT);
      await keyAtPage('End');
      equal(await text('tabs-asks'), '3', 'the requests after End to Notifications');
      await tap('tabs-back');
      await tap('page-tabs-manual-cancel');
      await press('tab', 'Notifications', EXACT);
      equal(await text('tabs-asks'), '1', 'the requests after one click with manual activation');
      await keyAtFocus('Enter');
      equal(await text('tabs-asks'), '2', 'the requests after Enter on the focused tab with manual activation');
    },
  },
  {
    name: 'WebKit: tabs select the tab the arrow keys move to and the tab a click or a tap presses',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, click, tapOn, key, equal }) {
      const page = await pageAt('page-tabs');
      const selected = () => page.locator('[role="tab"][aria-selected="true"]').getAttribute('data-testid');
      await focus(page, 'settings-tab-account');
      await key(page, 'ArrowRight');
      equal([await focusedId(page), await selected()], ['settings-tab-password', 'settings-tab-password'], 'the focus and the selected tab after ArrowRight');
      await key(page, 'End');
      equal([await focusedId(page), await selected()], ['settings-tab-notifications', 'settings-tab-notifications'], 'the focus and the selected tab after End');
      await click(page, 'settings-tab-account');
      equal(await selected(), 'settings-tab-account', 'the selected tab after a click on Account');
      await click(page, 'settings-tab-billing', { force: true });
      equal(await selected(), 'settings-tab-account', 'the selected tab after a click on the disabled Billing');
      const touch = await pageAt('page-tabs', { touch: true });
      await tapOn(touch, 'settings-tab-password');
      equal(await touch.locator('[role="tab"][aria-selected="true"]').getAttribute('data-testid'), 'settings-tab-password', 'the selected tab after a tap on Password');
    },
  },
  {
    name: 'WebKit: tabs select a tab that takes focus after a right click on it',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, click, equal }) {
      const page = await pageAt('page-tabs');
      await page.locator('[data-testid="settings-tab-password"]').evaluate((el) => { const r = el.getBoundingClientRect(); const init = { bubbles: true, cancelable: true, clientX: r.x + 4, clientY: r.y + 4, button: 2, buttons: 2, pointerType: 'mouse', isPrimary: true }; el.dispatchEvent(new PointerEvent('pointerdown', init)); el.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 })); });
      await focus(page, 'tabs-before');
      await focus(page, 'settings-tab-password');
      equal([await focusedId(page), await page.locator('[data-testid="settings-tab-password"]').getAttribute('aria-selected')], ['settings-tab-password', 'true'], 'the focus and the selection after a right click on Password and a later focus');
    },
  },
  {
    name: 'Tabs values with spaces and percent signs still make valid ID references',
    async run({ tap, key, evaluate, equal }) {
      await tap('page-tabs-ids');
      const refs = () => evaluate(`[...document.querySelectorAll('[role="tab"]')].map((tab) => { const panel = document.getElementById(tab.getAttribute('aria-controls')); return [tab.id, /\\s/.test(tab.id), panel ? panel.getAttribute('aria-labelledby') === tab.id : null]; })`);
      equal(await refs(), [['spaced-tab-two%20words', false, true], ['spaced-tab-100%25', false, null], ['spaced-tab-plain', false, null]], 'each tab\'s ID, whether it holds whitespace, and whether the panel its aria-controls names points back at it');
      await key('spaced-tab-two%20words', 'ArrowRight');
      equal((await refs())[1], ['spaced-tab-100%25', false, true], 'the 100% tab once it is selected');
    },
  },
];
