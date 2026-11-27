const pick = (element, keys) => element && Object.fromEntries(keys.map((key) => [key, key === 'states' ? element.states : element[key]]));

export default [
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
    name: 'OTP Input marks a refused code invalid and joins the error to its description, and keeps a complete wrong code while marking it invalid until Backspace edits it',
    async run({ ax, tap, key, attribute, evaluate, equal }) {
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
      equal((await ax('ks-verify')).description, 'Wrong code.', 'the error as the description of the wrong code');
      await key('ks-verify', 'Backspace');
      equal([await attribute('ks-verify', 'aria-invalid'), (await ax('ks-verify')).description ?? '', pick(await ax('ks-verify'), ['value'])], ['false', '', { value: '11111' }], 'aria-invalid, the description and the code after Backspace');
      equal(await evaluate(`(() => { const el = document.getElementById('ks-verify-error'); return el ? el.textContent.trim() !== '' && el.getClientRects().length > 0 : false; })()`), false, 'the error text shown after Backspace');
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
    name: 'Largest text size: the OTP Input page has no layout finding',
    async run({ tap, press, largestText, equal }) {
      await tap('page-otp-input');
      equal((await largestText('the OTP Input page')), [], 'largest text size findings on the OTP Input page');
    },
  },
];
