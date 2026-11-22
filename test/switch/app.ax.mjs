const EXACT = { exact: true };

export default [
  {
    name: 'Switch named Wi-Fi starts on and Airplane mode starts off',
    async run({ tap, one, ax, attribute, equal }) {
      await tap('page-forms');
      equal([await one('switch', 'Wi-Fi', EXACT), (await ax('wifi')).states.checked, await attribute('wifi', 'aria-checked')], ['wifi', true, 'true'], 'the switch named Wi-Fi at first');
      equal([await one('switch', 'Airplane mode', EXACT), (await ax('airplane')).states.checked ?? false, await attribute('airplane', 'aria-checked')], ['airplane', false, 'false'], 'the switch named Airplane mode at first');
    },
  },
  {
    name: 'Switch named Wi-Fi turns off and reports false when clicked, and turns on again with a second click',
    async run({ tap, mouseClickOn, ax, attribute, lastAction, equal }) {
      await tap('page-forms');
      await mouseClickOn('wifi');
      equal([(await ax('wifi')).states.checked ?? false, await attribute('wifi', 'aria-checked'), await lastAction()], [false, 'false', 'wifi:false'], 'the switch named Wi-Fi and the last action after a click');
      await mouseClickOn('wifi');
      equal([(await ax('wifi')).states.checked, await attribute('wifi', 'aria-checked'), await lastAction()], [true, 'true', 'wifi:true'], 'the switch, its aria-checked and the last action after a second click');
    },
  },
  {
    name: 'Switch label Airplane mode turns its switch on and focuses it when clicked',
    async run({ tap, pressText, ax, focusedId, lastAction, equal }) {
      await tap('page-forms');
      await pressText('Airplane mode');
      equal([(await ax('airplane')).states.checked, await focusedId(), await lastAction()], [true, 'airplane', 'airplane:true'], 'the switch named Airplane mode, the focus and the last action after a click on its label');
    },
  },
  {
    name: 'Switch label activates once per touch, mouse click or script click',
    async run({ tap, mouseAt, boxOf, evaluate, text, equal }) {
      await tap('page-forms-cancel');
      await tap('wifi-label');
      equal(await text('forms-changes'), '1', 'the changes reported after one touch on the label Wi-Fi');
      const box = await boxOf('wifi-label');
      await mouseAt(box.x + 2, box.y + box.height / 2);
      equal(await text('forms-changes'), '2', 'the changes reported after one mouse click on it');
      await evaluate(`document.querySelector('[data-testid="wifi-label"]').click()`);
      equal(await text('forms-changes'), '3', 'the changes reported after one script click on it');
    },
  },
  {
    name: 'Switch Space turns the focused switch on and off, and Enter never toggles it',
    async run({ tap, focusNamed, keyAtFocus, ax, focusedId, text, equal }) {
      await tap('page-forms');
      await focusNamed('switch', 'Airplane mode', EXACT);
      await keyAtFocus(' ');
      equal([await focusedId(), (await ax('airplane')).states.checked], ['airplane', true], 'the switch named Airplane mode after Space');
      await keyAtFocus('Enter');
      equal([(await ax('airplane')).states.checked, await text('switch-values')], [true, 'true/true'], 'the switch and what its caller holds after Enter');
      await keyAtFocus(' ');
      equal((await ax('airplane')).states.checked ?? false, false, 'the switch after a second Space');
    },
  },
  {
    name: 'Switch touch tap turns Airplane mode on',
    async run({ tap, touchTap, ax, lastAction, equal }) {
      await tap('page-forms');
      await touchTap('airplane');
      equal([(await ax('airplane')).states.checked, await lastAction()], [true, 'airplane:true'], 'the switch named Airplane mode and the last action after a touch tap');
    },
  },
  {
    name: 'Switch Tab moves from Before to Wi-Fi, Airplane mode and After in order',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, focusedId, equal }) {
      await tap('page-forms');
      await focusNamed('button', 'Before');
      await keyFocused('forms-before', 'Tab');
      equal(await focusedId(), 'wifi', 'the focus after Tab from Before');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'airplane', 'the focus after a second Tab');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'forms-after', 'the focus after a third Tab');
    },
  },
  {
    name: 'Switch whose caller refuses the change stays on after a click, Space or a press on its label',
    async run({ tap, mouseClickOn, pressText, keyAtFocus, ax, lastAction, text, equal }) {
      await tap('page-forms-cancel');
      await mouseClickOn('wifi');
      equal([(await ax('wifi')).states.checked, await lastAction()], [true, 'wifi:false'], 'the switch named Wi-Fi and the reported change after a click');
      await keyAtFocus(' ');
      equal([(await ax('wifi')).states.checked, await text('forms-changes')], [true, '2'], 'the switch and the changes reported after Space');
      await pressText('Wi-Fi');
      equal([(await ax('wifi')).states.checked, await text('forms-changes')], [true, '3'], 'the switch and the changes reported after a press on its label');
    },
  },
  {
    name: 'Switch disabled stays on and takes no focus from Tab, a click or its label',
    async run({ tap, mouseClickOn, pressText, focusNamed, keyFocused, ax, focusedId, lastAction, equal }) {
      await tap('page-switch-states');
      equal([(await ax('alerts')).states.checked, (await ax('alerts')).states.disabled], [true, true], 'the switch named Security alerts');
      await mouseClickOn('alerts');
      await pressText('Security alerts');
      equal([(await ax('alerts')).states.checked, await focusedId() === 'alerts', await lastAction()], [true, false, ''], 'the switch, whether it has focus, and the last action after a click on it and on its label');
      await focusNamed('button', 'Before');
      await keyFocused('states-before', 'Tab');
      equal(await focusedId(), 'two-factor', 'the focus after Tab from Before, past the disabled switch');
    },
  },
  {
    name: 'Switch is described by its hint, then also by its error and invalid until turning it on clears the error',
    async run({ tap, mouseClickOn, ax, attribute, findings, equal }) {
      await tap('page-switch-states');
      equal([(await ax('two-factor')).description, await attribute('two-factor', 'aria-invalid')], ['Asks for a code when you sign in.', 'false'], 'the switch named Two-factor authentication at first');
      await tap('states-continue');
      equal([(await ax('two-factor')).description, await attribute('two-factor', 'aria-invalid'), await attribute('two-factor', 'aria-describedby')], ['Asks for a code when you sign in. Turn on two-factor authentication to continue.', 'true', 'two-factor-hint two-factor-error'], 'the switch after Continue while off');
      equal(await findings(), [], 'findings with the error showing');
      await mouseClickOn('two-factor');
      equal([(await ax('two-factor')).description, await attribute('two-factor', 'aria-invalid')], ['Asks for a code when you sign in.', 'false'], 'the switch once turning it on clears the error');
    },
  },
  {
    name: 'Switch named Wi-Fi is exposed as a checked switch and Airplane mode as an unchecked one, with no findings',
    async run({ tap, one, ax, findings, equal }) {
      await tap('page-forms');
      const pick = (element) => [element.role, element.name, element.states.checked ?? false];
      equal([pick(await ax(await one('switch', 'Wi-Fi', EXACT))), pick(await ax(await one('switch', 'Airplane mode', EXACT)))], [['switch', 'Wi-Fi', true], ['switch', 'Airplane mode', false]], 'the two switches');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Switch pages have no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-switch-states');
      await tap('states-continue');
      equal(await largestText('the switch states page with an error'), [], 'largest text size findings on the switch states page');
    },
  },
  {
    name: 'Largest text size: the forms page with its switches has no layout finding',
    async run({ tap, largestText, equal }) {
      await tap('page-forms');
      equal(await largestText('the forms page'), [], 'largest text size findings on the forms page');
    },
  },
  {
    name: 'WebKit: switch and its label turn on once per touch tap, mouse click and script click',
    engine: 'webkit',
    async run({ pageAt, checked, focusedId, tapOn, click, scriptClick, equal }) {
      for (const [how, options, press] of [['touch tap', { touch: true }, tapOn], ['mouse click', {}, click], ['script click', {}, scriptClick]]) {
        const page = await pageAt('page-forms', options);
        await press(page, 'airplane-label');
        equal([await checked(page, 'airplane'), await focusedId(page)], [true, 'airplane'], `the switch named Airplane mode after a ${how} on its label`);
        await press(page, 'airplane');
        equal(await checked(page, 'airplane'), false, `the switch after a ${how} on it`);
      }
    },
  },
  {
    name: 'WebKit: switch whose caller refuses the change stays on after a click and Space',
    engine: 'webkit',
    async run({ pageAt, checked, click, key, equal }) {
      const page = await pageAt('page-forms-cancel');
      await click(page, 'wifi');
      equal(await checked(page, 'wifi'), true, 'the switch named Wi-Fi after a click');
      await key(page, ' ');
      equal(await checked(page, 'wifi'), true, 'the switch after Space');
      equal(await page.locator('[data-testid="wifi"]').evaluate((el) => [el.getAttribute('role'), el.hasAttribute('switch')]), ['switch', true], 'the role and the switch attribute of the input WebKit receives');
    },
  },
];
