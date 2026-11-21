const EXACT = { exact: true };
const pick = (element, keys) => element && Object.fromEntries(keys.map((key) => [key, key === 'states' ? element.states : element[key]]));

export default [
  {
    name: 'Field names its input by the label and describes it by the hint, then the error until an edit clears it',
    async run({ ax, tap, type, attribute, equal, findings }) {
      equal(pick(await ax('identifier'), ['role', 'name', 'description']), { role: 'textbox', name: 'Identifier', description: 'Use your sign-in identifier.' }, 'identifier at rest');
      equal([await attribute('identifier-label', 'id'), await attribute('identifier', 'id'), await attribute('identifier', 'aria-labelledby')], ['identifier-label', 'identifier', 'identifier-label'], 'the label id, the control id and the control pointing at the label');
      equal(await attribute('identifier', 'aria-invalid'), 'false', 'aria-invalid at rest');
      await tap('submit');
      equal(pick(await ax('identifier'), ['name', 'description']), { name: 'Identifier', description: 'Use your sign-in identifier. Enter your identifier.' }, 'identifier with an error');
      equal(await attribute('identifier', 'aria-invalid'), 'true', 'aria-invalid with an error');
      equal(await attribute('identifier', 'aria-describedby'), 'identifier-hint identifier-error', 'aria-describedby with an error');
      equal(await findings(), [], 'findings with an error showing');
      await type('identifier', 'sam');
      equal(await attribute('identifier', 'aria-invalid'), 'false', 'aria-invalid once an edit clears the error');
      equal(await attribute('identifier', 'aria-describedby'), 'identifier-hint', 'aria-describedby once the error clears');
      equal((await ax('identifier')).description, 'Use your sign-in identifier.', 'the description once the error clears');
      equal(await attribute('identifier-error', 'aria-live'), 'polite', 'the error region');
    },
  },
  {
    name: 'Field with an error at first render is invalid and described by the error before any interaction',
    async run({ ax, attribute, byText, visible, equal }) {
      const bounced = await byText('This email bounced.');
      equal([bounced, await visible(bounced[0])], [['email-error'], true], 'the one text This email bounced., visible');
      equal(await attribute('email', 'aria-invalid'), 'true', 'aria-invalid at first render');
      equal(await attribute('email', 'aria-describedby'), 'email-hint email-error', 'aria-describedby at first render');
      equal(pick(await ax('email'), ['name', 'description']), { name: 'Email', description: 'Use a work address. This email bounced.' }, 'the field at first render');
      equal((await ax('email')).states.invalid, 'true', 'the invalid state at first render');
      equal(pick(await ax('email'), ['role', 'value']), { role: 'textbox', value: 'ada@example.com' }, 'the prefilled value');
      equal(pick(await ax('identifier'), ['role', 'name']), { role: 'textbox', name: 'Identifier' }, 'the empty textbox beside it');
      equal(pick(await ax('website'), ['role', 'name', 'value']), { role: 'textbox', name: 'Website', value: undefined }, 'the empty website textbox');
    },
  },
  {
    name: 'Field on the forms page names its Email textbox by its label and describes it by its hint, and a press on the label focuses it',
    async run({ pressText, tap, one, visible, ax, focusedId, equal }) {
      await tap('page-forms');
      const email = () => one('textbox', 'Email', EXACT);
      equal([(await email()), await visible((await email()))], ['forms-email', true], 'the one textbox named Email on the forms page, visible');
      equal((await ax((await email()))).description, 'We never share it.', 'the description of the textbox named Email');
      await pressText('Email');
      const pressed = () => one('textbox', 'Email', EXACT);
      equal([(await pressed()), await focusedId()], ['forms-email', 'forms-email'], 'the textbox named Email after a press on its label');
    },
  },
  {
    name: 'Field marked invalid on the forms page is invalid at once, with the only visible error on the page',
    async run({ tap, one, attribute, shownErrors, equal }) {
      await tap('page-forms-invalid');
      const email = () => one('textbox', 'Email', EXACT);
      equal([(await email()), await attribute((await email()), 'aria-invalid')], ['forms-email', 'true'], 'the textbox named exactly Email, invalid');
      equal(await shownErrors(), ['forms-email-error'], 'every visible error on the page');
    },
  },
  {
    name: 'Input on the form page names its Username textbox by its label and describes it by its hint, a press on the label focuses it, and the Email textbox holds its value',
    async run({ pressText, tap, one, ax, value, focusedId, equal }) {
      await tap('page-form');
      const username = () => one('textbox', 'Username', EXACT);
      equal([(await username()), (await ax((await username()))).description], ['username', 'Letters and numbers, at least 3.'], 'the textbox named Username and its description');
      const email = () => one('textbox', 'Email', EXACT);
      equal([(await email()), (await ax((await email()))).value, await value((await email()))], ['form-email', 'ada@example.com', 'ada@example.com'], 'the textbox named Email and its value');
      await pressText('Username');
      const pressed = () => one('textbox', 'Username', EXACT);
      equal([(await pressed()), await focusedId()], ['username', 'username'], 'the textbox named Username after a press on its label');
    },
  },
  {
    name: 'Form page exposes its Username, Email and Website textboxes',
    async run({ tap, one, ax, visible, equal }) {
      await tap('page-form');
      const username = () => one('textbox', 'Username', EXACT);
      equal([(await username()), await visible((await username()))], ['username', true], 'textbox Username, visible');
      const email = () => one('textbox', 'Email', EXACT);
      equal([(await email()), (await ax((await email()))).value], ['form-email', 'ada@example.com'], 'textbox Email with its value');
      equal(await one('textbox', 'Website', EXACT), 'form-website', 'textbox Website');
    },
  },
  {
    name: 'Field on the form page shows the server error for a taken username on that field',
    async run({ tap, typeNamed, value, press, one, errorsContaining, attribute, ax, equal }) {
      await tap('page-form');
      await typeNamed('textbox', 'Username', 'taken', EXACT);
      equal(await value(await one('textbox', 'Username', EXACT)), 'taken', 'the textbox named Username after a fill of taken');
      await press('button', 'Save');
      equal(await errorsContaining('That username is taken.'), ['username-error'], 'the visible error parts containing That username is taken.');
      const username = () => one('textbox', 'Username', EXACT);
      equal([await attribute((await username()), 'aria-invalid'), (await ax((await username()))).description], ['true', 'Letters and numbers, at least 3. That username is taken.'], 'the textbox named Username, invalid and described by the error');
    },
  },
  {
    name: 'Field on the form page drops the server error once its username changes, and the next save submits',
    async run({ tap, typeNamed, press, one, value, errorsContaining, attribute, statusText, equal }) {
      await tap('page-form');
      await typeNamed('textbox', 'Username', 'taken', EXACT);
      equal(await value(await one('textbox', 'Username', EXACT)), 'taken', 'the textbox named Username after a fill of taken');
      await press('button', 'Save');
      equal(await errorsContaining('That username is taken.'), ['username-error'], 'the visible error parts containing That username is taken. after the save');
      await typeNamed('textbox', 'Username', 'taken2', EXACT);
      equal(await errorsContaining('That username is taken.'), [], 'the visible error parts containing That username is taken. after a fill of taken2');
      equal(await attribute(await one('textbox', 'Username', EXACT), 'aria-invalid'), 'false', 'aria-invalid on the textbox named Username after the change');
      await press('button', 'Save');
      equal((await statusText('Submitted')).includes('username=taken2'), true, 'the status named Submitted after the next save');
    },
  },
  {
    name: 'Field and Input form kitchen-sink cards render, take text where editable, and raise no console or page error in their session',
    async run({ named, tap, cardsWithoutInput, count, namedIn, attribute, type, value, visible, ownErrors, equal }) {
      const cards = ['input-default', 'input-default-value', 'input-controlled', 'input-disabled', 'input-readonly', 'input-required', 'input-email', 'input-digits', 'input-controller', 'input-debug', 'input-bare', 'input-rtl', 'group-prefix', 'group-clear', 'group-clear-controlled', 'group-disabled', 'group-readonly', 'group-rtl', 'field-invalid'];
      await tap('page-form-kitchen-sink');
      equal([await count('[data-testid^="card-"]'), await cardsWithoutInput('card-')], [cards.length, []], 'the mounted variant cards, each with an input');
      equal((await named('textbox', '')).length, cards.length, 'the textboxes on the page');
      for (const id of cards) {
        const [field] = await namedIn(`card-${id}`, 'textbox', '');
        const editable = (await attribute(field, 'disabled')) === null && (await attribute(field, 'readonly')) === null;
        if (editable && (await attribute(field, 'type')) !== 'email') {
          await type(field, 'Ada');
          equal(await value(field), 'Ada', `${id}: its first textbox after a fill`);
        }
        equal(await visible(`card-${id}`), true, `${id} stays visible`);
      }
      equal(await ownErrors(), [], 'console errors and page errors in the session that used every card');
    },
  },
  {
    name: 'Form page takes Tab from Before to the Username textbox',
    async run({ tap, focusNamed, keyFocused, one, focusedId, equal }) {
      await tap('page-form');
      await focusNamed('button', 'Before');
      await keyFocused('form-before', 'Tab');
      equal([await one('textbox', 'Username', EXACT), await focusedId()], ['username', 'username'], 'the textbox named Username after Tab from Before');
    },
  },
  {
    name: 'Field on the form page with server errors shows This email bounced. inside the form named Sign up after a fill of Website',
    async run({ tap, typeNamed, one, textWithin, visible, equal }) {
      await tap('page-form-errors');
      await typeNamed('textbox', 'Website', 'example.com', EXACT);
      const form = () => one('form', 'Sign up');
      const found = await textWithin((await form()), 'This email bounced.');
      equal([(await form()), found, await visible(found[0])], ['signup', ['form-email-error'], true], 'the one text This email bounced. inside the form named Sign up, visible');
    },
  },
  {
    name: 'Field on the form page with server errors shows the Email error before any submit, invalid and described by it',
    async run({ tap, one, attribute, ax, textWithin, visible, equal }) {
      await tap('page-form-errors');
      const found = await textWithin(null, 'This email bounced.');
      equal([found, await visible(found[0])], [['form-email-error'], true], 'the one text This email bounced. on the page, visible');
      const email = () => one('textbox', 'Email', EXACT);
      equal([(await email()), await attribute((await email()), 'aria-invalid'), (await ax((await email()))).description], ['form-email', 'true', 'This email bounced.'], 'the textbox named Email, invalid and described by the error');
    },
  },
  {
    name: 'Largest text size: the form page has no layout finding',
    async run({ tap, press, largestText, equal }) {
      await tap('page-form');
      equal((await largestText('the form page')), [], 'largest text size findings on the form page');
    },
  },
];
