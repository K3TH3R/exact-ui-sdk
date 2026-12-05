const EXACT = { exact: true };
const pick = (element, keys) => element && Object.fromEntries(keys.map((key) => [key, key === 'states' ? element.states : element[key]]));

export default [
  {
    name: 'Dialog trigger named Edit profile advertises a dialog, has no aria-expanded, and a click opens the dialog named Profile settings',
    async run({ tap, one, named, press, attribute, visible, equal }) {
      await tap('page-dialog');
      const trigger = await one('button', 'Edit profile');
      equal([trigger, await attribute(trigger, 'aria-haspopup'), await attribute(trigger, 'aria-expanded')], ['profile-trigger', 'dialog', null], 'the trigger named Edit profile before it opens');
      equal(await named('dialog', 'Profile settings'), [], 'the dialog named Profile settings before it opens');
      await press('button', 'Edit profile');
      equal([await one('dialog', 'Profile settings'), await visible('profile')], ['profile', true], 'the dialog named Profile settings after a click on its trigger');
    },
  },
  {
    name: 'Dialog opens on Enter and on Space at its focused trigger',
    async run({ tap, one, named, focusNamed, keyFocused, visible, equal }) {
      await tap('page-dialog');
      await focusNamed('button', 'Edit profile');
      await keyFocused('profile-trigger', 'Enter');
      equal([await one('dialog', 'Profile settings'), await visible('profile')], ['profile', true], 'the dialog named Profile settings after Enter on its trigger');
      await keyFocused('profile-name', 'Escape');
      equal(await named('dialog', 'Profile settings'), [], 'the dialog named Profile settings after Escape');
      await focusNamed('button', 'Edit profile');
      await keyFocused('profile-trigger', ' ');
      equal([await one('dialog', 'Profile settings'), await visible('profile')], ['profile', true], 'the dialog named Profile settings after Space on its trigger');
    },
  },
  {
    name: 'Dialog opening by a click moves focus to its first field, named Display name',
    async run({ tap, press, one, focusedId, equal }) {
      await tap('page-dialog');
      await press('button', 'Edit profile');
      equal([await one('textbox', 'Display name'), await focusedId()], ['profile-name', 'profile-name'], 'the textbox named Display name after a click on the trigger');
    },
  },
  {
    name: 'Dialog is named by its title and described by its description each time focus moves in',
    async run({ tap, focusNamed, keyFocused, one, focusedId, evaluate, equal }) {
      await tap('page-dialog');
      await evaluate(`(() => {
        const names = [];
        window.__dialogNames = names;
        const textOf = (ids) => ids?.split(' ').map((id) => document.getElementById(id)?.textContent).join(' ');
        document.addEventListener('focusin', (event) => {
          const dialog = event.target.closest('[role="dialog"], [role="alertdialog"]');
          if (!dialog) return;
          const name = textOf(dialog.getAttribute('aria-labelledby')) ?? dialog.getAttribute('aria-label');
          names.push(name + ' / ' + textOf(dialog.getAttribute('aria-describedby')));
        });
      })()`);
      for (const time of [1, 2]) {
        await focusNamed('button', 'Edit profile');
        await keyFocused('profile-trigger', 'Enter');
        equal([await one('textbox', 'Display name'), await focusedId()], ['profile-name', 'profile-name'], `the textbox named Display name after Enter, open ${time}`);
        await keyFocused('profile-name', 'Escape');
        equal([await one('button', 'Edit profile'), await focusedId()], ['profile-trigger', 'profile-trigger'], `the trigger named Edit profile after Escape, open ${time}`);
        equal(await evaluate('window.__dialogNames'), Array(time).fill('Profile settings / Make changes to your profile.'), `the dialog's name and description at each focus moving in, open ${time}`);
      }
    },
  },
  {
    name: 'Dialog Tab moves through it in order and wraps at both ends through the dialog itself',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, focusedId, equal }) {
      await tap('page-dialog');
      await focusNamed('button', 'Edit profile');
      await keyFocused('profile-trigger', 'Enter');
      equal([await one('textbox', 'Display name'), await focusedId()], ['profile-name', 'profile-name'], 'the textbox named Display name after Enter on the trigger');
      await keyAtFocus('Tab');
      equal([await one('button', 'Save'), await focusedId()], ['profile-save', 'profile-save'], 'the button named Save after Tab');
      await keyAtFocus('Tab');
      equal([await one('button', 'Close'), await focusedId()], ['profile-close', 'profile-close'], 'the button named Close after another Tab');
      await focusNamed('button', 'Close');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'profile', 'the dialog itself after Tab from the focused button named Close');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'profile-name', 'the textbox named Display name after Tab from the dialog itself');
      await keyAtFocus('Shift+Tab');
      equal(await focusedId(), 'profile', 'the dialog itself after Shift+Tab from the textbox named Display name');
      await keyAtFocus('Shift+Tab');
      equal(await focusedId(), 'profile-close', 'the button named Close after Shift+Tab from the dialog itself');
    },
  },
  {
    name: 'Dialog Shift+Tab right after it opens wraps through the dialog itself to its last control',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, focusedId, equal }) {
      await tap('page-dialog');
      await focusNamed('button', 'Edit profile');
      await keyFocused('profile-trigger', 'Enter');
      equal(await focusedId(), 'profile-name', 'the textbox named Display name after Enter on the trigger');
      await keyAtFocus('Shift+Tab');
      equal(await focusedId(), 'profile', 'the dialog itself after Shift+Tab');
      await keyAtFocus('Shift+Tab');
      equal([await one('button', 'Close'), await focusedId()], ['profile-close', 'profile-close'], 'the button named Close after another Shift+Tab');
    },
  },
  {
    name: 'Dialog Shift+Tab from its first control wraps through the dialog itself to the checked radio of a group at its end',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, focusedId, equal }) {
      await tap('page-dialog-radios');
      await focusNamed('button', 'Edit profile');
      await keyFocused('profile-trigger', 'Enter');
      equal(await focusedId(), 'profile-name', 'the textbox named Display name after Enter on the trigger');
      await keyAtFocus('Shift+Tab');
      equal(await focusedId(), 'profile', 'the dialog itself after Shift+Tab');
      await keyAtFocus('Shift+Tab');
      equal([await one('radio', 'Standard', EXACT), await focusedId()], ['profile-speed-standard', 'profile-speed-standard'], 'the radio named Standard after another Shift+Tab');
    },
  },
  {
    name: 'Dialog whose first content is a radio group opens on its checked radio and moves Tab and Shift+Tab among its Tab stops, wrapping through the dialog itself',
    async run({ tap, press, keyAtFocus, focusedId, equal }) {
      await tap('page-dialog-traps');
      await press('button', 'Choose speed');
      const walk = async (keys) => { const seen = []; for (const key of keys) { await keyAtFocus(key); seen.push(await focusedId()); } return seen; };
      equal(await focusedId(), 'speed-choice-express', 'the focus once the dialog opens, on the checked radio named Express');
      equal(await walk(['Tab', 'Tab', 'Tab', 'Tab']), ['speed-close', 'speed', 'speed-choice-express', 'speed-close'], 'the focus after each of four Tabs');
      equal(await walk(['Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']), ['speed-choice-express', 'speed', 'speed-close', 'speed-choice-express'], 'the focus after each of four Shift+Tabs');
    },
  },
  {
    name: 'Dialog keeps Tab and Shift+Tab among its Tab stops once a control is disabled or removed while it is open',
    async run({ tap, press, keyAtFocus, focusedId, equal }) {
      await tap('page-dialog-traps');
      await press('button', 'Enter code');
      equal(await focusedId(), 'lock-code', 'the focus once the dialog opens');
      await press('button', 'Lock');
      const walk = async (keys) => { const seen = []; for (const key of keys) { await keyAtFocus(key); seen.push(await focusedId()); } return seen; };
      equal(await walk(['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab']), ['lock-hold', 'lock-remove', 'lock-close', 'lock-finish', 'lock', 'lock-toggle'], 'the focus after each of six Tabs, with the code disabled');
      equal(await walk(['Shift+Tab', 'Shift+Tab', 'Shift+Tab']), ['lock', 'lock-finish', 'lock-close'], 'the focus after each of three Shift+Tabs, with the code disabled');
      await press('button', 'Remove code');
      equal(await walk(['Tab', 'Tab', 'Tab', 'Tab']), ['lock-close', 'lock-finish', 'lock', 'lock-toggle'], 'the focus after each of four Tabs from Remove code, with the code removed');
    },
  },
  {
    name: 'Dialog whose focused control is disabled or removed leaves focus on the page, and the next keys continue from where that control was',
    async run({ tap, press, focus, focusNamed, keyFocused, keyAtPage, focusedId, evaluate, equal }) {
      const onBody = () => evaluate('document.activeElement === document.body');
      await tap('page-dialog-traps');
      await press('button', 'Enter code');
      await focusNamed('button', 'Finish');
      await keyFocused('lock-finish', 'Enter');
      equal(await onBody(), true, 'the page body holding focus after the focused last control, Finish, disables itself');
      await keyAtPage('Tab');
      equal(await onBody(), true, 'the page body still holding focus after one Tab');
      await keyAtPage('Tab');
      equal(await focusedId(), 'lock-code', 'the code after a second Tab');
      await focusNamed('button', 'Hold');
      await keyFocused('lock-hold', 'Enter');
      equal(await onBody(), true, 'the page body holding focus after the focused middle control, Hold, disables itself');
      await keyAtPage('Tab');
      equal(await focusedId(), 'lock-remove', 'the button named Remove code after one Tab');
      await focus('lock-code');
      await evaluate(`document.querySelector('[data-testid="lock-toggle"]').click()`);
      equal(await onBody(), true, 'the page body holding focus after the focused first control, the code, is disabled');
      await keyAtPage('Shift+Tab');
      equal(await onBody(), true, 'the page body still holding focus after one Shift+Tab');
      await keyAtPage('Shift+Tab');
      equal(await focusedId(), 'lock-close', 'the button named Close, the last enabled control, after a second Shift+Tab');
      await focus('lock-toggle');
      await evaluate(`document.querySelector('[data-testid="lock-toggle"]').click()`);
      await focus('lock-code');
      await evaluate(`document.querySelector('[data-testid="lock-remove"]').click()`);
      equal(await onBody(), true, 'the page body holding focus after the focused code is removed');
      await keyAtPage('Tab');
      equal(await focusedId(), 'lock-toggle', 'the button named Lock after one Tab from where the code was');
    },
  },
  {
    name: 'Dialog opening on a disabled OTP Input or a disabled radio group focuses the next control, not their labels',
    async run({ tap, focusNamed, keyFocused, focusedId, evaluate, keyAtFocus, equal }) {
      const ring = () => evaluate(`[...document.querySelectorAll(':focus-visible')].map((el) => el.dataset.testid ?? el.nodeName)`);
      await tap('page-dialog-traps');
      await focusNamed('button', 'Verify while busy');
      await keyFocused('busy-trigger', 'Enter');
      equal([await focusedId(), await ring()], ['busy-cancel', ['busy-cancel']], 'the focus and what shows a focus ring once the dialog with the disabled code opens');
      await keyAtFocus('Escape');
      await focusNamed('button', 'See plans');
      await keyFocused('plans-trigger', 'Enter');
      equal([await focusedId(), await ring()], ['plans-close', ['plans-close']], 'the focus and what shows a focus ring once the dialog with the disabled radio group opens');
    },
  },
  {
    name: 'Dialog with nothing focusable in it focuses the dialog itself and keeps Tab and Shift+Tab there',
    async run({ tap, press, keyAtFocus, focusedId, named, equal }) {
      await tap('page-dialog-traps');
      await press('button', 'Show notice');
      equal(await focusedId(), 'empty', 'the focus once the dialog opens');
      const walk = async (keys) => { const seen = []; for (const key of keys) { await keyAtFocus(key); seen.push(await focusedId()); } return seen; };
      equal(await walk(['Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']), ['empty', 'empty', 'empty', 'empty'], 'the focus after two Tabs and two Shift+Tabs');
      await keyAtFocus('Escape');
      equal([await named('dialog', 'Notice'), await focusedId()], [[], 'empty-trigger'], 'the dialog and the focus after Escape');
    },
  },
  {
    name: 'Dialog Tab never leaves it',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, focusWithin, focusedId, equal }) {
      await tap('page-dialog');
      await focusNamed('button', 'Edit profile');
      await keyFocused('profile-trigger', 'Enter');
      equal(await focusedId(), 'profile-name', 'the textbox named Display name after Enter on the trigger');
      for (let i = 0; i < 5; i += 1) {
        await keyAtFocus('Tab');
        equal(await focusWithin('dialog'), true, `focus inside the dialog after Tab ${i + 1}`);
      }
    },
  },
  {
    name: 'Dialog opening focuses the first field even when a later control has a positive tabindex',
    async run({ tap, focusNamed, keyFocused, focusedId, evaluate, equal }) {
      await tap('page-dialog');
      await evaluate(`(() => {
        const raise = () => document.querySelectorAll('button').forEach((el) => el.textContent === 'Save' && (el.tabIndex = 1));
        raise();
        new MutationObserver(raise).observe(document.body, { childList: true, subtree: true });
      })()`);
      await focusNamed('button', 'Edit profile');
      await keyFocused('profile-trigger', 'Enter');
      equal(await focusedId(), 'profile-name', 'the textbox named Display name after Enter on the trigger');
    },
  },
  {
    name: 'Dialog closes on Escape and on its Close button, returning focus to the trigger after a key or a click opened it',
    async run({ tap, press, focusNamed, keyFocused, one, named, focusedId, visible, attribute, equal }) {
      await tap('page-dialog');
      await focusNamed('button', 'Edit profile');
      await keyFocused('profile-trigger', 'Enter');
      equal(await focusedId(), 'profile-name', 'the textbox named Display name after Enter on the trigger');
      await keyFocused('profile-name', 'Escape');
      equal([await named('dialog', 'Profile settings'), await visible('profile'), await one('button', 'Edit profile'), await focusedId()], [[], false, 'profile-trigger', 'profile-trigger'], 'the dialog and the trigger after Escape, opened by Enter');
      await press('button', 'Edit profile');
      equal(await focusedId(), 'profile-name', 'the textbox named Display name after a click on the trigger');
      await keyFocused('profile-name', 'Escape');
      equal([await named('dialog', 'Profile settings'), await visible('profile'), await focusedId(), await attribute('profile-trigger', 'aria-expanded')], [[], false, 'profile-trigger', null], 'the dialog and the trigger after Escape, opened by a click');
      await focusNamed('button', 'Edit profile');
      await keyFocused('profile-trigger', 'Enter');
      await focusNamed('button', 'Close');
      await keyFocused('profile-close', 'Enter');
      equal([await named('dialog', 'Profile settings'), await visible('profile'), await focusedId()], [[], false, 'profile-trigger'], 'the dialog and the trigger after Enter on the button named Close');
    },
  },
  {
    name: 'Dialog stays open on an Escape keydown an input method is composing, and closes on the next Escape',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, named, visible, evaluate, wait, equal }) {
      await tap('page-dialog');
      await focusNamed('button', 'Edit profile');
      await keyFocused('profile-trigger', 'Enter');
      equal(await one('textbox', 'Display name'), 'profile-name', 'the textbox named Display name after Enter on the trigger');
      await evaluate(`document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, cancelable: true }))`);
      await wait(100);
      equal([await one('dialog', 'Profile settings'), await visible('profile')], ['profile', true], 'the dialog after a composing Escape');
      await keyAtFocus('Escape');
      equal(await named('dialog', 'Profile settings'), [], 'the dialog after Escape');
    },
  },
  {
    name: 'Dialog opened by a virtual click on its trigger moves focus into it',
    async run({ tap, one, focusedId, evaluate, equal }) {
      await tap('page-dialog');
      const trigger = await one('button', 'Edit profile');
      await evaluate(`document.querySelector('[data-testid="${trigger}"]').click()`);
      equal(await focusedId(), 'profile-name', 'the textbox named Display name after a virtual click on the trigger');
    },
  },
  {
    name: 'Dialog stays open when a button inside it is pressed, or its heading clicked',
    async run({ tap, press, one, text, visible, mouseClickOn, keyAtFocus, focusedId, equal }) {
      await tap('page-dialog');
      await press('button', 'Edit profile');
      await press('button', 'Save');
      equal([await text('last-action'), await one('dialog', 'Profile settings'), await visible('profile')], ['save', 'profile', true], 'the last action and the dialog after the button named Save');
      await mouseClickOn(await one('heading', 'Profile settings'));
      equal([await one('dialog', 'Profile settings'), await visible('profile'), await focusedId()], ['profile', true, 'profile'], 'the dialog after a click on its heading, which focuses the dialog itself');
      await keyAtFocus('Shift+Tab');
      equal(await focusedId(), 'profile-close', 'the button named Close after Shift+Tab from the dialog itself');
    },
  },
  {
    name: 'Dialog closes on a press on its backdrop and returns focus to its trigger, where Space opens it again',
    async run({ tap, press, focusNamed, keyFocused, one, named, focusedId, visible, mouseClickAt, equal }) {
      await tap('page-dialog');
      await press('button', 'Edit profile');
      equal(await visible('profile'), true, 'the dialog after a click on its trigger');
      await mouseClickAt(5, 5);
      equal([await named('dialog', 'Profile settings'), await visible('profile')], [[], false], 'the dialog after a press at 5, 5');
      await focusNamed('button', 'Edit profile');
      await keyFocused('profile-trigger', 'Enter');
      await mouseClickAt(5, 5);
      equal([await named('dialog', 'Profile settings'), await one('button', 'Edit profile'), await focusedId()], [[], 'profile-trigger', 'profile-trigger'], 'the dialog and the trigger after a press at 5, 5, opened by Enter');
      await keyFocused('profile-trigger', ' ');
      equal([await one('dialog', 'Profile settings'), await visible('profile')], ['profile', true], 'the dialog after Space on the trigger');
    },
  },
  {
    name: 'Dialog closed by a press outside it keeps the press from the page',
    async run({ tap, press, named, boxOf, evaluate, mouseClickAt, equal }) {
      await tap('page-dialog');
      await evaluate(`document.querySelector('[data-testid="dialog-after"]').addEventListener('click', (event) => { event.currentTarget.dataset.clicked = ''; })`);
      const box = await boxOf('dialog-after');
      await press('button', 'Edit profile');
      await mouseClickAt(box.x + box.width / 2, box.y + box.height / 2);
      equal([await named('dialog', 'Profile settings'), await evaluate(`document.querySelector('[data-testid="dialog-after"]').hasAttribute('data-clicked')`)], [[], false], 'the dialog and the button After after a press on it');
    },
  },
  {
    name: 'Dialog stays open after a text selection released over the backdrop, a press released inside it, or a right click on the backdrop',
    async run({ tap, focusNamed, keyFocused, one, boxOf, visible, mouseAt, wait, equal }) {
      await tap('page-dialog');
      await focusNamed('button', 'Edit profile');
      await keyFocused('profile-trigger', 'Enter');
      const field = await boxOf('profile-name');
      await mouseAt(field.x + field.width - 4, field.y + field.height / 2, { to: [5, 5], steps: 6 });
      await wait(100);
      equal([await one('dialog', 'Profile settings'), await visible('profile')], ['profile', true], 'the dialog after a selection from the field released at 5, 5');
      const heading = await boxOf(await one('heading', 'Profile settings'));
      await mouseAt(5, 5, { to: [heading.x + 4, heading.y + 4], steps: 6 });
      await wait(100);
      equal([await one('dialog', 'Profile settings'), await visible('profile')], ['profile', true], 'the dialog after a press at 5, 5 released on its heading');
      await mouseAt(5, 5, { button: 'right' });
      await wait(100);
      equal([await one('dialog', 'Profile settings'), await visible('profile')], ['profile', true], 'the dialog after a right click at 5, 5');
    },
  },
  {
    name: 'Dialog that ignores outside presses stays open on a backdrop press and closes on Escape',
    async run({ tap, focusNamed, keyAtFocus, keyFocused, one, named, visible, mouseClickAt, wait, equal }) {
      await tap('page-dialog-outside');
      await focusNamed('button', 'Edit profile');
      await keyFocused('profile-trigger', 'Enter');
      await mouseClickAt(5, 5);
      await wait(100);
      equal([await one('dialog', 'Profile settings'), await visible('profile')], ['profile', true], 'the dialog after a press at 5, 5');
      await keyAtFocus('Escape');
      equal([await named('dialog', 'Profile settings'), await visible('profile')], [[], false], 'the dialog after Escape');
    },
  },
  {
    name: 'Dialog hides the rest of the page from the accessibility tree while open, and shows it again after Escape',
    async run({ tap, press, keyFocused, exposed, equal }) {
      await tap('page-dialog');
      equal(await exposed('dialog-after'), true, 'the button After before the dialog opens');
      await press('button', 'Edit profile');
      equal(await exposed('dialog-after'), false, 'the button After while the dialog is open');
      await keyFocused('profile-name', 'Escape');
      equal(await exposed('dialog-after'), true, 'the button After after Escape');
    },
  },
  {
    name: 'Dialog opened from code returns focus to the button that opened it',
    async run({ tap, press, keyFocused, one, focusedId, equal }) {
      await tap('page-dialog');
      await press('button', 'Open with controller');
      equal([await one('dialog', 'Profile settings'), await focusedId()], ['profile', 'profile-name'], 'the dialog and the focus after Open with controller');
      await keyFocused('profile-name', 'Escape');
      equal(await focusedId(), 'dialog-from-code', 'the focus after Escape');
    },
  },
  {
    name: 'Dialog is a modal dialog named by its title and described by its description, with its parts in order',
    async run({ tap, press, one, ax, attribute, elements, findings, equal }) {
      await tap('page-dialog');
      equal(await findings(), [], 'findings while closed');
      await press('button', 'Edit profile');
      const id = await one('dialog', 'Profile settings');
      const dialog = await ax(id);
      equal([id, pick(dialog, ['role', 'name', 'description'])], ['profile', { role: 'dialog', name: 'Profile settings', description: 'Make changes to your profile.' }], 'the dialog');
      equal([dialog.states.modal, await attribute(id, 'aria-modal'), await attribute(id, 'role')], [true, 'true', 'dialog'], 'the dialog marked modal');
      const all = await elements();
      const inside = (element) => {
        for (let at = element; at; at = all.find((other) => other.i === at.parent)) if (at.i === dialog.i) return true;
        return false;
      };
      const named = (element) => { for (let at = all.find((other) => other.i === element.parent); at && at.i !== dialog.i; at = all.find((other) => other.i === at.parent)) if (['heading', 'button', 'textbox'].includes(at.role)) return true; return false; };
      const tree = all.filter((element) => element.i !== dialog.i && inside(element) && element.role !== 'generic' && element.role !== 'none' && !(element.role === 'StaticText' && named(element))).map((element) => [element.role, element.name ?? '', element.value ?? null, element.states?.level ?? null]);
      equal(tree, [['heading', 'Profile settings', null, 2], ['paragraph', '', null, null], ['StaticText', 'Make changes to your profile.', null, null], ['StaticText', 'Display name', null, null], ['textbox', 'Display name', 'Ada', null], ['button', 'Save', null, null], ['button', 'Close', null, null]], 'the accessibility tree inside the dialog');
      equal(await findings(), [], 'findings while open');
    },
  },
  {
    name: 'Dialog nested in another closes alone on Escape, its Close button or a backdrop press, and keeps Tab inside it',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, press, one, named, text, focusedId, visible, mouseClickAt, attribute, ax, findings, equal }) {
      await tap('page-dialog-nested');
      const openNested = async () => {
        await focusNamed('button', 'Edit profile');
        await keyFocused('profile-trigger', 'Enter');
        await press('button', 'Advanced');
        equal([await one('dialog', 'Advanced settings'), await visible('advanced')], ['advanced', true], 'the dialog named Advanced settings once opened');
      };
      await openNested();
      equal([await one('button', 'Done'), await focusedId()], ['advanced-done', 'advanced-done'], 'the button named Done in the nested dialog');
      equal([await attribute('advanced', 'aria-describedby'), (await ax('advanced')).description ?? ''], [null, ''], 'aria-describedby and the description of the nested dialog, which has none');
      equal(await findings(), [], 'findings while the nested dialog is open');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'advanced', 'the nested dialog itself after Tab');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'advanced-done', 'the button named Done after another Tab');
      await keyAtFocus('Escape');
      equal([await named('dialog', 'Advanced settings'), await visible('advanced'), await one('dialog', 'Profile settings'), await one('button', 'Advanced'), await focusedId(), await text('dialog-closes'), await text('dialog-nested-closes')], [[], false, 'profile', 'advanced-trigger', 'advanced-trigger', '0', '1'], 'the dialogs, the focus and their close counts after Escape in the nested dialog');
      await keyAtFocus('Escape');
      equal([await named('dialog', 'Profile settings'), await one('button', 'Edit profile'), await focusedId(), await text('dialog-closes')], [[], 'profile-trigger', 'profile-trigger', '1'], 'the outer dialog and the focus after a second Escape');
      await openNested();
      await press('button', 'Done');
      equal([await named('dialog', 'Advanced settings'), await one('dialog', 'Profile settings')], [[], 'profile'], 'the dialogs after the button named Done');
      await press('button', 'Advanced');
      await mouseClickAt(5, 5);
      equal([await named('dialog', 'Advanced settings'), await one('dialog', 'Profile settings'), await one('button', 'Advanced'), await focusedId()], [[], 'profile', 'advanced-trigger', 'advanced-trigger'], 'the dialogs and the focus after a press at 5, 5 over the nested dialog');
      await focusNamed('button', 'Advanced');
      await keyFocused('advanced-trigger', 'Enter');
      await keyAtFocus('Escape');
      equal([await named('dialog', 'Advanced settings'), await one('dialog', 'Profile settings')], [[], 'profile'], 'the dialogs after Escape right after Enter opened the nested one');
    },
  },
  {
    name: 'Dialog in a right-to-left layout opens, wraps Shift+Tab, closes on Escape and on a backdrop press',
    async run({ tap, press, focusNamed, keyFocused, keyAtFocus, one, named, focusedId, visible, mouseClickAt, evaluate, equal }) {
      await tap('page-dialog-rtl');
      await focusNamed('button', 'Edit profile');
      await keyFocused('profile-trigger', 'Enter');
      equal([await one('textbox', 'Display name'), await focusedId()], ['profile-name', 'profile-name'], 'the textbox named Display name after Enter on the trigger');
      await keyAtFocus('Shift+Tab');
      equal(await focusedId(), 'profile', 'the dialog itself after Shift+Tab');
      await keyAtFocus('Shift+Tab');
      equal([await one('button', 'Close'), await focusedId()], ['profile-close', 'profile-close'], 'the button named Close after another Shift+Tab');
      await keyAtFocus('Escape');
      equal([await named('dialog', 'Profile settings'), await one('button', 'Edit profile'), await focusedId()], [[], 'profile-trigger', 'profile-trigger'], 'the dialog and the trigger after Escape');
      await press('button', 'Edit profile');
      equal(await visible('profile'), true, 'the dialog after a click on its trigger');
      const width = await evaluate('innerWidth');
      await mouseClickAt(width - 5, 5);
      equal([await named('dialog', 'Profile settings'), await visible('profile')], [[], false], 'the dialog after a press at the top right corner');
    },
  },
  {
    name: 'Dialog holding an OTP Input opens on the code, keeps Tab inside, and runs its close action after focus has returned, however it closes',
    async run({ tap, press, keyAtFocus, focusedId, one, text, rawType, named, mouseClickAt, equal }) {
      await tap('page-dialog-verify');
      await press('button', 'Verify it is you');
      equal([await one('dialog', 'Confirm it is you'), await one('textbox', 'Verification code'), await focusedId()], ['proof', 'proof-code', 'proof-code'], 'the dialog and the code after it opens');
      await keyAtFocus('Shift+Tab');
      equal(await focusedId(), 'proof', 'the dialog itself after Shift+Tab from the code');
      await keyAtFocus('Shift+Tab');
      equal(await focusedId(), 'proof-cancel', 'the button named Cancel after Shift+Tab from the dialog itself');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'proof', 'the dialog itself after Tab from the button named Cancel');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'proof-code', 'the code after Tab from the dialog itself');
      await rawType('123456');
      equal([await text('proof-log'), await named('dialog', 'Confirm it is you'), await one('dialog', 'Verified'), await focusedId()], ['complete 123456;closed;', [], 'proof-done', 'proof-done-close'], 'the log and the dialogs after typing 123456, whose close action opened the next dialog');
      await keyAtFocus('Escape');
      equal([await named('dialog', 'Verified'), await focusedId()], [[], 'proof-trigger'], 'the focus after Escape closes the next dialog, back on the trigger the first had returned it to');
      for (const [how, close] of [['Cancel', () => press('button', 'Cancel')], ['Escape', () => keyAtFocus('Escape')], ['a press outside', () => mouseClickAt(5, 5)]]) {
        await press('button', 'Verify it is you');
        await close();
        equal([await named('dialog', 'Confirm it is you'), await one('dialog', 'Verified'), await focusedId()], [[], 'proof-done', 'proof-done-close'], `the dialogs after ${how}, whose close action opened the next dialog`);
        await keyAtFocus('Escape');
        equal([await named('dialog', 'Verified'), await focusedId()], [[], 'proof-trigger'], `the focus after Escape closes the next dialog opened after ${how}`);
      }
      equal(await text('proof-log'), 'complete 123456;closed;cancelled;cancelled;cancelled;', 'the log');
    },
  },
  {
    name: 'Dialog whose focused middle control removes itself continues Tab from where it was',
    async run({ tap, press, focusNamed, keyFocused, keyAtPage, focusedId, evaluate, equal }) {
      await tap('page-dialog-traps');
      await press('button', 'Five buttons');
      await focusNamed('button', 'Three');
      await keyFocused('five-3', 'Enter');
      equal(await evaluate('document.activeElement === document.body'), true, 'the page body holding focus after Three removes itself');
      await keyAtPage('Tab');
      equal(await focusedId(), 'five-4', 'the button named Four after Tab');
    },
  },
  {
    name: 'Dialog whose focused middle control removes itself continues Shift+Tab from where it was',
    async run({ tap, press, focusNamed, keyFocused, keyAtPage, focusedId, equal }) {
      await tap('page-dialog-traps');
      await press('button', 'Five buttons');
      await focusNamed('button', 'Three');
      await keyFocused('five-3', 'Enter');
      await keyAtPage('Shift+Tab');
      equal(await focusedId(), 'five-2', 'the button named Two after Shift+Tab');
    },
  },
  {
    name: 'Dialog has no layout finding at the largest text size, with a field, a nested dialog or an OTP Input in it',
    async run({ tap, press, largestText, equal }) {
      await tap('page-dialog-nested');
      await press('button', 'Edit profile');
      equal(await largestText('the dialog Profile settings'), [], 'largest text size findings with the dialog Profile settings open');
      await press('button', 'Advanced');
      equal((await largestText('the dialog Advanced settings')).filter((line) => !/^\s+overlap\s/.test(line)), [], 'largest text size findings other than the nested dialog overlapping the one under it, with the nested dialog Advanced settings open');
    },
  },
  {
    name: 'Dialog holding an OTP Input has no layout finding at the largest text size',
    async run({ tap, press, largestText, equal }) {
      await tap('page-dialog-verify');
      await press('button', 'Verify it is you');
      equal(await largestText('the dialog Confirm it is you'), [], 'largest text size findings with the dialog Confirm it is you open');
    },
  },
  {
    name: 'Largest text size: the dialog Checking your code has no layout finding',
    async run({ tap, press, largestText, equal }) {
      await tap('page-dialog-traps');
      await press('button', 'Verify while busy');
      equal((await largestText('the dialog Checking your code')), [], 'largest text size findings on the dialog Checking your code');
    },
  },
  {
    name: 'WebKit: dialog opening on a disabled OTP Input or a disabled radio group focuses the next control, not their labels',
    engine: 'webkit',
    async run({ pageAt, focusedId, ringed, focus, key, equal }) {
      const page = await pageAt('page-dialog-traps');
      await focus(page, 'busy-trigger');
      await key(page, 'Enter');
      equal([await focusedId(page), await ringed(page)], ['busy-cancel', ['busy-cancel']], 'the focus and what shows a focus ring once the dialog with the disabled code opens');
      await key(page, 'Escape');
      await focus(page, 'plans-trigger');
      await key(page, 'Enter');
      equal([await focusedId(page), await ringed(page)], ['plans-close', ['plans-close']], 'the focus and what shows a focus ring once the dialog with the disabled radio group opens');
    },
  },
  {
    name: 'WebKit: dialog keeps Tab and Shift+Tab inside, wrapping through the dialog itself, and an empty dialog focuses itself',
    engine: 'webkit',
    async run({ pageAt, focusedId, click, key, equal }) {
      const page = await pageAt('page-dialog-traps');
      await click(page, 'speed-trigger');
      const walk = async (keys) => { const seen = []; for (const k of keys) { await key(page, k); seen.push(await focusedId(page)); } return seen; };
      equal(await focusedId(page), 'speed-choice-express', 'the focus once the dialog with the radio group opens');
      equal(await walk(['Tab', 'Tab', 'Tab']), ['speed-close', 'speed', 'speed-choice-express'], 'the focus after each of three Tabs');
      equal(await walk(['Shift+Tab', 'Shift+Tab', 'Shift+Tab']), ['speed', 'speed-close', 'speed-choice-express'], 'the focus after each of three Shift+Tabs');
      await key(page, 'Escape');
      await click(page, 'empty-trigger');
      equal(await focusedId(page), 'empty', 'the focus once the empty dialog opens');
      equal(await walk(['Tab', 'Shift+Tab']), ['empty', 'empty'], 'the focus after Tab and Shift+Tab in the empty dialog');
    },
  },
  {
    name: 'WebKit: dialog whose focused control is disabled leaves focus on the page, and the next Tab or Shift+Tab reaches its first or last control',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, click, scriptClick, key, equal }) {
      const page = await pageAt('page-dialog-traps');
      await click(page, 'lock-trigger');
      await focus(page, 'lock-finish');
      await key(page, 'Enter');
      equal(await focusedId(page), 'body', 'the focus after the focused last control, Finish, disables itself');
      await key(page, 'Tab');
      equal(await focusedId(page), 'lock-code', 'the code after one Tab, where Chromium needs two');
      await focus(page, 'lock-hold');
      await key(page, 'Enter');
      equal(await focusedId(page), 'body', 'the focus after the focused middle control, Hold, disables itself');
      await key(page, 'Tab');
      equal(await focusedId(page), 'lock-code', 'the code after one Tab, where Chromium moves on from Hold');
      await focus(page, 'lock-code');
      await scriptClick(page, 'lock-toggle');
      equal(await focusedId(page), 'body', 'the focus after the focused first control, the code, is disabled');
      await key(page, 'Shift+Tab');
      equal(await focusedId(page), 'lock-close', 'the button named Close, the last enabled control, after one Shift+Tab, where Chromium needs two');
    },
  },
  {
    name: 'WebKit: dialog whose focused middle control removes itself continues Tab and Shift+Tab from where it was',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, click, key, equal }) {
      for (const [chord, expected] of [['Tab', 'five-4'], ['Shift+Tab', 'five-2']]) {
        const page = await pageAt('page-dialog-traps');
        await click(page, 'five-trigger');
        await focus(page, 'five-3');
        await key(page, 'Enter');
        equal(await focusedId(page), 'body', 'the focus after Three removes itself');
        await key(page, chord);
        equal(await focusedId(page), expected, `the focus after ${chord}`);
      }
    },
  },
];
