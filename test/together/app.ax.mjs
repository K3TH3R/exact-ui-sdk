const EXACT = { exact: true };

export default [
  {
    name: 'The fixture has no accessibility findings at rest, with a disabled code, or while typing a code',
    async run({ findings, tap, key, equal }) {
      equal(await findings(), [], 'findings at rest');
      await tap('otp-slot-0');
      await key('otp', '1');
      await key('otp', '2');
      await key('otp', '3');
      equal(await findings(), [], 'findings while typing');
    },
  },
  {
    name: 'Field and Button driven by role and name submit, stay pending, ignore presses and settle',
    async run({ rawType, rawKey, lastAction, press, typeNamed, keyNamed, focusNamed, named, keyFocused, text, value, focusedId, attribute, equal }) {
      await press('button', 'Sign in', EXACT);
      equal([await text('identifier-error'), await focusedId()], ['Enter your identifier.', 'identifier'], 'an empty submit by the button named Sign in');
      await typeNamed('textbox', 'Identifier', 'sam', EXACT);
      equal([await text('identifier-error'), await value('identifier')], ['', 'sam'], 'after a fill of the textbox named Identifier');
      await press('textbox', 'Identifier', EXACT);
      await rawKey('Backspace');
      await rawType('m');
      equal(await value('identifier'), 'sam', 'keystrokes into the textbox named Identifier');
      await press('button', 'Sign in', EXACT);
      equal([await lastAction(), await text('submissions'), await attribute('submit', 'aria-busy'), await attribute('submit', 'aria-disabled'), await focusedId()], ['publishing', '1', 'true', 'true', 'submit'], 'a click on the button named Sign in');
      await press('button', 'Sign in', EXACT);
      await keyNamed('textbox', 'Identifier', 'Enter', EXACT);
      equal([await text('activations'), await text('submissions')], ['2', '1'], 'a click and Enter in the field while pending');
      await press('button', 'Finish request', EXACT);
      equal([await lastAction(), await attribute('submit', 'aria-busy')], ['published', 'false'], 'after the request settles');
      await focusNamed('button', 'Sign in', EXACT);
      await keyFocused('submit', ' ');
      equal([await lastAction(), await text('submissions')], ['publishing', '2'], 'Space on the focused button named Sign in');
      await press('button', 'Fail request', EXACT);
      equal([await lastAction(), await attribute('submit', 'aria-busy')], ['publishing', 'false'], 'after the request fails');
      await focusNamed('button', 'Sign in', EXACT);
      await keyFocused('submit', 'Enter');
      equal([await lastAction(), await text('submissions')], ['publishing', '3'], 'Enter on the focused button named Sign in');
      equal(await named('button', 'Delete', EXACT), ['delete'], 'the button named Delete is the disabled one the mouse test presses');
    },
  },
  {
    name: 'Dialog opened from a menu item takes focus into its field, closes the menu, and returns focus to the menu trigger',
    async run({ tap, press, focusNamed, keyFocused, keyAtFocus, one, named, focusedId, exposed, evaluate, equal }) {
      await tap('page-dialog-patterns');
      await press('button', 'File', EXACT);
      await press('menuitem', 'Rename');
      equal([await one('dialog', 'Rename file'), await named('menu', 'File', EXACT), await one('textbox', 'Name'), await focusedId()], ['rename', [], 'rename-name', 'rename-name'], 'the dialog, the menu and the focus after a click on the item named Rename');
      equal([await exposed('patterns-file-trigger'), await evaluate(`document.querySelector('[data-testid="patterns-file-trigger"]').matches(':modal') || document.querySelector('dialog:modal')?.contains(document.querySelector('[data-testid="patterns-file-trigger"]'))`)], [false, false], 'the menu trigger hidden from the accessibility tree, outside the open modal dialog');
      await keyAtFocus('Escape');
      equal([await named('dialog', 'Rename file'), await focusedId()], [[], 'patterns-file-trigger'], 'the dialog and the focus after Escape');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('patterns-file-trigger', 'Enter');
      equal([await one('menuitem', 'Rename'), await focusedId()], ['patterns-rename-item', 'patterns-rename-item'], 'the item named Rename after Enter on the trigger');
      await keyAtFocus('Enter');
      equal([await one('textbox', 'Name'), await focusedId()], ['rename-name', 'rename-name'], 'the textbox named Name after Enter on the item');
      await keyAtFocus('Escape');
      equal([await named('dialog', 'Rename file'), await one('button', 'File', EXACT), await focusedId()], [[], 'patterns-file-trigger', 'patterns-file-trigger'], 'the dialog and the trigger named File after Escape');
      await focusNamed('button', 'Edit', EXACT);
      await keyFocused('patterns-edit-trigger', 'Enter');
      equal([await one('menuitem', 'Details'), await focusedId()], ['patterns-details-item', 'patterns-details-item'], 'the item named Details after Enter on the trigger named Edit');
      await keyAtFocus('Enter');
      equal(await one('dialog', 'File details'), 'details', 'the dialog named File details after Enter on the item');
      await keyAtFocus('Escape');
      equal([await named('dialog', 'File details'), await one('button', 'Edit', EXACT), await focusedId()], [[], 'patterns-edit-trigger', 'patterns-edit-trigger'], 'the dialog and the trigger named Edit after Escape');
    },
  },
  {
    name: 'Label of a Field and of an OTP Input moves focus on a touch, a mouse click or a script click with no pointer events, and not on a right click or a press that starts elsewhere',
    async run({ tap, focus, focusedId, mouseAt, boxOf, evaluate, equal }) {
      const away = async () => focus('before-labels');
      const click = (testId) => evaluate(`document.querySelector('[data-testid="${testId}"]').click()`);
      for (const [label, control] of [['identifier-label', 'identifier'], ['otp-label', 'otp']]) {
        await away();
        await tap(label);
        equal(await focusedId(), control, `the focus after a touch on ${label}`);
        await away();
        const box = await boxOf(label);
        await mouseAt(box.x + 2, box.y + box.height / 2);
        equal(await focusedId(), control, `the focus after a mouse click on ${label}`);
        await away();
        await click(label);
        equal(await focusedId(), control, `the focus after a script click on ${label}`);
        await away();
        await mouseAt(box.x + 2, box.y + box.height / 2, { button: 'right' });
        equal(await focusedId(), 'before-labels', `the focus after a right click on ${label}`);
        const from = await boxOf('before-labels');
        await mouseAt(from.x + from.width + 40, from.y + from.height / 2, { to: [box.x + 2, box.y + box.height / 2], steps: 4 });
        equal((await focusedId()) === control, false, `whether a press that starts beside Before and ends on ${label} focused its control`);
      }
    },
  },
  {
    name: 'Field, Button, Input, Label and OTP Input have no layout finding at the largest text size, an eight-slot code and a typed right-to-left code included',
    async run({ tap, key, largestText, equal }) {
      equal(await largestText('the first screen'), [], 'largest text size findings on the first screen');
      await tap('rtl-slot-0');
      for (const digit of ['1', '2', '3', '4']) await key('rtl', digit);
      equal(await largestText('the first screen after a right-to-left code'), [], 'largest text size findings after typing the right-to-left code');
    },
  },
  {
    name: 'The fixture raises no console or page error across every check',
    afterAll: true,
    async run({ tap, key, type, pageErrors, equal }) {
      await tap('open');
      await tap('review-confirm');
      await tap('otp-slot-0');
      for (const digit of ['1', '2', '3', '4', '5', '6']) await key('otp', digit);
      await type('website', 'example.com');
      await tap('website-clear');
      await tap('ask-first');
      await tap('queue-confirm');
      equal(await pageErrors(), [], 'console errors and page errors');
    },
  },
  {
    name: 'WebKit: Field and OTP Input labels move focus on a touch tap, a mouse click and a script click, and not on a right click or a press that starts elsewhere',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, tapOn, click, scriptClick, pressFromBeside, equal }) {
      const touch = await pageAt(null, { touch: true });
      const mouse = await pageAt(null);
      for (const [label, control] of [['identifier-label', 'identifier'], ['otp-label', 'otp']]) {
        await focus(touch, 'before-labels');
        await tapOn(touch, label);
        equal(await focusedId(touch), control, `the focus after a touch tap on ${label}`);
        await focus(mouse, 'before-labels');
        await click(mouse, label);
        equal(await focusedId(mouse), control, `the focus after a mouse click on ${label}`);
        await focus(mouse, 'before-labels');
        await scriptClick(mouse, label);
        equal(await focusedId(mouse), control, `the focus after a script click on ${label}`);
        await focus(mouse, 'before-labels');
        await click(mouse, label, { button: 'right' });
        equal(await focusedId(mouse), 'before-labels', `the focus after a right click on ${label}`);
        await pressFromBeside(mouse, 'before-labels', label);
        equal((await focusedId(mouse)) === control, false, `whether a press that starts beside Before and ends on ${label} focused its control`);
      }
    },
  },
];
