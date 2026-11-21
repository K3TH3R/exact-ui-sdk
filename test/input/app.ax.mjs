const EXACT = { exact: true };
const pick = (element, keys) => element && Object.fromEntries(keys.map((key) => [key, key === 'states' ? element.states : element[key]]));

export default [
  {
    name: 'Input Clear is a button named by its label, with no findings while it, a server error and a field error show',
    async run({ ax, typeNamed, errorsContaining, tap, exposed, attribute, findings, equal }) {
      equal(await exposed('website-clear'), false, 'the clear button before any text');
      await typeNamed('textbox', 'Website', 'example.com', EXACT);
      equal(await errorsContaining('This email bounced.'), ['email-error'], 'the visible text This email bounced. after a fill of the textbox named Website');
      equal(pick(await ax('website-clear'), ['role', 'name']), { role: 'button', name: 'Clear website' }, 'the clear button');
      equal(await attribute('website-clear', 'type'), 'button', 'the clear button type');
      equal((await ax('email')).description, 'Use a work address. This email bounced.', 'the server error describing its field beside the clear button');
      await tap('submit');
      equal((await ax('identifier')).states.invalid, 'true', 'the field error showing');
      equal(await findings(), [], 'findings with the clear button and a field error showing');
    },
  },
  {
    name: 'Input, Input Clear and Label driven by role and name',
    async run({ rawType, focusNamed, pressText, press, typeNamed, keyNamed, named, text, value, focusedId, exposed, tap, equal }) {
      equal(await named('button', 'Clear website'), [], 'no button named Clear website at first');
      await typeNamed('textbox', 'Website', 'example.com', EXACT);
      equal(await named('button', 'Clear website'), ['website-clear'], 'the button named Clear website after a fill');
      await press('button', 'Clear website');
      equal([await value('website'), await focusedId(), await text('website-last'), await named('button', 'Clear website')], ['', 'website', 'clear', []], 'after a click on the button named Clear website');
      await focusNamed('textbox', 'Website', EXACT);
      await rawType('grace');
      equal([await value('website'), await text('website-last')], ['grace', 'input'], 'keystrokes into the textbox named Website');
      equal(await exposed('quantity'), false, 'the quantity input before it renders');
      await press('button', 'Show quantity');
      await pressText('Quantity');
      equal(await focusedId(), 'quantity', 'the textbox named Quantity after the button named Show quantity');
      equal(await named('textbox', 'Quantity'), ['quantity'], 'the textbox named Quantity');
    },
  },
  {
    name: 'Input on the form page keeps every keystroke of its controlled Username and reports the change',
    async run({ rawType, focusNamed, tap, keyNamed, one, value, lastAction, equal }) {
      await tap('page-form');
      await focusNamed('textbox', 'Username', EXACT);
      await rawType('grace');
      equal([await value(await one('textbox', 'Username', EXACT)), await lastAction()], ['grace', 'username:grace'], 'the textbox named Username and the last action after typing grace');
    },
  },
  {
    name: 'Input on the form page does not mark a short username invalid before a save',
    async run({ tap, typeNamed, one, value, attribute, equal }) {
      await tap('page-form');
      await typeNamed('textbox', 'Username', 'ad', EXACT);
      const username = () => one('textbox', 'Username', EXACT);
      equal([await value((await username())), await attribute((await username()), 'aria-invalid')], ['ad', 'false'], 'the textbox named Username after a fill of ad');
    },
  },
  {
    name: 'Input Clear on the form page shows only while the Website textbox holds text',
    async run({ tap, named, typeNamed, visible, equal }) {
      await tap('page-form');
      equal(await named('button', 'Clear website'), [], 'no button named Clear website at first');
      await typeNamed('textbox', 'Website', 'example.com', EXACT);
      const found = await named('button', 'Clear website');
      equal([found, await visible(found[0])], [['form-website-clear'], true], 'the button named Clear website after a fill, visible');
    },
  },
  {
    name: 'Input Clear on the form page empties the Website textbox, reports the clear and returns focus',
    async run({ tap, typeNamed, press, one, named, value, focusedId, lastAction, equal }) {
      await tap('page-form');
      await typeNamed('textbox', 'Website', 'example.com', EXACT);
      await press('button', 'Clear website');
      const website = () => one('textbox', 'Website', EXACT);
      equal([(await website()), await value((await website())), await focusedId(), await lastAction(), await named('button', 'Clear website')], ['form-website', '', 'form-website', 'website:', []], 'after a click on the button named Clear website');
    },
  },
];
