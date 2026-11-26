const pick = (element, keys) => element && Object.fromEntries(keys.map((key) => [key, key === 'states' ? element.states : element[key]]));

export default [
  {
    name: 'Select is a combobox named by its label that shows the placeholder, collapsed, over its options with Grape disabled',
    async run({ tap, picker, findings, equal }) {
      await tap('page-select');
      equal(await picker('fruit'), { role: 'combobox', name: 'Fruit', value: 'Pick a fruit', expanded: false, focused: false, highlighted: null, options: ['Pick a fruit disabled', 'Apple', 'Banana', 'Blueberry', 'Cherry', 'Grape disabled', 'Lemon', 'Mango', 'Orange'] }, 'the select named Fruit at rest');
      equal(await findings(), [], 'accessibility findings with the select closed');
    },
  },
  {
    name: 'Select opens on a click, and a second click on it, Escape or a click beside it closes it without choosing',
    async run({ tap, picker, keyAtPage, mouseClickOn, boxOf, mouseClickAt, focusedId, lastAction, findings, equal }) {
      await tap('page-select');
      await mouseClickOn('fruit');
      equal(pick(await picker('fruit'), ['expanded', 'focused', 'highlighted']), { expanded: true, focused: true, highlighted: 'Pick a fruit' }, 'the select after a click on it');
      equal(await findings(), [], 'accessibility findings with the select open');
      await mouseClickOn('fruit');
      equal(pick(await picker('fruit'), ['value', 'expanded', 'focused']), { value: 'Pick a fruit', expanded: false, focused: true }, 'the select after a second click on it');
      await mouseClickOn('fruit');
      await keyAtPage('Escape');
      equal(pick(await picker('fruit'), ['value', 'expanded', 'focused']), { value: 'Pick a fruit', expanded: false, focused: true }, 'the select after a click opened it and Escape closed it');
      await mouseClickOn('fruit');
      const box = await boxOf('select-changes');
      await mouseClickAt(box.x + box.width + 300, box.y + box.height / 2);
      equal([pick(await picker('fruit'), ['value', 'expanded']), await focusedId(), await lastAction()], [{ value: 'Pick a fruit', expanded: false }, null, ''], 'the select, the focus and the last action after a click beside the open select');
    },
  },
  {
    name: 'Select opens on Enter, on Space and on Alt+ArrowDown at its focused trigger, on the placeholder while nothing is chosen',
    async run({ tap, focus, picker, rawType, keyAtPage, enterAtPage, equal }) {
      await tap('page-select');
      await focus('fruit');
      await enterAtPage();
      equal(pick(await picker('fruit'), ['value', 'expanded', 'focused']), { value: 'Pick a fruit', expanded: true, focused: true }, 'the select after Enter, which opens it');
      await keyAtPage('Escape');
      equal(pick(await picker('fruit'), ['value', 'expanded', 'focused']), { value: 'Pick a fruit', expanded: false, focused: true }, 'the select after Escape');
      await rawType(' ');
      equal(pick(await picker('fruit'), ['expanded', 'focused', 'highlighted']), { expanded: true, focused: true, highlighted: 'Pick a fruit' }, 'the select after Space');
      await keyAtPage('Escape');
      equal(pick(await picker('fruit'), ['value', 'expanded', 'focused']), { value: 'Pick a fruit', expanded: false, focused: true }, 'the select after Escape');
      await keyAtPage('Alt+ArrowDown');
      equal(pick(await picker('fruit'), ['expanded', 'highlighted']), { expanded: true, highlighted: 'Pick a fruit' }, 'the select after Alt+ArrowDown');
    },
  },
  {
    name: 'Select list moves its highlight with the arrow keys, Home, End and typed letters, passing over Grape, while focus stays on the select',
    async run({ tap, focus, picker, rawType, keyAtPage, realWait, lastAction, equal }) {
      await tap('page-select');
      await focus('fruit');
      await keyAtPage('Alt+ArrowDown');
      const at = async () => pick(await picker('fruit'), ['expanded', 'focused', 'highlighted']);
      await keyAtPage('ArrowDown');
      equal(await at(), { expanded: true, focused: true, highlighted: 'Apple' }, 'the select after ArrowDown');
      await keyAtPage('ArrowDown');
      equal((await at()).highlighted, 'Banana', 'the highlight after a second ArrowDown');
      await keyAtPage('ArrowUp');
      equal((await at()).highlighted, 'Apple', 'the highlight after ArrowUp');
      await keyAtPage('End');
      equal((await at()).highlighted, 'Orange', 'the highlight after End');
      await keyAtPage('Home');
      equal((await at()).highlighted, 'Apple', 'the highlight after Home');
      for (let step = 0; step < 4; step += 1) await keyAtPage('ArrowDown');
      equal((await at()).highlighted, 'Lemon', 'the highlight after four ArrowDown from Apple');
      await keyAtPage('ArrowUp');
      equal((await at()).highlighted, 'Cherry', 'the highlight after ArrowUp from Lemon');
      await rawType('m');
      equal((await at()).highlighted, 'Mango', 'the highlight after m');
      await realWait(1500);
      await rawType('bl');
      equal(await at(), { expanded: true, focused: true, highlighted: 'Blueberry' }, 'the select after a pause and bl');
      await rawType('g');
      equal((await at()).highlighted, 'Blueberry', 'the highlight after g, which only the disabled Grape starts with');
      equal(await lastAction(), '', 'the last action while the list is open');
    },
  },
  {
    name: 'Select list chooses the highlighted option on Enter and on Alt+ArrowUp, closes and keeps focus on the select, and opens again on the chosen option',
    async run({ tap, focus, picker, keyAtPage, lastAction, text, equal }) {
      await tap('page-select');
      await focus('fruit');
      await keyAtPage('Alt+ArrowDown');
      await keyAtPage('ArrowDown');
      await keyAtPage('ArrowDown');
      await keyAtPage('Enter');
      equal([pick(await picker('fruit'), ['value', 'expanded', 'focused']), await lastAction()], [{ value: 'Banana', expanded: false, focused: true }, 'value:banana'], 'the select and the last action after Enter on Banana');
      await keyAtPage('Alt+ArrowDown');
      await keyAtPage('End');
      await keyAtPage('Alt+ArrowUp');
      equal([pick(await picker('fruit'), ['value', 'expanded', 'focused']), await lastAction(), await text('select-changes')], [{ value: 'Orange', expanded: false, focused: true }, 'value:orange', '2'], 'the select, the last action and the changes after Alt+ArrowUp on Orange');
      await keyAtPage('Alt+ArrowDown');
      const open = await picker('fruit');
      equal(pick(open, ['expanded', 'highlighted', 'options']), { expanded: true, highlighted: 'Orange', options: ['Apple', 'Banana', 'Blueberry', 'Cherry', 'Grape disabled', 'Lemon', 'Mango', 'Orange selected'] }, 'the select opened again, without its placeholder, on the chosen Orange');
    },
  },
  {
    name: 'Select list closes on Escape with focus on the select, choosing nothing when the highlight has not moved, and in Chromium choosing the highlighted option when it has',
    async run({ tap, focus, picker, keyAtPage, lastAction, evaluate, equal }) {
      await tap('page-select');
      await focus('fruit');
      await evaluate(`window.__escapes = []; document.body.addEventListener('keydown', (event) => { if (event.key === 'Escape') window.__escapes.push(event.defaultPrevented); })`);
      await keyAtPage('Alt+ArrowDown');
      await keyAtPage('Escape');
      equal([pick(await picker('fruit'), ['value', 'expanded', 'focused']), await lastAction()], [{ value: 'Pick a fruit', expanded: false, focused: true }, ''], 'the select and the last action after Escape on the unmoved highlight');
      equal(await evaluate('window.__escapes.length'), 0, 'the Escape keydowns the page heard');
      await keyAtPage('Alt+ArrowDown');
      await keyAtPage('ArrowDown');
      await keyAtPage('Escape');
      equal([pick(await picker('fruit'), ['value', 'expanded', 'focused']), await lastAction()], [{ value: 'Apple', expanded: false, focused: true }, 'value:apple'], 'the select and the last action after ArrowDown and Escape, in Chromium');
      await keyAtPage('Alt+ArrowDown');
      await keyAtPage('ArrowDown');
      await keyAtPage('Tab');
      equal([pick(await picker('fruit'), ['value', 'expanded', 'focused']), await lastAction()], [{ value: 'Banana', expanded: false, focused: true }, 'value:banana'], 'the select and the last action after ArrowDown and Tab, in Chromium');
    },
  },
  {
    name: 'Select closed takes typed letters as a native select does, choosing the next option they start, passing over the disabled Grape',
    async run({ tap, focus, keyAtPage, picker, rawType, realWait, lastAction, text, equal }) {
      await tap('page-select');
      await focus('select-before');
      await keyAtPage('Tab');
      await rawType('g');
      equal([pick(await picker('fruit'), ['value', 'expanded', 'focused']), await lastAction()], [{ value: 'Pick a fruit', expanded: false, focused: true }, ''], 'the select after Tab and g, which only the disabled Grape starts with');
      await realWait(1500);
      await rawType('b');
      equal([pick(await picker('fruit'), ['value', 'expanded']), await lastAction()], [{ value: 'Banana', expanded: false }, 'value:banana'], 'the select after b');
      await rawType('b');
      equal([pick(await picker('fruit'), ['value', 'expanded']), await lastAction(), await text('select-changes')], [{ value: 'Blueberry', expanded: false }, 'value:blueberry', '2'], 'the select after b again');
      await realWait(1500);
      await rawType('l');
      equal([pick(await picker('fruit'), ['value', 'expanded']), await lastAction()], [{ value: 'Lemon', expanded: false }, 'value:lemon'], 'the select after a pause and l');
    },
  },
  {
    name: 'Select with a value shows its label and opens on it, selected',
    async run({ tap, mouseClickOn, picker, findings, equal }) {
      await tap('page-select-banana');
      equal(pick(await picker('fruit'), ['value', 'options']), { value: 'Banana', options: ['Apple', 'Banana selected', 'Blueberry', 'Cherry', 'Grape disabled', 'Lemon', 'Mango', 'Orange'] }, 'the select starting on Banana');
      await mouseClickOn('fruit');
      equal(pick(await picker('fruit'), ['expanded', 'highlighted']), { expanded: true, highlighted: 'Banana' }, 'the select starting on Banana after a click');
      equal(await findings(), [], 'accessibility findings with the list open on Banana');
    },
  },
  {
    name: 'Select whose value is the disabled Grape shows it, opens on it and moves past it, and the caller hears only the enabled choice',
    async run({ tap, mouseClickOn, picker, keyAtPage, lastAction, equal }) {
      await tap('page-select-grape');
      equal(pick(await picker('fruit'), ['value', 'options']), { value: 'Grape', options: ['Apple', 'Banana', 'Blueberry', 'Cherry', 'Grape disabled', 'Lemon', 'Mango', 'Orange'] }, 'the select starting on Grape, whose disabled option Chromium does not expose as selected');
      await mouseClickOn('fruit');
      equal(pick(await picker('fruit'), ['expanded', 'highlighted']), { expanded: true, highlighted: 'Grape' }, 'the select starting on Grape after a click');
      await keyAtPage('ArrowDown');
      equal((await picker('fruit')).highlighted, 'Lemon', 'the highlight after ArrowDown from Grape');
      await keyAtPage('Enter');
      equal([pick(await picker('fruit'), ['value', 'expanded']), await lastAction()], [{ value: 'Lemon', expanded: false }, 'value:lemon'], 'the select and the last action after Enter on Lemon');
    },
  },
  {
    name: 'Select set by its caller shows that option, and back to no value it shows the placeholder again',
    async run({ tap, focus, picker, rawType, lastAction, text, equal }) {
      await tap('page-select');
      await tap('select-set-mango');
      equal(pick(await picker('fruit'), ['value', 'options']), { value: 'Mango', options: ['Apple', 'Banana', 'Blueberry', 'Cherry', 'Grape disabled', 'Lemon', 'Mango selected', 'Orange'] }, 'the select after its caller sets Mango');
      await tap('select-clear');
      equal(pick(await picker('fruit'), ['value', 'options']), { value: 'Pick a fruit', options: ['Pick a fruit disabled', 'Apple', 'Banana', 'Blueberry', 'Cherry', 'Grape disabled', 'Lemon', 'Mango', 'Orange'] }, 'the select after its caller clears it');
      equal(await lastAction(), '', 'the last action after changes from outside');
    },
  },
  {
    name: 'Select whose caller refuses each choice reports it and shows the refused option until its value changes, as Exact keeps a select\'s choice',
    async run({ tap, focus, picker, rawType, keyAtPage, lastAction, text, equal }) {
      await tap('page-select-cancel');
      await focus('fruit');
      await rawType('b');
      equal([pick(await picker('fruit'), ['value']), await lastAction(), await text('select-changes')], [{ value: 'Banana' }, 'value:banana', '1'], 'the select, the last action and the changes after b on a caller that refuses');
      await keyAtPage('Alt+ArrowDown');
      await keyAtPage('ArrowDown');
      await keyAtPage('Enter');
      equal([pick(await picker('fruit'), ['value']), await lastAction(), await text('select-changes')], [{ value: 'Blueberry' }, 'value:blueberry', '2'], 'the select, the last action and the changes after choosing Blueberry from the list');
      await tap('select-set-mango');
      equal(pick(await picker('fruit'), ['value']), { value: 'Mango' }, 'the select after its caller sets Mango');
    },
  },
  {
    name: 'Select disabled is disabled, takes no click, Tab or label press, and changes nothing',
    async run({ tap, focus, mouseClickOn, picker, keyAtPage, focusedId, lastAction, attribute, findings, equal }) {
      await tap('page-select-disabled');
      equal(pick(await picker('fruit'), ['value', 'expanded']), { value: 'Banana', expanded: false }, 'the disabled select');
      await mouseClickOn('fruit');
      equal([pick(await picker('fruit'), ['expanded', 'focused']), await focusedId()], [{ expanded: false, focused: false }, null], 'the disabled select and the focus after a click on it');
      await focus('select-before');
      await keyAtPage('Tab');
      equal(await focusedId(), 'select-after', 'the focus after Tab from Before');
      await mouseClickOn('fruit-label');
      equal([await focusedId(), await lastAction()], ['select-after', ''], 'the focus and the last action after a click on the label');
      equal(await attribute('fruit-label', 'tabindex'), null, 'the disabled select\'s label, which takes no focus');
      equal(await findings(), [], 'accessibility findings with the select disabled');
    },
  },
  {
    name: 'Select in a field is named by its label, described by its hint, then by its hint and error and invalid until a choice clears them',
    async run({ tap, ax, mouseClickOn, picker, focusedId, type, findings, equal }) {
      await tap('page-select');
      equal(pick(await ax('invite-role'), ['role', 'name', 'value', 'description']), { role: 'combobox', name: 'Role', value: 'Choose a role', description: 'Owners can manage members.' }, 'the select named Role at rest');
      equal((await ax('invite-role')).states.invalid, undefined, 'the select named Role is not invalid at rest');
      await mouseClickOn('invite-role-label');
      equal([await focusedId(), (await picker('invite-role')).expanded], ['invite-role', false], 'the focus and the select after a click on the label Role');
      await tap('invite-continue');
      equal([(await ax('invite-role')).description, (await ax('invite-role')).states.invalid], ['Owners can manage members. Choose a role.', 'true'], 'the description and invalid state of the select named Role after Continue without a role');
      equal(await findings(), [], 'accessibility findings with the error shown');
      await type('invite-role', 'admin');
      equal(pick(await ax('invite-role'), ['value', 'description']), { value: 'Admin', description: 'Owners can manage members.' }, 'the select named Role after choosing Admin');
      equal((await ax('invite-role')).states.invalid, undefined, 'the select named Role is not invalid after a choice');
    },
  },
  {
    name: 'Select page has no layout finding at the largest text size, with an error and with an option chosen',
    async run({ tap, largestText, equal }) {
      await tap('page-select');
      await tap('invite-continue');
      equal(await largestText('the select page with an error'), [], 'largest text size findings on the select page with an error');
      await tap('select-set-mango');
      equal(await largestText('the select page with Mango chosen'), [], 'largest text size findings on the select page with Mango chosen');
    },
  },
  {
    name: 'WebKit: select is a combobox named by its label over its options, takes a typed letter and an arrow key on its closed trigger, passing over Grape, and its label focuses it',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, key, click, equal }) {
      const page = await pageAt('page-select');
      const shown = (at) => at.evaluate(() => [document.querySelector('[data-testid="fruit"]').value, document.querySelector('[data-testid="last-action"]').textContent]);
      equal(await page.getByRole('combobox', { name: 'Fruit', exact: true }).getAttribute('data-testid'), 'fruit', 'the combobox named Fruit');
      equal(await page.getByRole('combobox', { name: 'Fruit', exact: true }).locator('option').evaluateAll((options) => options.map((option) => [option.textContent, option.disabled])), [['Pick a fruit', true], ['Apple', false], ['Banana', false], ['Blueberry', false], ['Cherry', false], ['Grape', true], ['Lemon', false], ['Mango', false], ['Orange', false]], 'the options of the select named Fruit');
      await focus(page, 'select-before');
      await key(page, 'Tab');
      await key(page, 'g');
      equal([await focusedId(page), ...(await shown(page))], ['fruit', '', ''], 'the focus, the value and the last action after Tab and g');
      await page.waitForTimeout(1500);
      await key(page, 'b');
      equal(await shown(page), ['banana', 'value:banana'], 'the value and the last action after b');
      const arrows = await pageAt('page-select');
      await arrows.locator('[data-testid="fruit"]').selectOption('cherry');
      await arrows.waitForTimeout(150);
      equal(await shown(arrows), ['cherry', 'value:cherry'], 'the value and the last action after choosing Cherry');
      await focus(arrows, 'fruit');
      await key(arrows, 'ArrowDown');
      equal(await shown(arrows), ['lemon', 'value:lemon'], 'the value and the last action after ArrowDown from Cherry, past Grape');
      await focus(page, 'select-after');
      await click(page, 'fruit-label');
      equal(await focusedId(page), 'fruit', 'the focus after a click on the label Fruit');
      const touch = await pageAt('page-select', { touch: true });
      await touch.locator('[data-testid="select-after"]').focus();
      await touch.locator('[data-testid="fruit-label"]').tap();
      await touch.waitForTimeout(150);
      equal(await focusedId(touch), 'fruit', 'the focus after a tap on the label Fruit');
      await touch.locator('[data-testid="fruit"]').selectOption('mango');
      await touch.waitForTimeout(150);
      equal(await touch.evaluate(() => [document.querySelector('[data-testid="fruit"]').value, document.querySelector('[data-testid="last-action"]').textContent]), ['mango', 'value:mango'], 'the value and the last action after choosing Mango');
    },
  },
  {
    name: 'WebKit: select closed moves on a second ArrowDown or a repeated letter without telling its caller, as WebKit 2388 sends no input or change for them',
    engine: 'webkit',
    async run({ pageAt, focus, key, equal }) {
      const shown = (at) => at.evaluate(() => [document.querySelector('[data-testid="fruit"]').value, document.querySelector('[data-testid="last-action"]').textContent]);
      const letters = await pageAt('page-select');
      await focus(letters, 'fruit');
      await key(letters, 'b');
      equal(await shown(letters), ['banana', 'value:banana'], 'the value and the last action after b');
      await key(letters, 'b');
      equal(await shown(letters), ['blueberry', 'value:banana'], 'the value and the last action after b again');
      const arrows = await pageAt('page-select');
      await focus(arrows, 'fruit');
      await key(arrows, 'ArrowDown');
      equal(await shown(arrows), ['apple', 'value:apple'], 'the value and the last action after ArrowDown');
      await key(arrows, 'ArrowDown');
      equal(await shown(arrows), ['banana', 'value:apple'], 'the value and the last action after a second ArrowDown');
    },
  },
  {
    name: 'WebKit: select disabled takes no focus from Tab or its label, and a select in a field is described by its hint and error',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, key, click, equal }) {
      const page = await pageAt('page-select-disabled');
      await focus(page, 'select-before');
      await key(page, 'Tab');
      equal(await focusedId(page), 'select-after', 'the focus after Tab from Before past the disabled select');
      await click(page, 'fruit-label');
      equal(await focusedId(page), 'select-after', 'the focus after a click on the disabled select\'s label');
      equal(await page.locator('[data-testid="fruit-label"]').getAttribute('tabindex'), null, 'the disabled select\'s label, which takes no focus');
      const field = await pageAt('page-select');
      await click(field, 'invite-continue');
      const role = field.getByRole('combobox', { name: 'Role', exact: true });
      equal([await role.getAttribute('aria-invalid'), await role.evaluate((el) => el.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent).join(' '))], ['true', 'Owners can manage members. Choose a role.'], 'the select named Role after Continue without a role');
      await role.selectOption('owner');
      await field.waitForTimeout(150);
      equal([await role.getAttribute('aria-invalid'), await role.getAttribute('aria-describedby')], ['false', 'invite-role-hint'], 'the select named Role after choosing Owner');
    },
  },
];
