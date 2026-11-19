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
    name: 'Button clears busy and unavailable once the caller ends a failed request',
    async run({ type, key, tap, attribute, equal }) {
      await type('identifier', 'sam');
      await key('submit', 'Enter');
      equal(await attribute('submit', 'aria-busy'), 'true', 'aria-busy while pending');
      await tap('fail');
      equal(await attribute('submit', 'aria-busy'), 'false', 'aria-busy after the request fails');
      equal(await attribute('submit', 'aria-disabled'), 'false', 'aria-disabled after the request fails');
    },
  },
  {
    name: 'OTP Input is one textbox named by its label, with one-time-code hints and the slots hidden',
    async run({ ax, exposed, attribute, elements, count, equal }) {
      equal(pick(await ax('otp'), ['role', 'name', 'description']), { role: 'textbox', name: 'Verification code', description: 'Enter the 6-digit code we sent.' }, 'the code field');
      for (const testId of ['otp-slot-0', 'otp-char-0', 'otp-slot-5']) equal(await exposed(testId), false, `${testId} exposed`);
      for (let slot = 0; slot < 6; slot += 1) equal(await attribute(`otp-slot-${slot}`, 'aria-hidden'), 'true', `aria-hidden on slot ${slot}`);
      equal(await attribute('otp', 'autocomplete'), 'one-time-code', 'autocomplete');
      equal(await attribute('otp', 'inputmode'), 'numeric', 'inputmode for digits');
      equal(await attribute('otp', 'maxlength'), '6', 'maxlength');
      equal(await attribute('recovery', 'inputmode'), 'text', 'inputmode for alphanumeric');
      equal(await attribute('recovery', 'maxlength'), '8', 'maxlength of the recovery code');
      equal(pick(await ax('locked'), ['name', 'states']).states.disabled, true, 'the disabled code');
      equal((await elements()).filter((element) => element.role === 'textbox' && element.via === 'self' && /^otp(-|$)/.test(element.testId)).map((element) => element.testId), ['otp'], 'the one textbox of the code');
      equal(await count('[data-testid^="otp-slot-"]'), 6, 'the slots of a six-character code');
      equal(await count('[data-testid^="ks-length-4-slot-"]'), 4, 'the slots of a four-character code');
      equal([await attribute('recovery4', 'maxlength'), await attribute('recovery4', 'inputmode'), await attribute('recovery4', 'autocomplete')], ['4', 'text', 'one-time-code'], 'the attributes of a four-character letters-and-digits code');
    },
  },
  {
    name: 'OTP Input marks a refused code invalid and joins the error to its description, and keeps a complete wrong code while marking it invalid',
    async run({ ax, tap, key, attribute, equal }) {
      equal(await attribute('otp', 'aria-invalid'), 'false', 'aria-invalid at rest');
      equal(await attribute('otp', 'aria-describedby'), 'otp-hint', 'aria-describedby at rest');
      await tap('refuse-otp');
      equal(await attribute('otp', 'aria-invalid'), 'true', 'aria-invalid after a refusal');
      equal(await attribute('otp', 'aria-describedby'), 'otp-hint otp-error', 'aria-describedby after a refusal');
      equal((await ax('otp')).description, "Enter the 6-digit code we sent. That code didn't work. Enter the new code.", 'the description after a refusal');
      equal((await ax('otp')).states.invalid, 'true', 'the invalid state');
      equal(await attribute('ks-verify', 'aria-invalid'), 'false', 'aria-invalid before a wrong code');
      await tap('ks-verify-label');
      for (let digit = 0; digit < 6; digit += 1) await key('ks-verify', '1');
      equal(await attribute('ks-verify', 'aria-invalid'), 'true', 'aria-invalid on a complete wrong code');
      equal(pick(await ax('ks-verify'), ['name', 'value']), { name: 'ks-verify', value: '111111' }, 'the wrong code kept in the field');
    },
  },
  {
    name: 'Label on the label page names an input, a slider with its value, a radio group and its checked radio, a disabled radio group and an input rendered later',
    async run({ ax, pressText, press, named, tap, one, visible, focusedId, value, attribute, equal }) {
      await tap('page-label');
      equal(pick(await ax('label-email'), ['role', 'name']), { role: 'textbox', name: 'Email' }, 'the input');
      equal(await attribute('label-email-label', 'id'), 'label-email-label', 'the label id');
      await pressText('Email');
      const email = () => one('textbox', 'Email');
      equal([(await email()), await focusedId()], ['label-email', 'label-email'], 'the textbox named Email after a press on its label');
      equal(pick(await ax('volume'), ['role', 'name', 'value']), { role: 'slider', name: 'Volume', value: '40' }, 'the slider');
      await pressText('Volume');
      const slider = () => one('slider', 'Volume');
      equal([(await slider()), await focusedId()], ['volume', 'volume'], 'the slider named Volume after a press on its label');
      equal([(await ax((await slider()))).value, await value((await slider()))], ['40', '40'], 'the slider value after the press on its label');
      equal(pick(await ax('plan-group'), ['role', 'name']), { role: 'radiogroup', name: 'Plan' }, 'the radio group');
      const plan = () => one('radiogroup', 'Plan');
      equal([(await plan()), await visible((await plan()))], ['plan-group', true], 'the one radio group named Plan, visible');
      await pressText('Plan');
      const pro = () => one('radio', 'Pro');
      equal([(await pro()), await focusedId()], ['plan-pro', 'plan-pro'], 'the radio named Pro after a press on the Plan label');
      equal(pick(await ax('region-group'), ['role', 'name']), { role: 'radiogroup', name: 'Region' }, 'the disabled radio group');
      const region = () => one('radiogroup', 'Region');
      equal([(await region()), await visible((await region()))], ['region-group', true], 'the one radio group named Region, visible');
      await pressText('Region');
      const east = () => one('radio', 'East');
      equal([(await east()), await focusedId()], ['region-east', 'plan-pro'], 'the radio named East after a press on the Region label, with focus left where it was');
      equal((await ax('region-east')).states.disabled, true, 'the disabled group\'s radio');
      equal(pick(await ax('plan-pro'), ['role', 'name']), { role: 'radio', name: 'Pro' }, 'the checked radio');
      equal(await named('textbox', 'Quantity'), [], 'no textbox named Quantity before the button named Show quantity');
      await press('button', 'Show quantity');
      await pressText('Quantity');
      const quantity = () => one('textbox', 'Quantity');
      equal([(await quantity()), await focusedId()], ['quantity', 'quantity'], 'the textbox named Quantity after the button named Show quantity and a press on its label');
    },
  },
  {
    name: 'Label text is not selected by a double click',
    async run({ tap, doubleClickText, selection, equal }) {
      await tap('page-label');
      await doubleClickText('Plan');
      equal(await selection(), '', 'the selection after a double click on the label');
    },
  },
  {
    name: 'Button exposes pending as busy and unavailable while keeping its native enabled state, and clears both when the request settles',
    async run({ ax, type, key, tap, attribute, equal }) {
      equal(pick(await ax('submit'), ['role', 'name']), { role: 'button', name: 'Sign in' }, 'the button');
      equal(pick(await ax('delete'), ['role', 'name']), { role: 'button', name: 'Delete' }, 'the disabled button');
      equal(await attribute('submit', 'aria-busy'), 'false', 'aria-busy at rest');
      equal(await attribute('submit', 'aria-disabled'), 'false', 'aria-disabled at rest');
      await type('identifier', 'sam');
      await key('submit', 'Enter');
      equal(await attribute('submit', 'aria-busy'), 'true', 'aria-busy while pending');
      equal(await attribute('submit', 'aria-disabled'), 'true', 'aria-disabled while pending');
      equal(await attribute('submit', 'disabled'), null, 'native disabled while pending');
      equal((await ax('delete')).states.disabled, true, 'the disabled button state');
      await tap('finish');
      equal(await attribute('submit', 'aria-busy'), 'false', 'aria-busy once the request settles');
      equal(await attribute('submit', 'aria-disabled'), 'false', 'aria-disabled once the request settles');
      equal(await attribute('delete', 'aria-disabled'), 'true', 'aria-disabled of the disabled button once the request settles');
      await tap('submit');
      equal(await attribute('submit', 'aria-busy'), 'true', 'aria-busy when pressed again after settling');
    },
  },
  {
    name: 'Alert Dialog named Delete project? is a modal alertdialog named by its heading, described by its message, with its actions in order',
    async run({ ax, one, press, text, attribute, equal, findings, elements }) {
      const trigger = () => one('button', 'Delete project');
      equal([(await trigger()), pick(await ax((await trigger())), ['role', 'name'])], ['open-project', { role: 'button', name: 'Delete project' }], 'the trigger');
      await press('button', 'Delete project');
      const id = () => one('alertdialog', 'Delete project?');
      const dialog = await ax((await id()));
      equal([(await id()), pick(dialog, ['role', 'name', 'description'])], ['project', { role: 'alertdialog', name: 'Delete project?', description: 'This permanently deletes the project and its files.' }], 'the alert dialog');
      equal(dialog.states.modal, true, 'modal');
      equal(await attribute((await id()), 'role'), 'alertdialog', 'the role attribute');
      equal(await attribute((await id()), 'aria-modal'), 'true', 'aria-modal');
      equal([(await ax('project-description')).role, await text('project-description')], ['paragraph', 'This permanently deletes the project and its files.'], 'the message role');
      equal(pick(await ax('project-title'), ['role', 'name']), { role: 'heading', name: 'Delete project?' }, 'the title');
      equal((await ax('project-title')).states.level, 2, 'the title level');
      equal([await one('button', 'Cancel'), pick(await ax('project-cancel'), ['role', 'name'])], ['project-cancel', { role: 'button', name: 'Cancel' }], 'the cancel action');
      equal([await one('button', 'Delete', EXACT), pick(await ax('project-confirm'), ['role', 'name'])], ['project-confirm', { role: 'button', name: 'Delete' }], 'the confirm action');
      const all = await elements();
      const own = (testId) => all.find((element) => element.testId === testId && element.via === 'self');
      const inside = (element) => {
        for (let at = element; at; at = all.find((other) => other.i === at.parent)) if (at.i === dialog.i) return true;
        return false;
      };
      const parts = ['project-title', 'project-description', 'project-cancel', 'project-confirm'].map(own);
      equal(parts.map((part) => Boolean(part) && inside(part)), [true, true, true, true], 'the parts inside the alert dialog');
      equal(parts.every(Boolean) && parts.map((part) => part.i).every((index, k, list) => k === 0 || list[k - 1] < index), true, 'the parts in order: heading, message, cancel, confirm');
      equal(await findings(), [], 'findings while open');
    },
  },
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
    name: 'Alert Dialog leaves the accessibility tree and the page once Escape, Cancel or its action closes it, and the modal under it stays',
    async run({ ax, tap, keyFocused, exposed, visible, equal }) {
      const shown = async (testId) => [await exposed(testId), await visible(testId)];
      equal(await shown('review'), [false, false], 'the alert dialog before it opens');
      await tap('open');
      equal(await shown('review'), [true, true], 'the alert dialog once opened');
      await keyFocused('review-cancel', 'Escape');
      equal(await shown('review'), [false, false], 'the alert dialog after Escape');
      await tap('open');
      await tap('review-cancel');
      equal(await shown('review'), [false, false], 'the alert dialog after Cancel');
      await tap('open');
      await tap('review-confirm');
      equal(await shown('review'), [false, false], 'the alert dialog after its action');
      await tap('open-settings');
      await tap('open-nested');
      equal([...(await shown('nested')), ...(await shown('settings'))], [true, true, false, true], 'the nested alert dialog once opened, over the modal under it, which stays visible while the open one hides it from the tree');
      equal([pick(await ax('nested-cancel'), ['role', 'name']), pick(await ax('nested-confirm'), ['role', 'name'])], [{ role: 'button', name: 'Keep' }, { role: 'button', name: 'Delete' }], 'the nested alert dialog actions');
      await tap('nested-confirm');
      equal([...(await shown('nested')), ...(await shown('settings'))], [false, false, true, true], 'the nested alert dialog and the modal under it after its action');
    },
  },
  {
    name: 'OTP Input kitchen-sink controlled variant keeps the native caret where a character was deleted or typed',
    async run({ focusCardInput, cardInput, keyIn, range, equal }) {
      const card = 'card-ks-controlled';
      await focusCardInput(card);
      for (const key of ['4', '8', '2', '9', 'ArrowLeft', 'ArrowLeft', 'Backspace']) await keyIn(card, key);
      equal((await cardInput(card))?.value, '489', 'the controlled variant after Backspace');
      equal((await range('ks-controlled')).slice(0, 2), [2, 2], 'the caret after Backspace');
      await keyIn(card, '7');
      equal((await cardInput(card))?.value, '4879', 'the controlled variant after typing 7');
      equal((await range('ks-controlled')).slice(0, 2), [3, 4], 'the selection after typing');
    },
  },
  {
    name: 'OTP Input selects a slot wherever the browser collapses the native selection, with the direction upstream gives it',
    async run({ tap, key, range, select, equal }) {
      await tap('otp-slot-0');
      for (const digit of ['1', '2', '3']) await key('otp', digit);
      await select('otp', 3, 3);
      equal((await range('otp')).slice(0, 2), [3, 3], 'a caret after a three-character code');
      await select('otp', 0, 0);
      equal((await range('otp')).slice(0, 2), [0, 1], 'a caret at 0 of a three-character code');
      await select('otp', 3, 3);
      await key('otp', '4');
      await select('otp', 1, 2);
      await select('otp', 2, 2);
      equal(await range('otp'), [2, 3, 'forward'], 'a caret after a selected slot');
      await select('otp', 4, 4);
      equal((await range('otp')).slice(0, 2), [4, 4], 'a caret after a partial code');
      await select('otp', 3, 3);
      equal((await range('otp')).slice(0, 2), [3, 4], 'a caret one before the empty end slot');
      await select('otp', 4, 4);
      await key('otp', '5');
      await key('otp', '6');
      await select('otp', 6, 6);
      equal(await range('otp'), [5, 6, 'backward'], 'a caret at the end of a full code');
      await select('otp', 3, 4);
      await select('otp', 3, 3);
      equal(await range('otp'), [2, 3, 'backward'], 'a caret collapsed to the start of a selected slot');
      await select('otp', 0, 6);
      equal(await range('otp'), [0, 6, 'forward'], 'a real selection');
    },
  },
  {
    name: 'OTP Input draws no active slot without focus',
    async run({ tap, key, count, equal }) {
      equal(await count('[data-testid^="otp-active-"]'), 0, 'active slots at rest');
      equal(await count('[data-testid^="pair-active-"]'), 0, 'active slots of a two-character code at rest');
      await tap('otp-slot-0');
      await key('otp', '1');
      await key('otp', '2');
      equal(await count('[data-testid^="otp-active-"]'), 1, 'active slots while typing');
      await key('otp', 'Tab');
      equal(await count('[data-testid^="otp-active-"]'), 0, 'active slots after a blur');
    },
  },
  {
    name: 'Alert Dialog driven by role and name opens on Cancel, answers each button and Escape, and returns focus',
    async run({ press, focusNamed, keyFocused, exposed, visible, text, focusedId, equal }) {
      const shown = async (testId) => [await exposed(testId), await visible(testId)];
      await press('button', 'Review');
      equal([...(await shown('review')), await focusedId()], [true, true, 'review-cancel'], 'opened by the trigger named Review');
      await press('button', 'Continue');
      equal([...(await shown('review')), await text('dialog-last'), await focusedId()], [false, false, 'confirmed', 'open'], 'after the button named Continue');
      await press('button', 'Review');
      equal(await shown('review'), [true, true], 'opened a second time by the trigger named Review');
      await press('button', 'Cancel');
      equal([...(await shown('review')), await text('dialog-last'), await focusedId()], [false, false, 'declined', 'open'], 'after the button named Cancel');
      await press('button', 'Review');
      equal(await shown('review'), [true, true], 'opened a third time by the trigger named Review');
      await keyFocused('review-cancel', 'Escape');
      equal([...(await shown('review')), await text('cancels'), await focusedId()], [false, false, '2', 'open'], 'after Escape');
      await focusNamed('button', 'Review');
      await keyFocused('open', 'Enter');
      equal(await focusedId(), 'review-cancel', 'Enter on the focused trigger named Review');
      await keyFocused('review-cancel', 'Tab');
      equal(await focusedId(), 'review-confirm', 'Tab to the button named Continue');
      await keyFocused('review-confirm', 'Shift+Tab');
      equal(await focusedId(), 'review-cancel', 'Shift+Tab to the button named Cancel');
      await keyFocused('review-cancel', 'Enter');
      equal([...(await shown('review')), await text('cancels'), await focusedId()], [false, false, '3', 'open'], 'Enter on the button named Cancel');
      await press('button', 'Settings');
      await press('button', 'Delete account');
      equal([...(await shown('nested')), ...(await shown('settings')), await focusedId()], [true, true, false, true, 'nested-cancel'], 'the nested question opened by the button named Delete account, over the visible modal it hides from the tree');
      await press('button', 'Delete');
      equal([...(await shown('nested')), ...(await shown('settings')), await text('confirmations'), await focusedId()], [false, false, true, true, '2', 'open-nested'], 'after the nested button named Delete');
      await press('button', 'Ask after blur');
      equal(await focusedId(), 'nested-cancel', 'the nested question asked with nothing focused');
      await press('button', 'Delete');
      equal([...(await shown('settings')), await text('confirmations')], [true, true, '3'], 'after the button named Delete over a blurred dialog');
      await press('button', 'Done');
      await press('button', 'Open both dialogs');
      equal(await focusedId(), 'nested-cancel', 'the nested question opened with the dialog under it');
      await press('button', 'Delete');
      equal([...(await shown('settings')), await text('confirmations')], [true, true, '4'], 'after the button named Delete over a dialog opened with it');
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
    name: 'OTP Input pastes over the native selection even before selectionchange reports it, as upstream computes it, with no write when nothing changes',
    async run({ tap, key, keyFocused, select, pasteAt, insertText, compose, value, text, range, lastAction, equal }) {
      await tap('otp-slot-0');
      for (const digit of ['1', '2', '3', '4', '5', '6']) await key('otp', digit);
      await pasteAt('otp', 1, 2, '9');
      equal([await value('otp'), await text('otp-slots'), await text('code')], ['193456', '193456', '193456'], 'a paste of 9 over the second character');
      equal((await range('otp')).slice(0, 2), [5, 6], 'the selection after that paste');
      await pasteAt('otp', 0, 6, '123456');
      await pasteAt('otp', 2, 3, '9');
      equal([await value('otp'), await text('otp-slots'), await text('code')], ['129456', '129456', '129456'], 'a paste of 9 over the third character of 123456');
      await pasteAt('otp', 1, 2, '7-8');
      equal([await value('otp'), await text('otp-slots'), await text('code')], ['178945', '178945', '178945'], 'a paste of 7-8 over the second character, cleaned and cut to the length');
      const upstreamInsert = (value, start, end, code, size) => (code.length >= size ? code.slice(0, size) : (value.slice(0, start) + code + value.slice(end)).slice(0, size));
      const cases = [['123456', 1, 2, '23456'], ['123456', 4, 5, '56'], ['123456', 2, 4, '3456'], ['123456', 1, 2, '123456'], ['123456', 1, 2, '2'], ['123456', 1, 2, '98'], ['123456', 0, 1, '12345'], ['123', 3, 3, '45'], ['1234', 1, 3, '2']];
      for (const [base, start, end, pasted] of cases) {
        for (const direction of start === end ? ['forward'] : ['forward', 'backward']) {
          await pasteAt('otp', 0, (await value('otp')).length, base);
          await select('otp', start, end, direction);
          const before = [await value('otp'), await range('otp'), Number(await text('completions'))];
          const inputs = await pasteAt('otp', start, end, pasted, { keep: true });
          const next = upstreamInsert(base, start, end, pasted, 6);
          const selection = next === base ? [start, end, direction] : next.length >= 6 ? [5, 6] : [next.length, next.length];
          const after = await range('otp');
          equal([before, await value('otp'), next === base ? after : after.slice(0, 2), inputs, Number(await text('completions')) - before[2]], [[base, [start, end, direction], before[2]], next, selection, [], next !== base && next.length === 6 ? 1 : 0], `a paste of ${pasted} over a ${direction} ${start} to ${end} of ${base}, as upstream computes it`);
        }
      }
      await tap('refuse-otp');
      await compose('に');
      const composed = await pasteAt('otp', 1, 1, '2', { keep: true });
      equal([await text('code'), await text('otp-calls'), await lastAction(), composed], ['2', 'change 2', 'code: 2', []], 'a paste of 2 at the caret after composing に in the empty code');
      await insertText('に');
      equal([await value('otp'), await text('otp-slots'), await text('code')], ['2', '2', '2'], 'the code once the composition ends');
      await pasteAt('otp', 0, 6, '678432');
      await pasteAt('otp', 1, 2, '9', { cancel: 'stop' });
      equal([await value('otp'), await text('code')], ['678432', '678432'], 'a paste of 9 over the second character that a listener before the field cancels and stops');
      await keyFocused('otp', '2');
      equal([await value('otp'), await text('otp-slots'), await text('code')], ['628432', '628432', '628432'], 'typing 2 over the second character after the stopped paste');
      await pasteAt('otp', 0, 6, '678432');
      await select('otp', 1, 2);
      await insertText('9');
      const control = [await value('otp'), await range('otp')];
      equal(control, ['698432', [2, 3, 'forward']], 'inserting 9 as text over the second character, with no paste before it');
      for (const cancel of ['stop', 'prevent']) {
        await pasteAt('otp', 0, 6, '678432');
        await pasteAt('otp', 1, 2, '9', { cancel });
        equal(await value('otp'), '678432', `a paste of 9 that a listener before the field cancels (${cancel})`);
        await insertText('9');
        equal([await value('otp'), await range('otp')], control, `inserting 9 as text over the second character after that cancelled paste (${cancel})`);
      }
      await pasteAt('otp', 0, 6, '678432');
      await select('otp', 1, 2);
      let completions = Number(await text('completions'));
      let inputs = await pasteAt('otp', 1, 2, '123-456', { cancel: 'prevent', keep: true });
      equal([await value('otp'), (await range('otp')).slice(0, 2), Number(await text('completions')) - completions, inputs], ['123456', [5, 6], 1, []], 'a whole code pasted over the second character after an earlier listener cancels the paste and lets it reach the field');
      await pasteAt('otp', 0, 6, '678432');
      await select('otp', 1, 2);
      completions = Number(await text('completions'));
      await pasteAt('otp', 1, 2, '123-456', { keep: true, followAnyway: true });
      equal([await value('otp'), Number(await text('completions')) - completions], ['123456', 1], 'a whole code pasted at the paste event, then a synthetic insertFromPaste of the same text, which no browser sends after a cancelled paste: it leaves the code as it is');
      await tap('refuse-otp');
      completions = Number(await text('completions'));
      inputs = await pasteAt('otp', 0, 0, '12', { cancel: 'prevent', keep: true });
      equal([await value('otp'), (await range('otp')).slice(0, 2), Number(await text('completions')) - completions, inputs], ['12', [2, 2], 0, []], 'a partial code pasted into the empty code after an earlier listener cancels the paste and lets it reach the field');
      await tap('refuse-otp');
      await pasteAt('otp', 0, 0, '12', { keep: true, followAnyway: true });
      equal([await value('otp'), await text('code')], ['1212', '1212'], 'a partial code pasted into the empty code at the paste event, then a synthetic insertFromPaste of the same text, which no browser sends after a cancelled paste: the field takes it as a second paste');
      await pasteAt('otp', 0, 6, '123456');
      await select('otp', 1, 2);
      completions = Number(await text('completions'));
      await pasteAt('otp', 1, 2, '9', { cancel: 'stopOnly', keep: true });
      equal([await value('otp'), Number(await text('completions')) - completions], ['193456', 1], 'a paste of 9 over the second character after a whole-code paste, its paste event stopped before the field but not cancelled');
      await pasteAt('otp', 0, 6, '123456');
      await tap('clear-on-complete');
      await select('otp', 1, 2);
      completions = Number(await text('completions'));
      await pasteAt('otp', 1, 2, '987', { keep: true });
      equal([Number(await text('completions')) - completions, await text('completed'), await text('code')], [1, '198734', ''], 'a paste of 987 over the second character of 123456 for a caller that clears a complete code');
    },
  },
  {
    name: 'OTP Input kitchen-sink variants each take the code upstream types, in one session that raises no console or page error',
    async run({ text, blur, keyIn, visible, cardInput, focusCardInput, cardSlots, cardsWithoutInput, pressIn, ownErrors, equal }) {
      const variants = [
        ['ks-length-4', '1234', '1234'],
        ['ks-length-6', '123456', '123456'],
        ['ks-length-8', '12345678', '12345678'],
        ['ks-length-overflow', '123456', '1236'],
        ['ks-pattern-digits', '12ab34cd56', '123456'],
        ['ks-pattern-letters', 'ab12cdef', 'abcdef'],
        ['ks-pattern-alphanumeric', 'a1-b2_c3', 'a1b2c3'],
        ['ks-input-mode-text', '123456', '123456'],
        ['ks-input-mode-tel', '123456', '123456'],
        ['ks-groups-3-3', '123456', '123456'],
        ['ks-groups-2-2-2', '123456', '123456'],
        ['ks-groups-singles', '1234', '1234'],
        ['ks-default-value', '3456', '123456'],
        ['ks-default-value-invalid', '', '12'],
        ['ks-controlled', '123456', '123456'],
        ['ks-controlled-uppercase', 'abc123', 'ABC123'],
        ['ks-controller', '123456', '123456'],
        ['ks-verify', '111111', '111111'],
        ['ks-disabled', '3456', '12'],
        ['ks-fieldset', '3456', '12'],
        ['ks-invalid', '3456', '123456'],
        ['ks-form-required', '123456', '123456'],
        ['ks-form-default', '', '4242'],
        ['ks-align-left', '123456', '123456'],
        ['ks-align-center', '123456', '123456'],
        ['ks-align-right', '123456', '123456'],
        ['ks-rtl', '123456', '123456'],
        ['ks-masked', '1234', '1234'],
        ['ks-debug', '1234', '1234'],
      ];
      const card = (id) => `card-${id}`;
      equal(await visible(card('ks-length-4')), true, 'the first variant card');
      equal(await cardsWithoutInput('card-'), [], 'variant cards without an input');
      for (const [id, typed, expected] of variants) {
        await blur();
        if (typed && (await cardInput(card(id)))?.disabled === false) {
          await focusCardInput(card(id));
          const focused = await cardInput(card(id));
          equal([focused.focused, focused.testId], [true, id], `${id}: the input in its card has focus`);
          for (const character of typed) await keyIn(card(id), character);
        }
        equal((await cardInput(card(id)))?.value, expected, `${id} holds its code`);
        equal(await cardSlots(card(id), id), expected, `${id} draws its code`);
      }
      equal(await text('ks-length-6-log'), 'complete "123456"', 'the completion of length-6');
      equal((await cardInput(card('ks-verify')))?.invalid, 'true', 'the verify variant after the wrong code');
      await pressIn(card('ks-controlled'), 'button', 'clear');
      equal([(await cardInput(card('ks-controlled')))?.value, await cardSlots(card('ks-controlled'), 'ks-controlled')], ['', ''], 'the controlled variant after its clear button');
      await pressIn(card('ks-controlled'), 'button', 'set 123456');
      equal([(await cardInput(card('ks-controlled')))?.value, await cardSlots(card('ks-controlled'), 'ks-controlled')], ['123456', '123456'], 'the controlled variant after its set 123456 button');
      await blur();
      await focusCardInput(card('ks-form-default'));
      await keyIn(card('ks-form-default'), 'Backspace');
      equal((await cardInput(card('ks-form-default')))?.value, '424', 'form-default after Backspace');
      equal(await ownErrors(), [], 'console errors and page errors in the session that typed into every variant');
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
    name: 'Button named Save runs its handler on a click',
    async run({ lastAction, press, text, equal }) {
      equal(await lastAction(), '', 'the last action at first');
      await press('button', 'Save', EXACT);
      equal(await lastAction(), 'save', 'the last action after a click on the button named Save');
    },
  },
  {
    name: 'Button named Save runs its handler on Space while focused',
    async run({ lastAction, focusNamed, keyFocused, text, equal }) {
      equal(await lastAction(), '', 'the last action at first');
      await focusNamed('button', 'Save', EXACT);
      await keyFocused('save', ' ');
      equal(await lastAction(), 'save', 'the last action after Space on the focused button named Save');
    },
  },
  {
    name: 'Button named Save runs its handler on Enter while focused',
    async run({ lastAction, focusNamed, keyFocused, text, equal }) {
      equal(await lastAction(), '', 'the last action at first');
      await focusNamed('button', 'Save', EXACT);
      await keyFocused('save', 'Enter');
      equal(await lastAction(), 'save', 'the last action after Enter on the focused button named Save');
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
    name: 'Alert Dialog named Delete project? opens with focus on its least destructive action',
    async run({ press, one, visible, focusedId, equal }) {
      await press('button', 'Delete project');
      const alert = () => one('alertdialog', 'Delete project?');
      equal([(await alert()), await visible((await alert()))], ['project', true], 'the alert dialog named Delete project?, visible');
      equal([await one('button', 'Cancel'), await focusedId()], ['project-cancel', 'project-cancel'], 'the button named Cancel, focused');
    },
  },
  {
    name: 'Alert Dialog named Delete project? is described by its message',
    async run({ press, one, ax, equal }) {
      await press('button', 'Delete project');
      equal((await ax(await one('alertdialog', 'Delete project?'))).description, 'This permanently deletes the project and its files.', 'the description of the alert dialog named Delete project?');
    },
  },
  {
    name: 'Alert Dialog named Delete project? stays open after a press outside it',
    async run({ press, one, visible, mouseClickAt, wait, equal }) {
      await press('button', 'Delete project');
      const alert = () => one('alertdialog', 'Delete project?');
      equal(await visible((await alert())), true, 'the alert dialog named Delete project? once opened');
      await mouseClickAt(5, 5);
      await wait(100);
      equal([await one('alertdialog', 'Delete project?'), await visible((await alert()))], ['project', true], 'the alert dialog named Delete project? after a press at 5, 5');
    },
  },
  {
    name: 'Alert Dialog named Delete project? closes on Escape and returns focus to its trigger',
    async run({ focusNamed, keyFocused, one, named, visible, focusedId, equal }) {
      await focusNamed('button', 'Delete project');
      await keyFocused('open-project', 'Enter');
      equal([await one('button', 'Cancel'), await focusedId()], ['project-cancel', 'project-cancel'], 'the button named Cancel after Enter on the trigger');
      await keyFocused('project-cancel', 'Escape');
      equal([await named('alertdialog', 'Delete project?'), await visible('project')], [[], false], 'the alert dialog named Delete project? after Escape');
      equal([await one('button', 'Delete project'), await focusedId()], ['open-project', 'open-project'], 'the trigger named Delete project after Escape');
    },
  },
  {
    name: 'Alert Dialog named Delete project? cycles Tab between its actions',
    async run({ press, keyFocused, one, focusedId, equal }) {
      await press('button', 'Delete project');
      equal([await one('button', 'Cancel'), await focusedId()], ['project-cancel', 'project-cancel'], 'the button named Cancel once opened');
      await keyFocused('project-cancel', 'Tab');
      equal([await one('button', 'Delete', EXACT), await focusedId()], ['project-confirm', 'project-confirm'], 'the button named exactly Delete after Tab');
      await keyFocused('project-confirm', 'Tab');
      equal([await one('button', 'Cancel'), await focusedId()], ['project-cancel', 'project-cancel'], 'the button named Cancel after another Tab');
    },
  },
  {
    name: 'Alert Dialog named Delete project? reports its action and closes',
    async run({ press, one, named, visible, lastAction, focusedId, equal }) {
      await press('button', 'Delete project');
      await press('button', 'Delete', EXACT);
      equal([await named('alertdialog', 'Delete project?'), await visible('project')], [[], false], 'the alert dialog named Delete project? after the button named exactly Delete');
      equal(await lastAction(), 'delete', 'the last action after the button named exactly Delete');
      equal([await one('button', 'Delete project'), await focusedId()], ['open-project', 'open-project'], 'the trigger named Delete project after the action');
    },
  },
  {
    name: 'Alert Dialog named Delete project? used from the keyboard moves focus through its actions and back to its trigger',
    async run({ focusNamed, keyFocused, one, focusedId, equal }) {
      await focusNamed('button', 'Delete project');
      await keyFocused('open-project', 'Enter');
      equal([await one('button', 'Cancel'), await focusedId()], ['project-cancel', 'project-cancel'], 'the button named Cancel after Enter on the trigger');
      await keyFocused('project-cancel', 'Tab');
      equal([await one('button', 'Delete', EXACT), await focusedId()], ['project-confirm', 'project-confirm'], 'the button named exactly Delete after Tab');
      await keyFocused('project-confirm', 'Shift+Tab');
      equal([await one('button', 'Cancel'), await focusedId()], ['project-cancel', 'project-cancel'], 'the button named Cancel after Shift+Tab');
      await keyFocused('project-cancel', 'Enter');
      equal([await one('button', 'Delete project'), await focusedId()], ['open-project', 'open-project'], 'the trigger named Delete project after Enter on Cancel');
    },
  },
  {
    name: 'Button named Publish stays busy and keeps focus while pending, until Finish publishing settles it',
    async run({ focusNamed, keyFocused, press, one, attribute, lastAction, focusedId, equal }) {
      await focusNamed('button', 'Publish', EXACT);
      await keyFocused('publish', 'Enter');
      equal(await lastAction(), 'publishing', 'the last action after Enter on the focused button named Publish');
      const publish = () => one('button', 'Publish', EXACT);
      equal([(await publish()), await attribute((await publish()), 'aria-busy'), await focusedId()], ['publish', 'true', 'publish'], 'the button named Publish while pending, busy and focused');
      equal([await one('button', 'Finish publishing', EXACT), await one('button', 'Finish publishing')], ['finish-publishing', 'finish-publishing'], 'the button named Finish publishing, exactly and as a substring');
      await press('button', 'Finish publishing', EXACT);
      equal([await attribute((await publish()), 'aria-busy'), await lastAction()], ['false', 'published'], 'the button named Publish after Finish publishing');
    },
  },
  {
    name: 'Button named Publish says it is unavailable while pending and keeps focus',
    async run({ focusNamed, keyFocused, press, one, attribute, focusedId, equal }) {
      const publish = () => one('button', 'Publish', EXACT);
      equal(await attribute((await publish()), 'aria-disabled'), 'false', 'aria-disabled on the button named Publish at rest');
      await focusNamed('button', 'Publish', EXACT);
      await keyFocused('publish', 'Enter');
      equal([await attribute((await publish()), 'aria-disabled'), await attribute((await publish()), 'disabled'), await focusedId()], ['true', null, 'publish'], 'the button named Publish while pending');
      await press('button', 'Finish publishing', EXACT);
      equal(await attribute((await publish()), 'aria-disabled'), 'false', 'aria-disabled on the button named Publish after Finish publishing');
    },
  },
  {
    name: 'Button named Publish ends pending when Fail publishing rejects it',
    async run({ press, one, attribute, lastAction, equal }) {
      await press('button', 'Publish', EXACT);
      equal([await one('button', 'Fail publishing', EXACT), await one('button', 'Fail publishing')], ['fail-publishing', 'fail-publishing'], 'the button named Fail publishing, exactly and as a substring');
      await press('button', 'Fail publishing', EXACT);
      equal([await attribute(await one('button', 'Publish', EXACT), 'aria-busy'), await lastAction()], ['false', 'publishing'], 'the button named Publish after Fail publishing');
    },
  },
  {
    name: 'Button named Publish ignores presses while pending',
    async run({ press, focusNamed, keyFocused, one, attribute, lastAction, equal }) {
      const publish = () => one('button', 'Publish', EXACT);
      await press('button', 'Publish', EXACT);
      equal(await attribute((await publish()), 'aria-busy'), 'true', 'the button named Publish after a click');
      await press('button', 'Finish publishing');
      equal(await attribute((await publish()), 'aria-busy'), 'false', 'the button named Publish after Finish publishing');
      await press('button', 'Publish', EXACT);
      equal(await attribute((await publish()), 'aria-busy'), 'true', 'the button named Publish after a second click');
      await focusNamed('button', 'Publish', EXACT);
      await keyFocused('publish', 'Enter');
      await press('button', 'Finish publishing');
      equal([await attribute((await publish()), 'aria-busy'), await lastAction()], ['false', 'published'], 'the button named Publish after Enter while pending and Finish publishing');
    },
  },
  {
    name: 'Button named Delete is disabled and a mouse press on it leaves the last action unchanged',
    async run({ one, ax, mouseClickOn, lastAction, equal }) {
      const remove = () => one('button', 'Delete', EXACT);
      equal([(await remove()), (await ax((await remove()))).states.disabled], ['delete', true], 'the button named exactly Delete, disabled');
      const before = await lastAction();
      await mouseClickOn((await remove()));
      equal([before, await lastAction()], ['', ''], 'the last action before and after a mouse press on the button named Delete');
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
    name: 'OTP Input disabled refuses a paste and every insertion or input after it',
    async run({ pasteAt, forceInput, value, text, equal }) {
      await pasteAt('locked', 0, 2, '1234', { keep: true, followAnyway: true });
      equal([await value('locked'), await text('locked-code')], ['12', '12'], 'the disabled code after a paste of 1234 and an insertFromPaste of it');
      await forceInput('locked', '1234');
      equal([await value('locked'), await text('locked-code')], ['12', '12'], 'the disabled code after an input of 1234');
    },
  },
  {
    name: 'OTP page typing 123 fills the slots in order and reports the change',
    async run({ tap, one, slotsIn, mouseClickOn, rawType, lastAction, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focusCode();
      await rawType('123');
      equal([await shown(), await lastAction()], ['123', 'code: 123'], 'the slots of the code in the form named Verify and the last action after typing 123');
    },
  },
  {
    name: 'OTP page drops the characters the pattern rejects',
    async run({ tap, one, slotsIn, mouseClickOn, rawType, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focusCode();
      await rawType('1a2 ');
      equal(await shown(), '12', 'the slots after typing 1a2 and a space');
    },
  },
  {
    name: 'OTP page completes the code when every slot fills',
    async run({ tap, one, slotsIn, mouseClickOn, rawType, lastAction, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focusCode();
      await rawType('123456');
      equal([await shown(), await lastAction()], ['123456', 'complete: 123456'], 'the slots and the last action after typing 123456');
    },
  },
  {
    name: 'OTP page Backspace deletes the last character',
    async run({ tap, one, slotsIn, mouseClickOn, rawType, rawKey, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focusCode();
      await rawType('1234');
      await rawKey('Backspace');
      equal(await shown(), '123', 'the slots after typing 1234 and Backspace');
    },
  },
  {
    name: 'OTP page ArrowLeft goes back a slot and typing replaces its character',
    async run({ tap, one, slotsIn, mouseClickOn, rawType, rawKey, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focusCode();
      await rawType('1234');
      await rawKey('ArrowLeft');
      await rawType('9');
      equal(await shown(), '1239', 'the slots after typing 1234, ArrowLeft and 9');
    },
  },
  {
    name: 'OTP page pressing a filled slot lets you retype it',
    async run({ tap, one, slotsIn, mouseClickOn, rawType, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focusCode();
      await rawType('123456');
      await mouseClickOn((await slots())[2].testId);
      await rawType('9');
      equal(await shown(), '129456', 'the slots after typing 123456, pressing the third slot and typing 9');
    },
  },
  {
    name: 'OTP page takes a code with a dash pasted by a script on the focused input, with nothing after the paste event',
    async run({ tap, one, slotsIn, mouseClickOn, scriptPaste, lastAction, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focusCode();
      await scriptPaste('123-456');
      equal([await shown(), await lastAction()], ['123456', 'complete: 123456'], 'the slots and the last action after the scripted paste');
    },
  },
  {
    name: 'OTP page with a disabled code takes no typing',
    async run({ tap, one, slotsIn, mouseClickOn, rawType, equal }) {
      await tap('page-otp-input-disabled');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focusCode();
      await rawType('12');
      equal(await shown(), '', 'the slots of the disabled code after a press and typing 12');
    },
  },
  {
    name: 'OTP page with a disabled code has no accessibility findings',
    async run({ tap, one, slotsIn, mouseClickOn, findings, equal }) {
      await tap('page-otp-input-disabled');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      equal(await findings(), [], 'findings with a disabled code');
    },
  },
  {
    name: 'OTP page takes letters and digits in its last code outside a form',
    async run({ tap, one, slotsIn, mouseClickOn, codes, rawType, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      const target = (await codes(null)).filter((code) => !code.containsForm).at(-1);
      await mouseClickOn(target.slots[0].testId);
      await rawType('a1-B2');
      const last = (await codes(null)).at(-1);
      equal([target.input, last.slots.map((slot) => slot.text).join('')], ['recovery-code', 'a1B2'], 'the code pressed, the last one holding no form, and the slots of the last code after typing a1-B2');
    },
  },
  {
    name: 'OTP page fills a whole code typed with no waits',
    async run({ tap, one, slotsIn, mouseClickOn, rawType, focus, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focus(await one('textbox', 'Verification code'));
      await rawType('987654');
      equal(await shown(), '987654', 'the slots after typing 987654 with no waits between keys');
    },
  },
  {
    name: 'OTP page shows a typed partial code',
    async run({ tap, one, slotsIn, mouseClickOn, rawType, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focusCode();
      await rawType('1234');
      equal(await shown(), '1234', 'the slots after typing 1234');
    },
  },
  {
    name: 'OTP page asks for a one-time code and a numeric keyboard',
    async run({ tap, one, slotsIn, mouseClickOn, attribute, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      const textbox = () => one('textbox', 'Verification code');
      equal(await attribute(await textbox(), 'autocomplete'), 'one-time-code', 'autocomplete on the textbox named Verification code');
      equal(await attribute(await textbox(), 'inputmode'), 'numeric', 'inputmode on the textbox named Verification code');
      equal(await attribute(await textbox(), 'maxlength'), '6', 'maxlength on the textbox named Verification code');
    },
  },
  {
    name: 'OTP page correcting a middle character keeps the others in their slots',
    async run({ tap, one, slotsIn, mouseClickOn, rawType, rawKey, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focusCode();
      await rawType('123456');
      await mouseClickOn((await slots())[2].testId);
      await rawKey('Backspace');
      await rawType('9');
      equal(await shown(), '129456', 'the slots after typing 123456, pressing the third slot, Backspace and 9');
    },
  },
  {
    name: 'OTP page turns full-width digits from an input method into digits',
    async run({ tap, one, slotsIn, mouseClickOn, insertText, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focusCode();
      await insertText('１２３');
      equal(await shown(), '123', 'the slots after inserting full-width 123');
    },
  },
  {
    name: 'OTP page marks the slot where typing goes active, with a caret while empty',
    async run({ tap, one, slotsIn, mouseClickOn, rawType, rawKey, blur, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focusCode();
      await rawType('12');
      equal([(await slots())[2].active, (await slots())[2].caret], [true, true], 'the third slot active with a caret after typing 12');
      equal((await slots())[1].active, false, 'the second slot not active after typing 12');
      await rawKey('ArrowLeft');
      equal((await slots())[1].active, true, 'the second slot active after ArrowLeft');
      equal((await slots())[1].caret, false, 'the second slot without a caret after ArrowLeft');
      await blur();
      equal((await slotsIn(null)).filter((slot) => slot.active).length, 0, 'the active slots on the page after a blur');
    },
  },
  {
    name: 'OTP page has the form named Verify with the code then its Verify and Reset buttons',
    async run({ tap, one, slotsIn, mouseClickOn, elements, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      const id = await form();
      const all = await elements();
      const formNode = all.find((element) => element.testId === id && element.via === 'self');
      const inside = (element) => { for (let at = element; at; at = all.find((other) => other.i === at.parent)) if (at.i === formNode.i) return true; return false; };
      equal([id, all.filter((element) => (element.role === 'button' || element.role === 'textbox') && inside(element)).map((element) => [element.role, element.name])], ['otp-form', [['textbox', 'Verification code'], ['button', 'Verify'], ['button', 'Reset']]], 'the form named Verify and its controls in order');
    },
  },
  {
    name: 'OTP page takes Tab from Before to the code and on to Verify after typing',
    async run({ tap, one, slotsIn, mouseClickOn, focusNamed, focusedId, rawType, rawKey, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focusNamed('button', 'Before');
      await rawKey('Tab');
      equal([await one('textbox', 'Verification code'), await focusedId()], ['code', 'code'], 'the textbox named Verification code after Tab from Before');
      await rawType('123456');
      await rawKey('Tab');
      equal([await one('button', 'Verify'), await focusedId()], ['otp-verify', 'otp-verify'], 'the button named Verify after typing and Tab');
    },
  },
  {
    name: 'OTP page right to left fills the slots from the first',
    async run({ tap, one, slotsIn, mouseClickOn, rawType, equal }) {
      await tap('page-otp-input-rtl');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      await focusCode();
      await rawType('123');
      equal(await shown(), '123', 'the slots right to left after typing 123');
    },
  },
  {
    name: 'OTP page has no accessibility findings at rest or while typing',
    async run({ tap, one, slotsIn, mouseClickOn, rawType, findings, equal }) {
      await tap('page-otp-input');
      const form = () => one('form', 'Verify');
      const slots = async () => slotsIn(await form());
      const shown = async () => (await slots()).map((slot) => slot.text).join('');
      const focusCode = async () => mouseClickOn((await slots())[0].testId);
      equal(await findings(), [], 'findings at rest');
      await focusCode();
      await rawType('123');
      equal(await findings(), [], 'findings after typing 123');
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
    name: 'The fixture raises no console or page error across every check',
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
];
