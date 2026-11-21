import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const EXACT = { exact: true };
const WEEK = JSON.parse(readFileSync(new URL('./week-corpus.json', import.meta.url), 'utf8'));
const centerColour = (png) => {
  const bytes = Buffer.from(png);
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20), channels = bytes[25] === 6 ? 4 : 3;
  const chunks = [];
  for (let at = 8; at < bytes.length;) {
    const length = bytes.readUInt32BE(at), type = bytes.toString('latin1', at + 4, at + 8);
    if (type === 'IDAT') chunks.push(bytes.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(chunks)), stride = width * channels, rows = [];
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), up = rows[y - 1] ?? Buffer.alloc(stride), out = Buffer.alloc(stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? out[x - channels] : 0, b = up[x], c = x >= channels ? up[x - channels] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      out[x] = (line[x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter]) & 255;
    }
    rows.push(out);
  }
  const x = Math.floor(width / 2) * channels;
  return [...rows[Math.floor(height / 2)].subarray(x, x + 3)];
};
const TIPS = JSON.parse(readFileSync(new URL('./tooltip-corpus.json', import.meta.url), 'utf8'));
const tipLines = (c) => ['reset', ...c.steps.map(([at, kind, id]) => [at, kind, id || '-', id ? c.delay[id] : 0, c.closeDelay, id && TIPS.tooltips[id].toggleable ? 1 : 0, id && !TIPS.tooltips[id].closeOnPress ? 0 : 1].join(' '))];
const tipMismatches = (answers) => TIPS.cases.flatMap((c, n) => c.steps.map(([at, kind, id, expected], i) => [n, i, at, kind, id, expected, answers[n][i]]).filter(([, , , , , expected, answer]) => answer !== expected).slice(0, 1).map(([n, i, at, kind, id, expected, answer]) => `case ${n} step ${i} (${at} ms ${kind} ${id}) gave ${answer}, expected ${expected}`));
const weekChunks = () => Array.from({ length: Math.ceil(WEEK.cases.length / 25) }, (_, i) => WEEK.cases.slice(i * 25, i * 25 + 25).map(([tag]) => tag));
const weekMismatches = (answers) => WEEK.cases.map(([tag, expected], i) => [tag, expected, answers[i]]).filter(([, expected, answer]) => answer !== String(expected)).map(([tag, expected, answer]) => `${JSON.stringify(tag)} gave ${answer}, expected ${expected}`);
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
      equal([await attribute('advanced', 'aria-describedby'), (await ax('advanced')).description ?? ''], ['', ''], 'aria-describedby and the description of the nested dialog, which has none');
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
    name: 'Menu trigger named File advertises its menu, reflects whether it is open, and a click opens it with focus inside and closes it again',
    async run({ tap, press, one, named, attribute, visible, focusWithin, equal }) {
      await tap('page-menu');
      const trigger = await one('button', 'File', EXACT);
      equal([trigger, await attribute(trigger, 'aria-haspopup'), await attribute(trigger, 'aria-expanded')], ['menu-file-trigger', 'menu', 'false'], 'the trigger named File before it opens');
      await press('button', 'File', EXACT);
      equal([await attribute(trigger, 'aria-expanded'), await one('menu', 'File', EXACT), await visible('menu-file'), await focusWithin('menu')], ['true', 'menu-file', true, true], 'the trigger, the menu named File and the focus after a click on the trigger');
      await press('button', 'File', EXACT);
      equal([await named('menu', 'File', EXACT), await visible('menu-file'), await attribute(trigger, 'aria-expanded')], [[], false, 'false'], 'the menu and the trigger after a second click');
    },
  },
  {
    name: 'Menu opens on Enter, Space and ArrowDown at its trigger with the first item focused, and on ArrowUp with the last',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, focusedId, equal }) {
      await tap('page-menu');
      for (const key of ['Enter', ' ', 'ArrowDown']) {
        await focusNamed('button', 'File', EXACT);
        await keyFocused('menu-file-trigger', key);
        equal([await one('menuitem', 'New file'), await focusedId()], ['menu-new', 'menu-new'], `the item named New file after ${JSON.stringify(key)} on the trigger`);
        await keyAtFocus('Escape');
        equal(await focusedId(), 'menu-file-trigger', `the trigger named File after Escape, opened by ${JSON.stringify(key)}`);
      }
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'ArrowUp');
      equal([await one('menuitem', 'Delete'), await focusedId()], ['menu-delete', 'menu-delete'], 'the item named Delete after ArrowUp on the trigger');
    },
  },
  {
    name: 'Menu arrow keys skip separators, group labels and a disabled item, wrap at both ends, and Home and End reach the ends',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, focusedId, equal }) {
      await tap('page-menu');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'Enter');
      equal(await focusedId(), 'menu-new', 'the item named New file after Enter on the trigger');
      await keyAtFocus('ArrowDown');
      equal([await one('menuitem', 'Open…'), await focusedId()], ['menu-open', 'menu-open'], 'the item named Open… after ArrowDown');
      await keyAtFocus('ArrowDown');
      equal([await one('menuitemcheckbox', 'Show sidebar'), await focusedId()], ['menu-sidebar', 'menu-sidebar'], 'the checkbox item named Show sidebar after ArrowDown past Save, a separator and the label View');
      await keyAtFocus('ArrowUp');
      equal(await focusedId(), 'menu-open', 'the item named Open… after ArrowUp');
      await keyAtFocus('ArrowUp');
      await keyAtFocus('ArrowUp');
      equal([await one('menuitem', 'Delete'), await focusedId()], ['menu-delete', 'menu-delete'], 'the item named Delete after ArrowUp from the first item');
      await keyAtFocus('ArrowDown');
      equal(await focusedId(), 'menu-new', 'the item named New file after ArrowDown from the last item');
      await keyAtFocus('End');
      equal(await focusedId(), 'menu-delete', 'the item named Delete after End');
      await keyAtFocus('Home');
      equal(await focusedId(), 'menu-new', 'the item named New file after Home');
    },
  },
  {
    name: 'Menu typing a character moves to the next item that starts with it',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, focusedId, equal }) {
      await tap('page-menu');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'Enter');
      await keyAtFocus('d');
      equal([await one('menuitemradio', 'Date'), await focusedId()], ['menu-by-date', 'menu-by-date'], 'the radio item named Date after d');
      await new Promise((resolve) => setTimeout(resolve, 800));
      await keyAtFocus('d');
      equal([await one('menuitem', 'Delete'), await focusedId()], ['menu-delete', 'menu-delete'], 'the item named Delete after d again');
      await new Promise((resolve) => setTimeout(resolve, 800));
      await keyAtFocus('s');
      equal([await one('menuitemcheckbox', 'Show sidebar'), await focusedId()], ['menu-sidebar', 'menu-sidebar'], 'the checkbox item named Show sidebar after s, past the disabled item named Save');
    },
  },
  {
    name: 'Menu typing several characters quickly matches the whole prefix',
    async run({ tap, focusNamed, keyFocused, rawType, one, focusedId, equal }) {
      await tap('page-menu');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'Enter');
      await rawType('sho');
      equal([await one('menuitemcheckbox', 'Show sidebar'), await focusedId()], ['menu-sidebar', 'menu-sidebar'], 'the checkbox item named Show sidebar after sho');
    },
  },
  {
    name: 'Menu Enter on an item runs it, closes the menu and returns focus to the trigger',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, named, lastAction, focusedId, visible, equal }) {
      await tap('page-menu');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'Enter');
      await keyAtFocus('ArrowDown');
      await keyAtFocus('Enter');
      equal([await lastAction(), await named('menu', 'File', EXACT), await visible('menu-file'), await one('button', 'File', EXACT), await focusedId()], ['open', [], false, 'menu-file-trigger', 'menu-file-trigger'], 'the last action, the menu and the trigger after Enter on Open…');
    },
  },
  {
    name: 'Menu a click on an item runs it and closes the menu, and a click on a disabled item does nothing',
    async run({ tap, press, mouseClickOn, one, named, attribute, lastAction, visible, wait, equal }) {
      await tap('page-menu');
      await press('button', 'File', EXACT);
      const save = await one('menuitem', 'Save');
      equal(await attribute(save, 'aria-disabled'), 'true', 'aria-disabled on the item named Save');
      await mouseClickOn(save);
      await wait(100);
      equal([await lastAction(), await one('menu', 'File', EXACT), await visible('menu-file')], ['', 'menu-file', true], 'the last action and the menu after a click on the disabled item named Save');
      await press('menuitem', 'Delete');
      equal([await lastAction(), await named('menu', 'File', EXACT), await visible('menu-file')], ['delete', [], false], 'the last action and the menu after a click on Delete');
      await press('button', 'File', EXACT);
      equal(await lastAction(), 'delete', 'the last action after a quick click opens the menu again');
    },
  },
  {
    name: 'Menu checkbox items toggle on a click and on Space, and radio items check one value, keeping the menu open',
    async run({ tap, press, focusNamed, keyFocused, one, attribute, visible, equal }) {
      await tap('page-menu');
      await press('button', 'File', EXACT);
      const sidebar = await one('menuitemcheckbox', 'Show sidebar');
      equal(await attribute(sidebar, 'aria-checked'), 'true', 'the checkbox item named Show sidebar at first');
      await press('menuitemcheckbox', 'Show sidebar');
      equal([await attribute(sidebar, 'aria-checked'), await visible('menu-file')], ['false', true], 'the checkbox item and the menu after a click');
      await focusNamed('menuitemcheckbox', 'Show sidebar');
      await keyFocused('menu-sidebar', ' ');
      equal([await attribute(sidebar, 'aria-checked'), await visible('menu-file')], ['true', true], 'the checkbox item and the menu after Space');
      const name = await one('menuitemradio', 'Name');
      const date = await one('menuitemradio', 'Date');
      equal(await attribute(name, 'aria-checked'), 'true', 'the radio item named Name at first');
      await press('menuitemradio', 'Date');
      equal([await attribute(date, 'aria-checked'), await attribute(name, 'aria-checked'), await visible('menu-file')], ['true', 'false', true], 'the radio items and the menu after a click on Date');
    },
  },
  {
    name: 'Menu hovering an item focuses it',
    async run({ tap, press, hover, one, focusedId, equal }) {
      await tap('page-menu');
      await press('button', 'File', EXACT);
      await hover(await one('menuitem', 'Open…'));
      equal(await focusedId(), 'menu-open', 'the focus after hovering the item named Open…');
    },
  },
  {
    name: 'Menu closes on Escape with focus back on its trigger, on a click outside, and on Tab and Shift+Tab, which move on from the trigger',
    async run({ tap, press, focusNamed, keyFocused, keyAtFocus, one, named, focusedId, focusWithin, mouseClickAt, equal }) {
      await tap('page-menu');
      await press('button', 'File', EXACT);
      await keyAtFocus('Escape');
      equal([await named('menu', 'File', EXACT), await one('button', 'File', EXACT), await focusedId()], [[], 'menu-file-trigger', 'menu-file-trigger'], 'the menu and the trigger after Escape');
      await press('button', 'File', EXACT);
      await mouseClickAt(5, 5);
      equal([await named('menu', 'File', EXACT), await focusedId() === 'menu-file-trigger', await focusWithin('menu')], [[], false, false], 'the menu, and focus off the trigger and the menu, after a click at 5, 5');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'Enter');
      equal(await focusedId(), 'menu-new', 'the item named New file after Enter on the trigger');
      await keyAtFocus('Tab');
      equal([await named('menu', 'File', EXACT), await focusWithin('menu'), await one('button', 'After', EXACT), await focusedId()], [[], false, 'menu-after', 'menu-after'], 'the menu and the focus after Tab');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'Enter');
      await keyAtFocus('Shift+Tab');
      equal([await named('menu', 'File', EXACT), await one('button', 'Before', EXACT), await focusedId()], [[], 'menu-before', 'menu-before'], 'the menu and the focus after Shift+Tab');
    },
  },
  {
    name: 'Menu stays open on an Escape keydown an input method is composing, and closes on the next Escape',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, named, evaluate, wait, equal }) {
      await tap('page-menu');
      await focusNamed('button', 'File', EXACT);
      await keyFocused('menu-file-trigger', 'Enter');
      await evaluate(`document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, cancelable: true }))`);
      await wait(100);
      equal(await one('menu', 'File', EXACT), 'menu-file', 'the menu after a composing Escape');
      await keyAtFocus('Escape');
      equal(await named('menu', 'File', EXACT), [], 'the menu after Escape');
    },
  },
  {
    name: 'Menu opened by a virtual click on its trigger or from code focuses its first item',
    async run({ tap, press, one, focusedId, evaluate, keyAtFocus, equal }) {
      await tap('page-menu');
      await evaluate(`document.querySelector('[data-testid="${await one('button', 'File', EXACT)}"]').click()`);
      equal(await focusedId(), 'menu-new', 'the focus after a virtual click on the trigger');
      await keyAtFocus('Escape');
      await press('button', 'Open with controller');
      equal([await one('menuitem', 'New file'), await focusedId()], ['menu-new', 'menu-new'], 'the item named New file after Open with controller');
    },
  },
  {
    name: 'Menu opens below its trigger, lined up with its left edge',
    async run({ tap, press, boxOf, equal }) {
      await tap('page-menu');
      await press('button', 'File', EXACT);
      const menu = await boxOf('menu-file');
      const anchor = await boxOf('menu-file-trigger');
      equal([menu.y >= anchor.y + anchor.height - 1, Math.abs(menu.x - anchor.x) <= 1], [true, true], 'the menu below the trigger, its left edge on the trigger\'s');
    },
  },
  {
    name: 'Menu checkbox item whose caller keeps it checked stays checked, and radio items follow the caller and a choice',
    async run({ tap, press, one, attribute, lastAction, equal }) {
      await tap('page-menu-cases');
      await press('button', 'Edit', EXACT);
      const pinned = await one('menuitemcheckbox', 'Pinned');
      equal(await attribute(pinned, 'aria-checked'), 'true', 'the checkbox item named Pinned at first');
      await press('menuitemcheckbox', 'Pinned');
      equal([await attribute(pinned, 'aria-checked'), await lastAction()], ['true', 'unpinned'], 'the checkbox item named Pinned and the reported change after a click');
      await press('menuitemradio', 'Right');
      equal([await attribute(await one('menuitemradio', 'Right'), 'aria-checked'), await attribute(await one('menuitemradio', 'Left'), 'aria-checked')], ['true', 'false'], 'the radio items named Right and Left after a click on Right');
    },
  },
  {
    name: 'Menu radio items follow a value the caller changes while the menu is closed',
    async run({ tap, press, one, attribute, equal }) {
      await tap('page-menu-cases');
      await press('button', 'Align right');
      await press('button', 'Edit', EXACT);
      equal([await attribute(await one('menuitemradio', 'Right'), 'aria-checked'), await attribute(await one('menuitemradio', 'Left'), 'aria-checked')], ['true', 'false'], 'the radio items named Right and Left after Align right');
    },
  },
  {
    name: 'Menu with a disabled trigger is a disabled button that opens nothing',
    async run({ tap, one, ax, named, mouseClickOn, equal }) {
      await tap('page-menu-cases');
      const locked = await one('button', 'Locked', EXACT);
      equal((await ax(locked)).states.disabled, true, 'the trigger named Locked, disabled');
      await mouseClickOn(locked);
      equal(await named('menu', 'Locked', EXACT), [], 'the menu named Locked after a click on its trigger');
    },
  },
  {
    name: 'Menu opens again after each way it closes: its trigger, Escape and an item',
    async run({ tap, press, keyAtFocus, one, named, equal }) {
      await tap('page-menu');
      for (const [how, close] of [['its trigger', () => press('button', 'File', EXACT)], ['Escape', () => keyAtFocus('Escape')], ['an item', () => press('menuitem', 'New file')]]) {
        await press('button', 'File', EXACT);
        equal(await one('menu', 'File', EXACT), 'menu-file', `the menu once opened before closing by ${how}`);
        await close();
        equal(await named('menu', 'File', EXACT), [], `the menu after closing by ${how}`);
      }
      await press('button', 'File', EXACT);
      equal(await one('menu', 'File', EXACT), 'menu-file', 'the menu opened once more');
    },
  },
  {
    name: 'Menu is named by its trigger and exposes its items, separators and groups, with no findings',
    async run({ tap, press, one, ax, elements, findings, equal }) {
      await tap('page-menu');
      equal(await findings(), [], 'findings while closed');
      await press('button', 'File', EXACT);
      const id = await one('menu', 'File', EXACT);
      const menu = await ax(id);
      const all = await elements();
      const parentOf = (element) => all.find((other) => other.i === element.parent);
      const depth = (element) => { let n = 0; for (let at = parentOf(element); at && at.i !== menu.i; at = parentOf(at)) if (!['generic', 'none'].includes(at.role)) n += 1; return n; };
      const inside = (element) => { for (let at = parentOf(element); at; at = parentOf(at)) if (at.i === menu.i) return true; return false; };
      const tree = all.filter((element) => inside(element) && ['menuitem', 'menuitemcheckbox', 'menuitemradio', 'separator', 'group'].includes(element.role)).map((element) => [depth(element), element.role, element.name ?? '', element.states?.checked ?? null, element.states?.disabled ?? null]);
      equal([id, menu.role, menu.name], ['menu-file', 'menu', 'File'], 'the menu');
      equal(tree, [
        [0, 'menuitem', 'New file', null, null], [0, 'menuitem', 'Open…', null, null], [0, 'menuitem', 'Save', null, true], [0, 'separator', '', null, null],
        [0, 'group', 'View', null, null], [1, 'menuitemcheckbox', 'Show sidebar', true, null], [1, 'menuitemcheckbox', 'Show status bar', false, null], [0, 'separator', '', null, null],
        [0, 'group', 'Sort by', null, null], [1, 'menuitemradio', 'Name', true, null], [1, 'menuitemradio', 'Date', false, null], [1, 'menuitemradio', 'Size', false, null], [0, 'separator', '', null, null],
        [0, 'menuitem', 'Delete', null, null],
      ], 'the accessibility tree of the menu named File');
      equal(await findings(), [], 'findings while open');
    },
  },
  {
    name: 'Radio group on the forms page starts with nothing checked, and a click on an item checks it alone and reports the change',
    async run({ tap, press, one, ax, lastAction, equal }) {
      await tap('page-forms');
      const checked = async () => Promise.all(['Free', 'Pro', 'Team', 'Enterprise'].map(async (name) => (await ax(await one('radio', name, EXACT))).states.checked ?? false));
      equal(await checked(), [false, false, false, false], 'the radios named Free, Pro, Team and Enterprise at first');
      await press('radio', 'Pro', EXACT);
      equal([await checked(), await lastAction()], [[false, true, false, false], 'plan:pro'], 'the radios and the last action after a click on Pro');
      await press('radio', 'Free', EXACT);
      equal(await checked(), [true, false, false, false], 'the radios after a click on Free');
    },
  },
  {
    name: 'Radio label named Enterprise checks its radio when clicked',
    async run({ tap, pressText, one, ax, focusedId, equal }) {
      await tap('page-forms');
      await pressText('Enterprise');
      equal([(await ax(await one('radio', 'Enterprise', EXACT))).states.checked, await focusedId()], [true, 'forms-plan-enterprise'], 'the radio named Enterprise after a click on its label');
    },
  },
  {
    name: 'Radio named Team, disabled, stays unchecked and reports nothing when clicked',
    async run({ tap, mouseClickOn, one, ax, lastAction, equal }) {
      await tap('page-forms');
      const team = await one('radio', 'Team', EXACT);
      equal((await ax(team)).states.disabled, true, 'the radio named Team, disabled');
      await mouseClickOn(team);
      equal([(await ax(team)).states.checked ?? false, await lastAction()], [false, ''], 'the radio named Team and the last action after a click');
    },
  },
  {
    name: 'Radio group whose caller refuses the change keeps nothing checked after a click',
    async run({ tap, press, one, ax, lastAction, equal }) {
      await tap('page-forms-cancel');
      await press('radio', 'Pro', EXACT);
      equal([(await ax(await one('radio', 'Pro', EXACT))).states.checked ?? false, await lastAction()], [false, 'plan:pro'], 'the radio named Pro and the reported change after a click');
    },
  },
  {
    name: 'Radio group with nothing checked takes Tab on its first radio, still unchecked',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, ax, focusedId, equal }) {
      const enter = async () => { await focusNamed('switch', 'Airplane mode'); await keyFocused('forms-airplane', 'Tab'); };
      await tap('page-forms');
      await enter();
      equal([await one('radio', 'Free', EXACT), await focusedId(), (await ax('forms-plan-free')).states.checked ?? false], ['forms-plan-free', 'forms-plan-free', false], 'the radio named Free, focused and unchecked, after Tab from Airplane mode with nothing checked');
    },
  },
  {
    name: 'Radio group with nothing checked takes Shift+Tab on its last enabled radio',
    async run({ tap, focusNamed, keyFocused, one, ax, focusedId, equal }) {
      await tap('page-forms');
      await focusNamed('textbox', 'Email');
      await keyFocused('forms-email', 'Shift+Tab');
      equal([await one('radio', 'Enterprise', EXACT), await focusedId(), (await ax('forms-plan-enterprise')).states.checked ?? false], ['forms-plan-enterprise', 'forms-plan-enterprise', false], 'the radio named Enterprise, focused and unchecked, after Shift+Tab from the textbox named Email');
    },
  },
  {
    name: 'Radio group whose caller refuses a change keeps its checked radio after a click or an arrow key',
    async run({ tap, press, focusNamed, keyAtFocus, ax, lastAction, focusedId, equal }) {
      await tap('page-forms-pro-cancel');
      const checked = async () => Promise.all(['free', 'pro', 'enterprise'].map(async (value) => (await ax(`forms-plan-${value}`)).states.checked ?? false));
      equal(await checked(), [false, true, false], 'the radios Free, Pro and Enterprise at first');
      await press('radio', 'Free', EXACT);
      equal([await checked(), await lastAction()], [[false, true, false], 'plan:free'], 'the radios and the reported change after a click on Free');
      await focusNamed('radio', 'Pro', EXACT);
      await keyAtFocus('ArrowDown');
      equal([await checked(), await lastAction()], [[false, true, false], 'plan:enterprise'], 'the radios and the reported change after ArrowDown from Pro');
    },
  },
  {
    name: 'Radio group with Enterprise checked takes Tab on Enterprise',
    async run({ tap, focusNamed, keyFocused, one, focusedId, equal }) {
      await tap('page-forms-enterprise');
      await focusNamed('switch', 'Airplane mode');
      await keyFocused('forms-airplane', 'Tab');
      equal([await one('radio', 'Enterprise', EXACT), await focusedId()], ['forms-plan-enterprise', 'forms-plan-enterprise'], 'the radio named Enterprise after Tab from Airplane mode');
    },
  },
  {
    name: 'Radio group with Pro checked takes Tab on Pro, and the next Tab leaves for the Email textbox',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, focusedId, equal }) {
      await tap('page-forms-pro');
      await focusNamed('switch', 'Airplane mode');
      await keyFocused('forms-airplane', 'Tab');
      equal([await one('radio', 'Pro', EXACT), await focusedId()], ['forms-plan-pro', 'forms-plan-pro'], 'the radio named Pro after Tab from Airplane mode');
      await keyAtFocus('Tab');
      equal([await one('textbox', 'Email'), await focusedId()], ['forms-email', 'forms-email'], 'the textbox named Email after Tab');
    },
  },
  {
    name: 'Radio Space checks the focused radio and Enter never does',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, ax, focusedId, equal }) {
      await tap('page-forms');
      await focusNamed('switch', 'Airplane mode');
      await keyFocused('forms-airplane', 'Tab');
      await keyAtFocus('Enter');
      equal([await focusedId(), (await ax('forms-plan-free')).states.checked ?? false], ['forms-plan-free', false], 'the radio named Free after Enter');
      await keyAtFocus(' ');
      equal((await ax('forms-plan-free')).states.checked, true, 'the radio named Free after Space');
    },
  },
  {
    name: 'Radio arrow keys move to the next or previous radio and check it, skip the disabled one and wrap at both ends',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, ax, lastAction, focusedId, equal }) {
      const enter = async () => { await focusNamed('switch', 'Airplane mode'); await keyFocused('forms-airplane', 'Tab'); };
      const at = async (name) => [await one('radio', name, EXACT), await focusedId(), (await ax(await one('radio', name, EXACT))).states.checked];
      await tap('page-forms-free');
      await enter();
      await keyAtFocus('ArrowDown');
      equal([...(await at('Pro')), await lastAction()], ['forms-plan-pro', 'forms-plan-pro', true, 'plan:pro'], 'the radio named Pro and the last action after ArrowDown from Free');
      await keyAtFocus('ArrowRight');
      equal(await at('Enterprise'), ['forms-plan-enterprise', 'forms-plan-enterprise', true], 'the radio named Enterprise after ArrowRight from Pro, past Team');
      await keyAtFocus('ArrowDown');
      equal(await at('Free'), ['forms-plan-free', 'forms-plan-free', true], 'the radio named Free after ArrowDown from Enterprise');
      await keyAtFocus('ArrowUp');
      equal(await at('Enterprise'), ['forms-plan-enterprise', 'forms-plan-enterprise', true], 'the radio named Enterprise after ArrowUp from Free');
      await keyAtFocus('ArrowUp');
      equal(await at('Pro'), ['forms-plan-pro', 'forms-plan-pro', true], 'the radio named Pro after ArrowUp from Enterprise, past Team');
      await keyAtFocus('ArrowLeft');
      equal(await at('Free'), ['forms-plan-free', 'forms-plan-free', true], 'the radio named Free after ArrowLeft from Pro');
    },
  },
  {
    name: 'Radio arrow keys pressed in quick succession are never lost',
    async run({ tap, focusNamed, keyFocused, rawKeys, one, ax, focusedId, equal }) {
      await tap('page-forms-free');
      await focusNamed('switch', 'Airplane mode');
      await keyFocused('forms-airplane', 'Tab');
      await rawKeys(['ArrowDown', 'ArrowDown', 'ArrowDown']);
      equal([await one('radio', 'Free', EXACT), await focusedId(), (await ax('forms-plan-free')).states.checked], ['forms-plan-free', 'forms-plan-free', true], 'the radio named Free after three ArrowDown with no waits');
    },
  },
  {
    name: 'Radio group disabled takes no focus, no Tab stop and no check from a click on a radio or its label',
    async run({ tap, mouseClickOn, pressText, focusNamed, keyFocused, one, ax, focusedId, equal }) {
      await tap('page-forms-disabled');
      for (const name of ['Free', 'Pro', 'Team', 'Enterprise']) equal((await ax(await one('radio', name, EXACT))).states.disabled, true, `the radio named ${name}, disabled`);
      await mouseClickOn(await one('radio', 'Pro', EXACT));
      equal([(await ax('forms-plan-pro')).states.checked ?? false, await focusedId() === 'forms-plan-pro'], [false, false], 'the radio named Pro after a click');
      await pressText('Pro');
      equal([(await ax('forms-plan-pro')).states.checked ?? false, await focusedId() === 'forms-plan-pro'], [false, false], 'the radio named Pro after a click on its label');
      await focusNamed('switch', 'Airplane mode');
      await keyFocused('forms-airplane', 'Tab');
      equal([await one('textbox', 'Email'), await focusedId()], ['forms-email', 'forms-email'], 'the textbox named Email after Tab from Airplane mode');
    },
  },
  {
    name: 'Radio group right to left takes ArrowLeft to the next radio and ArrowRight to the previous one, while ArrowDown and ArrowUp keep their direction',
    async run({ tap, focusNamed, keyAtFocus, one, ax, focusedId, equal }) {
      await tap('page-forms-rtl');
      await focusNamed('radio', 'Free', EXACT);
      await keyAtFocus('ArrowLeft');
      equal([await one('radio', 'Pro', EXACT), await focusedId(), (await ax('forms-plan-pro')).states.checked], ['forms-plan-pro', 'forms-plan-pro', true], 'the radio named Pro after ArrowLeft');
      await keyAtFocus('ArrowRight');
      equal([await one('radio', 'Free', EXACT), await focusedId(), (await ax('forms-plan-free')).states.checked], ['forms-plan-free', 'forms-plan-free', true], 'the radio named Free after ArrowRight');
      await keyAtFocus('ArrowDown');
      equal([await one('radio', 'Pro', EXACT), await focusedId()], ['forms-plan-pro', 'forms-plan-pro'], 'the radio named Pro after ArrowDown');
      await keyAtFocus('ArrowUp');
      equal([await one('radio', 'Free', EXACT), await focusedId()], ['forms-plan-free', 'forms-plan-free'], 'the radio named Free after ArrowUp');
    },
  },
  {
    name: 'Radio group named Plan exposes its radios, the disabled one disabled, its hint as description, with no findings',
    async run({ tap, one, ax, elements, findings, equal }) {
      await tap('page-forms');
      const id = await one('radiogroup', 'Plan', EXACT);
      const group = await ax(id);
      equal([id, group.role, group.name, group.description], ['forms-plan', 'radiogroup', 'Plan', 'You can change it later.'], 'the radio group');
      const all = await elements();
      const inside = (element) => { for (let at = all.find((other) => other.i === element.parent); at; at = all.find((other) => other.i === at.parent)) if (at.i === group.i) return true; return false; };
      equal(all.filter((element) => inside(element) && element.role === 'radio').map((element) => [element.name, element.states?.disabled ?? false]), [['Free', false], ['Pro', false], ['Team', true], ['Enterprise', false]], 'the radios in the group');
      equal([(await ax('forms-plan-enterprise')).description, (await ax('forms-plan-pro')).description ?? ''], ['For large teams.', ''], 'the description of the radio named Enterprise, and of Pro, which has none');
      equal(await findings(), [], 'findings');
    },
  },
  {
    name: 'Radio group label named Plan focuses the checked radio when pressed',
    async run({ tap, pressText, focusedId, equal }) {
      await tap('page-forms-pro');
      await pressText('Plan');
      equal(await focusedId(), 'forms-plan-pro', 'the focus after a press on the label Plan');
    },
  },
  {
    name: 'Radio group label named Plan focuses the first enabled radio when nothing is checked',
    async run({ tap, pressText, focusedId, equal }) {
      await tap('page-forms');
      await pressText('Plan');
      equal(await focusedId(), 'forms-plan-free', 'the focus after a press on the label Plan');
    },
  },
  {
    name: 'Radio group whose radios each have their own label keeps one Tab stop, checks by label and arrow keys, and is named by its label',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, pressText, one, ax, focusedId, visible, equal }) {
      await tap('page-field-radios');
      for (const name of ['Small', 'Medium', 'Large']) equal(await visible(await one('radio', name, EXACT)), true, `the radio named ${name}, visible`);
      equal(await one('radiogroup', 'Size'), 'sizes', 'the radio group named Size');
      const checked = async () => Promise.all(['Small', 'Medium', 'Large'].map(async (name) => (await ax(await one('radio', name, EXACT))).states.checked ?? false));
      for (const [index, name] of ['Small', 'Medium', 'Large'].entries()) {
        await pressText(name);
        equal(await checked(), [0, 1, 2].map((k) => k === index), `the radios after a click on the label ${name}`);
      }
    },
  },
  {
    name: 'Radio group whose radios each have their own label takes Tab on the first and arrow keys check the next',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, ax, focusedId, equal }) {
      await tap('page-field-radios');
      await focusNamed('button', 'Before');
      await keyFocused('sizes-before', 'Tab');
      equal([await one('radio', 'Small', EXACT), await focusedId()], ['sizes-small', 'sizes-small'], 'the radio named Small after Tab from Before');
      await keyAtFocus('Tab');
      equal([await one('button', 'After'), await focusedId()], ['sizes-after', 'sizes-after'], 'the button named After after another Tab');
      await focusNamed('button', 'Before');
      await keyFocused('sizes-before', 'Tab');
      await keyAtFocus('ArrowDown');
      equal([await focusedId(), (await ax('sizes-medium')).states.checked], ['sizes-medium', true], 'the radio named Medium after ArrowDown');
      await keyAtFocus('ArrowDown');
      equal((await ax('sizes-large')).states.checked, true, 'the radio named Large after ArrowDown');
      await keyAtFocus('ArrowUp');
      equal((await ax('sizes-medium')).states.checked, true, 'the radio named Medium after ArrowUp');
    },
  },
  {
    name: 'Radio disabled from the start, first in its group, gives its Tab stop to the next',
    async run({ tap, press, focusNamed, keyFocused, one, ax, focusedId, equal }) {
      await tap('page-field-radios-disabled');
      equal((await ax(await one('radio', 'Small', EXACT))).states.disabled, true, 'the radio named Small, disabled from the start');
      await focusNamed('button', 'Before');
      await keyFocused('sizes-before', 'Tab');
      equal([await one('radio', 'Medium', EXACT), await focusedId()], ['sizes-medium', 'sizes-medium'], 'the radio named Medium after Tab from Before');
    },
  },
  {
    name: 'Radio disabled after it renders gives its Tab stop to the next',
    async run({ tap, press, focusNamed, keyFocused, one, ax, focusedId, equal }) {
      await tap('page-field-radios');
      await press('button', 'Disable Small');
      equal((await ax(await one('radio', 'Small', EXACT))).states.disabled, true, 'the radio named Small after Disable Small');
      await focusNamed('button', 'Before');
      await keyFocused('sizes-before', 'Tab');
      equal([await one('radio', 'Medium', EXACT), await focusedId()], ['sizes-medium', 'sizes-medium'], 'the radio named Medium after Tab from Before');
    },
  },
  {
    name: 'Radio group whose checked radio is disabled keeps one Tab stop on an enabled radio when Tab enters it',
    async run({ tap, press, pressText, focusNamed, keyFocused, keyAtFocus, ax, focusedId, equal }) {
      await tap('page-field-radios');
      await pressText('Small');
      await press('button', 'Disable Small');
      equal([(await ax('sizes-small')).states.checked, (await ax('sizes-small')).states.disabled], [true, true], 'the radio named Small, checked and disabled');
      await focusNamed('button', 'Before');
      await keyFocused('sizes-before', 'Tab');
      equal(await focusedId(), 'sizes-medium', 'the radio named Medium after Tab from Before');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'sizes-after', 'the button named After after another Tab');
    },
  },
  {
    name: 'Radio group whose checked radio is disabled keeps one Tab stop on an enabled radio when Shift+Tab enters it',
    async run({ tap, press, pressText, focusNamed, keyFocused, keyAtFocus, focusedId, equal }) {
      await tap('page-field-radios');
      await pressText('Small');
      await press('button', 'Disable Small');
      await focusNamed('button', 'After');
      await keyFocused('sizes-after', 'Shift+Tab');
      equal(await focusedId(), 'sizes-large', 'the radio named Large after Shift+Tab from After');
      await keyAtFocus('Shift+Tab');
      equal(await focusedId(), 'sizes-before', 'the button named Before after another Shift+Tab');
    },
  },
  {
    name: 'Radio disabled after it renders takes its Tab stop back once enabled again',
    async run({ tap, press, focusNamed, keyFocused, one, ax, focusedId, equal }) {
      await tap('page-field-radios');
      await press('button', 'Disable Small');
      equal((await ax(await one('radio', 'Small', EXACT))).states.disabled, true, 'the radio named Small after Disable Small');
      await press('button', 'Disable Small');
      equal((await ax(await one('radio', 'Small', EXACT))).states.disabled ?? false, false, 'the radio named Small after Disable Small again');
      await focusNamed('button', 'Before');
      await keyFocused('sizes-before', 'Tab');
      equal([await one('radio', 'Small', EXACT), await focusedId()], ['sizes-small', 'sizes-small'], 'the radio named Small after Tab from Before');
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
    name: 'Radio group label and option labels act on a script click with no pointer events',
    async run({ tap, focus, focusedId, ax, evaluate, equal }) {
      await tap('page-forms');
      const click = (testId) => evaluate(`document.querySelector('[data-testid="${testId}"]').click()`);
      await focus('forms-before');
      await click('forms-plan-label');
      equal(await focusedId(), 'forms-plan-free', 'the focus after a script click on the label Plan with nothing checked');
      await focus('forms-before');
      await click('forms-plan-enterprise-label');
      equal([await focusedId(), (await ax('forms-plan-enterprise')).states.checked], ['forms-plan-enterprise', true], 'the radio named Enterprise after a script click on its label');
    },
  },
  {
    name: 'Radio option label activates once per touch, mouse click or script click',
    async run({ tap, mouseAt, boxOf, evaluate, text, equal }) {
      await tap('page-forms-cancel');
      await tap('forms-plan-pro-label');
      equal(await text('forms-changes'), '1', 'the changes reported after one touch on the label Pro');
      const box = await boxOf('forms-plan-pro-label');
      await mouseAt(box.x + 2, box.y + box.height / 2);
      equal(await text('forms-changes'), '2', 'the changes reported after one mouse click on it');
      await evaluate(`document.querySelector('[data-testid="forms-plan-pro-label"]').click()`);
      equal(await text('forms-changes'), '3', 'the changes reported after one script click on it');
    },
  },
  {
    name: 'Radio group whose checked radio is disabled leaves another group with a similar ID alone',
    async run({ tap, pressText, press, ax, text, equal }) {
      await tap('page-radio-isolation');
      await pressText('Small');
      await pressText('Red');
      await press('button', 'Disable Small');
      equal([(await ax('pair-small')).states.checked, (await ax('pair-small-alone-red')).states.checked, await text('pair-values')], [true, true, 'small/red'], 'Small and Red, and what their callers hold, after Disable Small');
      await pressText('Blue');
      equal([(await ax('pair-small')).states.checked, (await ax('pair-small-alone-blue')).states.checked, await text('pair-values')], [true, true, 'small/blue'], 'Small and Blue, and what their callers hold, after a press on Blue');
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
    name: 'Alert Dialog has no layout finding at the largest text size',
    async run({ tap, focus, keyAtFocus, largestText, equal }) {
      await tap('open');
      equal(await largestText('the alert dialog Continue?'), [], 'largest text size findings with the alert dialog Continue? open');
      await keyAtFocus('Escape');
      await tap('open-project');
      equal(await largestText('the alert dialog Delete project?'), [], 'largest text size findings with the alert dialog Delete project? open');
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
    name: 'Menu has no clipped or overflowing layout at the largest text size',
    async run({ tap, press, largestText, evaluate, equal }) {
      const judged = (lines) => lines.filter((line) => !/^\s+overlap\s/.test(line));
      await tap('page-menu');
      await press('button', 'File', EXACT);
      equal(judged(await largestText('the menu File')), [], 'largest text size findings other than the open menu overlapping the page, with the menu File open');
      equal(await evaluate(`(() => { const r = document.querySelector('[data-testid="menu-file"]').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })()`), true, 'the menu File inside the viewport\'s width');
    },
  },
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
    name: 'Toast page has no layout finding at the largest text size without toasts, other than its visually hidden live regions',
    async run({ tap, largestText, equal }) {
      const judged = (lines) => lines.filter((line) => !/^\s+clipped\s+toasts-(polite|assertive) /.test(line));
      await tap('page-toast');
      equal(judged(await largestText('the toast page')), [], 'largest text size findings on the toast page without toasts, other than the live regions clipping their text');
    },
  },
  {
    name: 'Toast has no layout finding at the largest text size, with toasts of every kind, focused or not, other than the toasts lying over the page',
    async run({ tap, press, keyAtPage, largestText, equal }) {
      const judged = (lines) => lines.filter((line) => !/^\s+clipped\s+toasts-(polite|assertive) /.test(line) && !/^\s+overlap\s+(?!toasts)/.test(line));
      await tap('page-toast');
      for (const name of ['Show toast', 'Show success', 'Show error']) await press('button', name, EXACT);
      equal(judged(await largestText('the toast page with three toasts')), [], 'largest text size findings with three toasts, other than page content under them and the live regions clipping their text');
      await keyAtPage('F6');
      equal(judged(await largestText('the toast page with a toast focused')), [], 'largest text size findings with a toast focused, other than page content under the toasts and the live regions clipping their text');
    },
  },
  {
    name: 'Radio group has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-forms-pro');
      equal(await largestText('the forms page'), [], 'largest text size findings on the forms page');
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
    name: 'Largest text size: the field radios page has no layout finding',
    async run({ tap, press, largestText, equal }) {
      await tap('page-field-radios');
      equal((await largestText('the field radios page')), [], 'largest text size findings on the field radios page');
    },
  },
  {
    name: 'Largest text size: the form page has no layout finding',
    async run({ tap, press, largestText, equal }) {
      await tap('page-form');
      equal((await largestText('the form page')), [], 'largest text size findings on the form page');
    },
  },
  {
    name: 'Largest text size: the label page has no layout finding',
    async run({ tap, press, largestText, equal }) {
      await tap('page-label');
      equal((await largestText('the label page')), [], 'largest text size findings on the label page');
    },
  },
  {
    name: 'Largest text size: the OTP Input page has no layout finding',
    async run({ tap, press, largestText, equal }) {
      await tap('page-otp-input');
      equal((await largestText('the OTP Input page')), [], 'largest text size findings on the OTP Input page');
    },
  },
  {
    name: 'Largest text size: the menu Edit has no layout finding',
    async run({ tap, press, largestText, equal }) {
      await tap('page-menu-cases');
      await press('button', 'Edit', EXACT);
      equal((await largestText('the menu Edit')).filter((line) => !/^\s+overlap\s/.test(line)), [], 'largest text size findings other than the open menu overlapping the page, with the menu Edit open');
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
    name: 'Button with only an icon is a button named by its label, with the icon hidden from assistive technology',
    async run({ ax, exposed, attribute, named, findings, equal }) {
      equal(pick(await ax('rename-session'), ['role', 'name']), { role: 'button', name: 'Rename session' }, 'the icon button');
      equal(await named('button', 'Rename session', EXACT), ['rename-session'], 'the buttons named Rename session');
      equal(await attribute('rename-session', 'aria-label'), 'Rename session', 'the icon button aria-label');
      equal(await exposed('rename-session-icon'), false, 'the icon in the accessibility tree');
      equal(await attribute('save', 'aria-label'), null, 'the aria-label of a button that shows its label');
      equal(pick(await ax('save'), ['role', 'name']), { role: 'button', name: 'Save' }, 'the text button');
      equal(await findings(), [], 'findings with the icon button');
    },
  },
  {
    name: 'Button keeps the look of a native button, with or without a command',
    async run({ evaluate, equal }) {
      const look = (testId) => evaluate(`(() => { const s = getComputedStyle(document.querySelector('[data-testid="${testId}"]')); return [s.minWidth, s.minHeight, s.borderTopStyle, s.borderTopLeftRadius, s.paddingTop, s.backgroundColor]; })()`);
      const native = await look('finish');
      equal(await look('save'), native, 'the look of the Button named Save beside the native button Finish request');
      equal(await look('review-button'), native, 'the look of the Button with a command beside the native button Finish request');
      const frame = (testId) => evaluate(`(() => { const s = getComputedStyle(document.querySelector('[data-testid="${testId}"]')); return [s.minWidth, s.minHeight, s.borderTopStyle, s.borderTopLeftRadius]; })()`);
      equal(await look('rename-session'), await look('raw-rename'), 'the look of the icon Button named Rename session beside a native button holding the same symbol');
      equal((await frame('rename-session')).slice(0, 3), ['36px', '36px', 'solid'], 'the minimum size and border of the icon Button');
      equal(await frame('review-pending'), (await frame('finish')), 'the frame of the pending Button with a command beside the native button Finish request');
    },
  },
  {
    name: 'Button with a command keeps focus when it turns pending, opens nothing meanwhile, and opens its dialog once it settles',
    async run({ focus, keyAtFocus, focusedId, evaluate, equal }) {
      const open = () => evaluate(`document.querySelector('[data-testid="review"]').open`);
      const toggle = () => evaluate(`document.querySelector('[data-testid="toggle-review-busy"]').click()`);
      await focus('review-busy');
      await toggle();
      equal([await focusedId(), await evaluate(`document.querySelector('[data-testid="review-busy"]').getAttribute('aria-busy')`)], ['review-busy', 'true'], 'the focus and aria-busy once the Button turned pending');
      await keyAtFocus('Enter');
      equal([await open(), await focusedId()], [false, 'review-busy'], 'the dialog and the focus after Enter while pending');
      await toggle();
      equal(await focusedId(), 'review-busy', 'the focus once the Button settled');
      await keyAtFocus('Enter');
      equal([await open(), await focusedId()], [true, 'review-cancel'], 'the dialog and the focus after Enter once settled');
      await keyAtFocus('Escape');
      equal(await focusedId(), 'review-busy', 'the focus once the dialog closed');
    },
  },
  {
    name: 'Button with a command names its dialog, and a pending one keeps it closed and says it is busy',
    async run({ attribute, ax, tap, mouseClickOn, focusedId, evaluate, equal }) {
      equal([await attribute('review-button', 'commandfor'), await attribute('review-button', 'command')], ['review', 'show-modal'], 'the command button attributes');
      equal([await attribute('save', 'commandfor'), await attribute('save', 'command')], [null, null], 'the command attributes of a button with none');
      equal([await attribute('review-pending', 'commandfor'), await attribute('review-pending', 'command')], ['', 'show-modal'], 'the command attributes of the pending command button');
      equal(pick(await ax('review-pending'), ['role', 'name']), { role: 'button', name: 'Pending command button' }, 'the pending command button');
      equal(await attribute('review-pending', 'aria-busy'), 'true', 'aria-busy on the pending command button');
      await tap('review-pending');
      equal([await evaluate(`document.querySelector('[data-testid="review"]').open`), await focusedId()], [false, 'review-pending'], 'the dialog and the focus after a press on the pending command button');
      await mouseClickOn('review-disabled');
      equal(await evaluate(`document.querySelector('[data-testid="review"]').open`), false, 'the dialog after a mouse press on the disabled command button');
      await tap('review-button');
      equal([await evaluate(`document.querySelector('[data-testid="review"]').open`), await focusedId()], [true, 'review-cancel'], 'the dialog and the focus after a press on the command button');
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
    name: 'Toast shows its title, description and action in the Notifications region',
    async run({ tap, press, one, namedIn, visible, ax, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      const toast = await one('listitem', 'Event created');
      equal(await visible(toast), true, 'the toast named Event created shown');
      const region = await one('region', 'Notifications');
      equal((await namedIn(region, 'listitem', '')).length, 1, 'the toasts in the region named Notifications');
      equal((await ax(toast)).description, 'Sunday, December 3 at 9:00 AM', 'the description of the toast');
      equal(await visible(await one('button', 'Undo')), true, 'the button named Undo shown');
      equal((await namedIn(toast, 'button', 'Undo')).length, 1, 'the button named Undo in the toast');
    },
  },
  {
    name: 'Toast shows the newest toast first',
    async run({ tap, press, one, namedIn, ax, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await press('button', 'Show success', EXACT);
      const items = await namedIn(await one('region', 'Notifications'), 'listitem', '');
      equal(items.length, 2, 'the toasts in the region');
      equal((await ax(items[0])).name, 'Changes saved', 'the name of the first toast');
    },
  },
  {
    name: 'Toast region sits on its side and alignment',
    async run({ tap, press, one, attribute, boxOf, equal }) {
      await tap('page-toast-top-start');
      await press('button', 'Show success', EXACT);
      const box = await boxOf(await one('listitem', 'Changes saved'));
      equal([box.y < 100, box.x < 100], [true, true], `the toast near the top start corner, at ${box.x}, ${box.y}`);
    },
  },
  {
    name: 'Toast region shows above the page, in the top layer',
    async run({ tap, press, one, visible, evaluate, equal }) {
      await tap('page-toast');
      await press('button', 'Show success', EXACT);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast named Changes saved shown');
      equal(await evaluate(`document.querySelector('[data-testid="toasts"]').matches(':popover-open')`), true, 'the region open in the top layer');
    },
  },
  {
    name: 'Toast of the loading type stays, and its caller updates it in place to the result',
    async run({ tap, press, one, named, visible, wait, equal }) {
      await tap('page-toast-400');
      await press('button', 'Save with promise', EXACT);
      equal(await visible(await one('listitem', 'Saving…')), true, 'the toast named Saving… once shown');
      await wait(300);
      equal(await visible(await one('listitem', 'Saved')), true, 'the toast named Saved once its caller updates it, past the page duration of 400 ms for the loading toast');
      equal((await named('listitem', '')).length, 1, 'the toasts after the update');
    },
  },
  {
    name: 'Toast with the ID of one showing updates it in place',
    async run({ tap, press, one, namedIn, visible, equal }) {
      await tap('page-toast');
      await press('button', 'Show Uploading', EXACT);
      await press('button', 'Show Uploaded', EXACT);
      equal(await visible(await one('listitem', 'Uploaded')), true, 'the toast named Uploaded shown');
      equal((await namedIn(await one('region', 'Notifications'), 'listitem', '')).length, 1, 'the toasts in the region');
    },
  },
  {
    name: 'Toast closes after its duration, and one that lasts forever stays',
    async run({ tap, press, one, named, visible, wait, equal }) {
      await tap('page-toast-400');
      await press('button', 'Show success', EXACT);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast named Changes saved shown');
      await wait(400);
      equal(await named('listitem', 'Changes saved'), [], 'the toast 400 ms after it showed');
      await tap('toast-back');
      await tap('page-toast-300');
      await press('button', 'Show Stays forever', EXACT);
      await wait(800);
      equal(await visible(await one('listitem', 'Stays')), true, 'the toast named Stays 800 ms later');
    },
  },
  {
    name: 'Toast closes on its Dismiss button',
    async run({ tap, press, pressIn, one, named, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await pressIn(await one('listitem', 'Event created'), 'button', 'Dismiss');
      equal(await named('listitem', 'Event created'), [], 'the toast named Event created after Dismiss');
    },
  },
  {
    name: 'Toast runs its action and closes',
    async run({ tap, press, pressIn, one, named, lastAction, text, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await pressIn(await one('listitem', 'Event created'), 'button', 'Undo');
      equal(await named('listitem', 'Event created'), [], 'the toast named Event created after Undo');
      equal(await lastAction(), 'action:Undo', 'the last action');
      equal(await text('toast-acts'), '1', 'the action calls after one press on Undo');
    },
  },
  {
    name: 'Toast closes on Escape while focused, unless it cannot be dismissed',
    async run({ tap, press, one, named, visible, focusNamed, keyAtPage, equal }) {
      await tap('page-toast');
      await press('button', 'Show success', EXACT);
      await focusNamed('listitem', 'Changes saved');
      await keyAtPage('Escape');
      equal(await named('listitem', 'Changes saved'), [], 'the toast named Changes saved after Escape');
      await press('button', 'Show Required', EXACT);
      await focusNamed('listitem', 'Required');
      await keyAtPage('Escape');
      equal(await visible(await one('listitem', 'Required')), true, 'the toast named Required after Escape');
    },
  },
  {
    name: 'Toast pauses its timer while the pointer is over the region, and resumes when it leaves',
    async run({ tap, press, one, named, visible, hover, mouseAt, wait, equal }) {
      await tap('page-toast-600');
      await press('button', 'Show success', EXACT);
      await hover(await one('listitem', 'Changes saved'));
      await wait(1000);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast named Changes saved after 1000 ms under the pointer');
      await mouseAt(0, 0);
      await wait(600);
      equal(await named('listitem', 'Changes saved'), [], 'the toast 600 ms after the pointer left');
    },
  },
  {
    name: 'Toast pauses its timer while focus is in the region',
    async run({ tap, press, one, named, visible, focusNamed, wait, equal }) {
      await tap('page-toast-600');
      await press('button', 'Show success', EXACT);
      await focusNamed('listitem', 'Changes saved');
      await wait(1000);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast named Changes saved after 1000 ms with focus on it');
      await focusNamed('button', 'After', EXACT);
      await wait(600);
      equal(await named('listitem', 'Changes saved'), [], 'the toast 600 ms after focus left');
    },
  },
  {
    name: 'Toast region takes focus to the newest toast on F6, and back on F6 again',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Changes saved'), 'the focus after F6');
      await keyAtPage('F6');
      equal(await focusedId(), await one('button', 'Before', EXACT), 'the focus after F6 again');
    },
  },
  {
    name: 'Toast region takes the shortcut it is given and names it, and none turns it off',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, attribute, equal }) {
      await tap('page-toast-alt-t');
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('Alt+KeyT');
      equal(await focusedId(), await one('listitem', 'Changes saved'), 'the focus after Alt+T');
      equal(await attribute(await one('region', 'Notifications'), 'aria-keyshortcuts'), 'Alt+T', 'aria-keyshortcuts on the region');
      await tap('toast-back');
      await tap('page-toast');
      await press('button', 'Show success', EXACT);
      equal(await attribute(await one('region', 'Notifications'), 'aria-keyshortcuts'), 'F6', 'aria-keyshortcuts on the region by default');
      await tap('toast-back');
      await tap('page-toast-no-shortcut');
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('button', 'Before', EXACT), 'the focus after F6 with no shortcut');
    },
  },
  {
    name: 'Toast moves focus to the next toast when the focused one closes, then back where it came from',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Changes saved'), 'the focus after F6');
      await keyAtPage('Escape');
      equal(await focusedId(), await one('listitem', 'Event created'), 'the focus after Escape');
      await keyAtPage('Escape');
      equal(await focusedId(), await one('button', 'Before', EXACT), 'the focus after Escape on the last toast');
      await press('button', 'Show toast', EXACT);
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      await focusNamed('listitem', 'Event created');
      await keyAtPage('Escape');
      equal(await focusedId(), await one('listitem', 'Changes saved'), 'the focus after Escape on the oldest toast, with a newer one before it');
    },
  },
  {
    name: 'Toast region shows only as many toasts as it may, and the rest wait for room',
    async run({ tap, press, pressIn, one, named, namedIn, visible, equal }) {
      await tap('page-toast-max-2');
      for (const title of ['One', 'Two', 'Three']) await press('button', `Show ${title}`, EXACT);
      equal((await namedIn(await one('region', 'Notifications'), 'listitem', '')).length, 2, 'the toasts in the region');
      equal(await named('listitem', 'One', EXACT), [], 'the toast named One while two show');
      await pressIn(await one('listitem', 'Three'), 'button', 'Dismiss');
      equal(await visible(await one('listitem', 'One', EXACT)), true, 'the toast named One once Three is dismissed');
    },
  },
  {
    name: 'Toast closed and then updated by its caller stays closed, and the caller hears it was gone',
    async run({ tap, press, pressIn, one, named, lastAction, wait, equal }) {
      await tap('page-toast');
      await press('button', 'Save with promise', EXACT);
      await press('button', 'Dismiss all', EXACT);
      await wait(600);
      equal(await named('listitem', ''), [], 'the toasts after the loading toast closed and its update came');
      await press('button', 'Show Gone', EXACT);
      await pressIn(await one('listitem', 'Gone'), 'button', 'Dismiss');
      await press('button', 'Update Gone after it closed', EXACT);
      await wait(200);
      equal(await named('listitem', 'Back'), [], 'the toast named Back after the update');
      equal(await lastAction(), 'update after close: false', 'whether the toast was still there');
    },
  },
  {
    name: 'Toast pauses its timer while the window has no focus or the page is hidden, each on its own',
    async run({ tap, press, one, named, visible, prefer, focusNamed, wait, equal }) {
      await tap('page-toast-500');
      await press('button', 'Show success', EXACT);
      await prefer({ 'has-focus': 'false' });
      await wait(900);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast after 900 ms without the window focus');
      await prefer({ 'has-focus': 'true' });
      await wait(500);
      equal(await named('listitem', 'Changes saved'), [], 'the toast 500 ms after the window took focus back');
      await press('button', 'Show success', EXACT);
      await prefer({ 'visibility-state': 'hidden' });
      await wait(900);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast after 900 ms with the page hidden');
      await prefer({ 'visibility-state': 'visible' });
      await wait(500);
      equal(await named('listitem', 'Changes saved'), [], 'the toast 500 ms after the page showed again');
      await press('button', 'Show success', EXACT);
      await focusNamed('listitem', 'Changes saved');
      await prefer({ 'has-focus': 'false' });
      await prefer({ 'has-focus': 'true' });
      await wait(900);
      equal(await visible(await one('listitem', 'Changes saved')), true, 'the toast with focus in the region after the window took focus back');
    },
  },
  {
    name: 'Toast region leaves F6 to the browser while it has no toasts',
    async run({ tap, evaluate, equal }) {
      await tap('page-toast');
      const prevented = await evaluate(`(() => {
        let prevented = false;
        window.addEventListener('keydown', (event) => (prevented = event.defaultPrevented));
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'F6', bubbles: true, cancelable: true }));
        return prevented;
      })()`);
      equal(prevented, false, 'whether F6 was prevented with no toasts');
    },
  },
  {
    name: 'Toast region has no findings without toasts, with toasts of every kind, or with a toast focused',
    async run({ tap, press, one, namedIn, keyAtPage, focusedId, findings, equal }) {
      await tap('page-toast');
      equal(await findings(), [], 'findings without toasts');
      for (const name of ['Show toast', 'Show success', 'Show error']) await press('button', name, EXACT);
      equal((await namedIn(await one('region', 'Notifications'), 'listitem', '')).length, 3, 'the toasts in the region');
      equal(await findings(), [], 'findings with toasts of every kind');
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Upload failed'), 'the focus after F6');
      equal(await findings(), [], 'findings with a toast focused');
    },
  },
  {
    name: 'Toast is named by its title and described by its description',
    async run({ tap, press, one, namedIn, ax, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      const [toast] = await namedIn(await one('region', 'Notifications'), 'listitem', 'Event created');
      equal(pick(await ax(toast), ['role', 'name', 'description']), { role: 'listitem', name: 'Event created', description: 'Sunday, December 3 at 9:00 AM' }, 'the toast');
    },
  },
  {
    name: 'Toast region exposes a list of toasts, each with its text and buttons, newest first',
    async run({ tap, press, elements, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await press('button', 'Show error', EXACT);
      const all = await elements();
      const start = all.findIndex((element) => element.role === 'region' && element.name === 'Notifications');
      equal(start >= 0, true, 'the region named Notifications');
      const inside = all.slice(start + 1).filter((element) => (element.testId ?? '').startsWith('toasts') && element.role !== 'generic').map((element) => [element.role, element.name]);
      equal(inside, [['list', ''], ['listitem', 'Upload failed'], ['StaticText', 'Upload failed'], ['StaticText', 'The file is too large.'], ['button', 'Dismiss'], ['listitem', 'Event created'], ['StaticText', 'Event created'], ['StaticText', 'Sunday, December 3 at 9:00 AM'], ['button', 'Undo'], ['button', 'Dismiss']], 'the list, toasts, their text and buttons in the region');
    },
  },
  {
    name: 'Toast caller can tell whether a toast it would update is still there',
    async run({ tap, press, pressIn, one, lastAction, equal }) {
      await tap('page-toast');
      await press('button', 'Show Gone', EXACT);
      await pressIn(await one('listitem', 'Gone'), 'button', 'Dismiss');
      await press('button', 'Update Gone after it closed', EXACT);
      equal(await lastAction(), 'update after close: false', 'whether the toast was still there');
    },
  },
  {
    name: 'Toast beyond the visible count keeps all its time until it shows',
    async run({ tap, press, one, named, visible, wait, equal }) {
      await tap('page-toast-max-1');
      await press('button', 'Show First', EXACT);
      await press('button', 'Show Second', EXACT);
      equal(await named('listitem', 'First'), [], 'the toast named First while Second shows');
      await wait(1500);
      equal(await visible(await one('listitem', 'First')), true, 'the toast named First once Second expires');
      await wait(1000);
      equal(await visible(await one('listitem', 'First')), true, 'the toast named First 1000 ms after it showed');
    },
  },
  {
    name: 'Toast region is no Notifications landmark while it has no toasts',
    async run({ tap, press, named, equal }) {
      await tap('page-toast');
      equal(await named('region', 'Notifications'), [], 'the region before any toast');
      await press('button', 'Show success', EXACT);
      equal((await named('region', 'Notifications')).length, 1, 'the region with a toast');
      await press('button', 'Dismiss all', EXACT);
      equal(await named('region', 'Notifications'), [], 'the region once every toast is dismissed');
    },
  },
  {
    name: 'Toast moves focus to the next toast when one focused by a mouse press closes',
    async run({ tap, press, pressIn, one, mouseClickOn, namedIn, focusedId, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      await press('button', 'Show success', EXACT);
      const [dismiss] = await namedIn(await one('listitem', 'Changes saved'), 'button', 'Dismiss');
      await mouseClickOn(dismiss);
      equal(await focusedId(), await one('listitem', 'Event created'), 'the focus after a mouse press on Dismiss');
    },
  },
  {
    name: 'Toast announcements have live regions before the first toast, polite with its title and description, and assertive for an error',
    async run({ tap, press, count, evaluate, wait, equal }) {
      await tap('page-toast');
      equal([await count('[aria-live="polite"]:not([data-testid$="-error"])'), await count('[aria-live="assertive"]')], [1, 1], 'the polite and assertive live regions');
      const text = (which) => evaluate(`document.querySelector('[data-testid="toasts-${which}"]').textContent`);
      equal(await text('polite'), '', 'the polite region before any toast');
      equal([await evaluate(`document.querySelector('[data-testid="toasts-polite"]').getAttribute('aria-live')`), await evaluate(`document.querySelector('[data-testid="toasts-assertive"]').getAttribute('aria-live')`)], ['polite', 'assertive'], 'aria-live on the live regions');
      await press('button', 'Show toast', EXACT);
      await wait(200);
      equal(await text('polite'), 'Event created. Sunday, December 3 at 9:00 AM', 'the polite region 200 ms after Show toast');
      await press('button', 'Show error', EXACT);
      await wait(200);
      equal(await text('assertive'), 'Upload failed. The file is too large.', 'the assertive region 200 ms after Show error');
    },
  },
  {
    name: 'Toast announcements clear the polite region and write it again when the same toast shows after the first expired',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => {
        window.__heard = { polite: [], assertive: [] };
        for (const which of ['polite', 'assertive']) {
          const region = document.querySelector('[data-testid="toasts-' + which + '"]');
          new MutationObserver(() => window.__heard[which].push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
        }
      })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast-400');
      await watch();
      await press('button', 'Show success', EXACT);
      await wait(600);
      await press('button', 'Show success', EXACT);
      await wait(200);
      equal((await heard()).polite, ['Changes saved', '', 'Changes saved'], 'the polite region as the same toast shows again after the first expired');
    },
  },
  {
    name: 'Toast announcements write the same polite text again after an error in between',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => {
        window.__heard = { polite: [], assertive: [] };
        for (const which of ['polite', 'assertive']) {
          const region = document.querySelector('[data-testid="toasts-' + which + '"]');
          new MutationObserver(() => window.__heard[which].push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
        }
      })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast-400');
      await watch();
      await press('button', 'Show success', EXACT);
      await wait(200);
      await press('button', 'Show error', EXACT);
      await wait(200);
      await press('button', 'Show success', EXACT);
      await wait(200);
      equal((await heard()).polite, ['Changes saved', '', 'Changes saved'], 'the polite region as the same text comes again after an error');
      equal((await heard()).assertive, ['Upload failed. The file is too large.'], 'the assertive region with the error between');
    },
  },
  {
    name: 'Toast announcements clear the assertive region and write it again for the same error',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => {
        window.__heard = { polite: [], assertive: [] };
        for (const which of ['polite', 'assertive']) {
          const region = document.querySelector('[data-testid="toasts-' + which + '"]');
          new MutationObserver(() => window.__heard[which].push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
        }
      })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast-400');
      await watch();
      await press('button', 'Show error', EXACT);
      await wait(200);
      await press('button', 'Show error', EXACT);
      await wait(200);
      equal((await heard()).assertive, ['Upload failed. The file is too large.', '', 'Upload failed. The file is too large.'], 'the assertive region as the same error comes twice');
    },
  },
  {
    name: 'Toast announcements write an update again, even with the same text',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => {
        window.__heard = { polite: [], assertive: [] };
        for (const which of ['polite', 'assertive']) {
          const region = document.querySelector('[data-testid="toasts-' + which + '"]');
          new MutationObserver(() => window.__heard[which].push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
        }
      })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast-400');
      await watch();
      await press('button', 'Show Uploading', EXACT);
      await wait(200);
      await press('button', 'Show Uploaded', EXACT);
      await wait(200);
      await press('button', 'Show Uploaded', EXACT);
      await wait(200);
      equal((await heard()).polite, ['Uploading', '', 'Uploaded', '', 'Uploaded'], 'the polite region as a toast is updated, then updated with the same text');
    },
  },
  {
    name: 'Toast announcements read toasts that arrive together as one, the newest first, without replacing the first before it is written',
    async run({ tap, press, wait, evaluate, equal }) {
      await tap('page-toast');
      await evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      await press('button', 'Show Saved', EXACT);
      await press('button', 'Show Synced', EXACT);
      await wait(200);
      equal(await evaluate(`document.querySelector('[data-testid="toasts-polite"]').textContent`), 'Synced. Saved', 'the polite region once both toasts are in');
      equal(await evaluate('window.__heard'), ['Synced. Saved'], 'every text the polite region held');
    },
  },
  {
    name: 'Toast announcements write a toast updated before its text is written once, with the new text',
    async run({ tap, press, wait, named, evaluate, equal }) {
      const watch = () => evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast');
      await watch();
      await press('button', 'Update Uploading before it is read', EXACT);
      await wait(300);
      equal(await heard(), ['Uploaded'], 'every text the polite region held');
    },
  },
  {
    name: 'Toast announcements write nothing for a toast dismissed before its text is written',
    async run({ tap, press, wait, named, evaluate, equal }) {
      const watch = () => evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast');
      await watch();
      await press('button', 'Add Flash and dismiss it at once', EXACT);
      await wait(300);
      equal([await heard(), await named('listitem', '')], [[], []], 'every text the polite region held, and the toasts');
    },
  },
  {
    name: 'Toast announcements write nothing for a toast that expired before its text is written',
    async run({ tap, press, wait, named, evaluate, equal }) {
      const watch = () => evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast');
      await watch();
      await press('button', 'Show Brief', EXACT);
      await wait(300);
      equal([await heard(), await named('listitem', 'Brief')], [[], []], 'every text the polite region held, and the toast named Brief');
    },
  },
  {
    name: 'Toast announcements write two toasts added 125 ms apart one after the other, whenever the frames run',
    async run({ tap, press, wait, named, evaluate, equal }) {
      const watch = () => evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast');
      await watch();
      await press('button', 'Add two toasts 125 ms apart', EXACT);
      await wait(600);
      equal(await heard(), ['Apart one', '', 'Apart two'], 'every text the polite region held');
    },
  },
  {
    name: 'Toast announcements write three toasts added 130 ms apart one after another',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast-max-6');
      await watch();
      await press('button', 'Add three toasts 130 ms apart', EXACT);
      await wait(1000);
      equal(await heard(), ['Spaced 1', '', 'Spaced 2', '', 'Spaced 3'], 'every text the polite region held');
    },
  },
  {
    name: 'Toast announcements write three toasts added 50 ms apart as one',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast-max-6');
      await watch();
      await press('button', 'Add three toasts 50 ms apart', EXACT);
      await wait(1000);
      equal(await heard(), ['Spaced 3. Spaced 2. Spaced 1'], 'every text the polite region held');
    },
  },
  {
    name: 'Toast announcements write six toasts added 90 ms apart as one batch up to 400 ms after the first, then the rest',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); })()`);
      const heard = () => evaluate('window.__heard');
      await tap('page-toast-max-6');
      await watch();
      await press('button', 'Add six toasts 90 ms apart', EXACT);
      await wait(1000);
      equal(await heard(), ['Spaced 5. Spaced 4. Spaced 3. Spaced 2. Spaced 1', '', 'Spaced 6'], 'every text the polite region held');
    },
  },
  {
    name: 'Toast focused when the caller adds another that pushes it out of view moves focus to the new one',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, evaluate, wait, equal }) {
      await tap('page-toast-max-1');
      await press('button', 'Show First', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'First'), 'the focus after F6');
      await evaluate(`document.querySelector('[data-testid="toast-second"]').click()`);
      await wait(17);
      equal(await focusedId(), await one('listitem', 'Second'), 'the focus once the caller added Second');
    },
  },
  {
    name: 'Toast focused when the caller dismisses it moves focus to the waiting toast it reveals',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, evaluate, wait, equal }) {
      await tap('page-toast-max-1');
      await press('button', 'Show First', EXACT);
      await press('button', 'Show Second', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Second'), 'the focus after F6');
      await evaluate(`document.querySelector('[data-testid="toast-dismiss-newest"]').click()`);
      await wait(17);
      equal(await focusedId(), await one('listitem', 'First'), 'the focus once the caller dismissed Second');
    },
  },
  {
    name: 'Toast focused when the caller dismisses it after another arrived above it moves focus to the toast it reveals',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, evaluate, wait, equal }) {
      const callerPress = (testId) => evaluate(`document.querySelector('[data-testid="${testId}"]').click()`);
      await tap('page-toast-max-2');
      await press('button', 'Show One', EXACT);
      await press('button', 'Show Two', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Two', EXACT), 'the focus after F6');
      await callerPress('toast-three');
      await wait(17);
      equal(await focusedId(), await one('listitem', 'Two', EXACT), 'the focus once the caller added Three');
      await callerPress('toast-dismiss-focused');
      await wait(17);
      equal(await focusedId(), await one('listitem', 'One', EXACT), 'the focus once the caller dismissed Two, revealing One');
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
    name: 'Toast updated after it expired but before a frame ran stays closed',
    async run({ tap, press, named, equal }) {
      await tap('page-toast');
      await press('button', 'Race an update past expiry', EXACT);
      equal(await named('listitem', 'Race'), [], 'the toasts named Race after an update 50 ms into a 40 ms toast');
    },
  },
  {
    name: 'Toast closed by Escape with one waiting moves focus to the toast that now shows',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, equal }) {
      await tap('page-toast-max-1');
      await press('button', 'Show First', EXACT);
      await press('button', 'Show Second', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Second'), 'the focus after F6');
      await keyAtPage('Escape');
      equal(await focusedId(), await one('listitem', 'First'), 'the focus after Escape, once First shows');
    },
  },
  {
    name: 'Toast focused when its caller removes it sends focus back where it came from, by one dismissal or all',
    async run({ tap, press, one, focusNamed, keyAtPage, focusedId, evaluate, wait, named, equal }) {
      const callerPress = (testId) => evaluate(`document.querySelector('[data-testid="${testId}"]').click()`);
      await tap('page-toast-600');
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Changes saved'), 'the focus after F6');
      await callerPress('toast-dismiss-newest');
      await wait(17);
      equal(await focusedId(), await one('button', 'Before', EXACT), 'the focus after the caller dismissed the focused toast');
      await press('button', 'Show toast', EXACT);
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      await callerPress('toast-dismiss-all');
      await wait(17);
      equal(await focusedId(), await one('button', 'Before', EXACT), 'the focus after the caller dismissed every toast');
      await press('button', 'Show success', EXACT);
      await wait(700);
      equal(await named('listitem', 'Changes saved'), [], 'a toast 700 ms after the focused toasts were removed');
    },
  },
  {
    name: 'Toast announcements wait while their caller holds them for its dialog, and are written once it releases them',
    async run({ tap, press, wait, elements, evaluate, equal }) {
      const polite = () => evaluate(`document.querySelector('[data-testid="toasts-polite"]').textContent`);
      await tap('page-toast');
      await press('button', 'Open dialog holding announcements', EXACT);
      await press('button', 'Notify while held', EXACT);
      await wait(400);
      equal(await polite(), '', 'the polite region 400 ms into the held dialog');
      await press('button', 'Close held', EXACT);
      await wait(200);
      equal(await polite(), 'Code sent. Check your email.', 'the polite region 200 ms after the dialog closed');
      equal((await elements()).some((element) => element.testId === 'toasts-polite'), true, 'the polite region in the accessibility tree then');
    },
  },
  {
    name: 'Toast announcements from a dialog that closes before they are written are written after it closes',
    async run({ tap, press, wait, elements, evaluate, equal }) {
      await tap('page-toast');
      await press('button', 'Open dialog', EXACT);
      await press('button', 'Notify from dialog', EXACT);
      await press('button', 'Close', EXACT);
      await wait(300);
      equal(await evaluate(`document.querySelector('[data-testid="toasts-polite"]').textContent`), 'Event created. Sunday, December 3 at 9:00 AM', 'the polite region 300 ms after the dialog closed');
      equal((await elements()).some((element) => element.testId === 'toasts-polite'), true, 'the polite region in the accessibility tree then');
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
    name: 'Toast IDs such as list, polite and shortcut make no element ID twice, and an element outside whose ID starts with the region ID is outside',
    async run({ tap, press, one, named, visible, focusNamed, wait, evaluate, equal }) {
      const twice = () => evaluate(`(() => { const ids = [...document.querySelectorAll('[id]')].map((el) => el.id); return [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))]; })()`);
      await tap('page-toast-600');
      for (const name of ['Show List', 'Show Polite', 'Show Shortcut']) await press('button', name, EXACT);
      equal(await twice(), [], 'element IDs used twice with toasts whose IDs are list, polite and shortcut');
      equal((await named('listitem', '')).length, 3, 'the toasts shown');
      await press('button', 'Dismiss all', EXACT);
      await press('button', 'Show success', EXACT);
      await focusNamed('listitem', 'Changes saved');
      await focusNamed('button', 'Outside the region', EXACT);
      await wait(600);
      equal(await named('listitem', 'Changes saved'), [], 'the toast 600 ms after focus moved to the element whose ID is toasts-outside');
    },
  },
  {
    name: 'Toast region and its live regions are out of the accessibility tree while a modal dialog is open, and back once it closes',
    async run({ tap, press, elements, wait, keyAtPage, evaluate, equal }) {
      await tap('page-toast');
      await press('button', 'Open dialog', EXACT);
      await press('button', 'Notify from dialog', EXACT);
      await wait(300);
      const exposed = async () => (await elements()).filter((element) => ['toasts', 'toasts-polite'].includes(element.testId)).map((element) => element.testId);
      equal(await evaluate(`document.querySelector('[data-testid="toasts-polite"]').textContent`), 'Event created. Sunday, December 3 at 9:00 AM', 'the polite region text under the dialog');
      equal(await exposed(), [], 'the region and the polite live region in the accessibility tree while the dialog is open');
      await press('button', 'Close', EXACT);
      equal((await exposed()).includes('toasts-polite'), true, 'the polite live region in the accessibility tree once the dialog closes');
    },
  },
  {
    name: 'Toast region is no live region itself, so nothing is read twice',
    async run({ tap, press, one, visible, evaluate, equal }) {
      await tap('page-toast');
      await press('button', 'Show toast', EXACT);
      const region = await one('region', 'Notifications');
      equal(await visible(region), true, 'the region shown');
      equal(await evaluate(`document.querySelector('[data-testid="toasts"]').querySelectorAll('[aria-live], [role=status], [role=alert]').length`), 0, 'live regions inside the region');
      equal(await evaluate(`document.querySelector('[data-testid="toasts"]').getAttribute('aria-live')`), null, 'aria-live on the region');
    },
  },
  {
    name: 'Toast region sends Tab past the last toast back where F6 came from',
    async run({ tap, press, one, namedIn, focusNamed, keyAtPage, focusedId, equal }) {
      await tap('page-toast');
      await press('button', 'Show success', EXACT);
      await focusNamed('button', 'Before', EXACT);
      await keyAtPage('F6');
      equal(await focusedId(), await one('listitem', 'Changes saved'), 'the focus after F6');
      await keyAtPage('Tab');
      const [dismiss] = await namedIn(await one('listitem', 'Changes saved'), 'button', 'Dismiss');
      equal(await focusedId(), dismiss, 'the focus after Tab');
      await keyAtPage('Tab');
      equal(await focusedId(), await one('button', 'Before', EXACT), 'the focus after Tab past the last toast');
    },
  },
  {
    name: 'Toast text a mouse drags across is selected, and the toast stays',
    async run({ tap, press, one, boxOf, mouseAt, visible, selection, equal }) {
      await tap('page-toast');
      await press('button', 'Show Stays forever', EXACT);
      const title = await one('listitem', 'Stays');
      const box = await boxOf(title.replace("toasts-toast-", "toasts-title-"));
      await mouseAt(box.x + 2, box.y + box.height / 2, { steps: 8, to: [box.x + 122, box.y + box.height / 2] });
      equal(await visible(title), true, 'the toast named Stays after the drag');
      equal((await selection()) !== '', true, 'the selection after the drag');
    },
  },
  {
    name: 'Announcements have a polite status and an assertive alert region before the first announcement, and read text 100 ms later, politely unless asked to interrupt',
    async run({ tap, press, ax, attribute, text, wait, findings, equal }) {
      await tap('page-announce');
      equal([pick(await ax('announcements-polite'), ['role']), pick(await ax('announcements-assertive'), ['role'])], [{ role: 'status' }, { role: 'alert' }], 'the live regions before the first announcement');
      equal([await attribute('announcements-polite', 'aria-live'), await attribute('announcements-polite', 'aria-atomic'), await attribute('announcements-assertive', 'aria-live'), await attribute('announcements-assertive', 'aria-atomic')], ['polite', 'true', 'assertive', 'true'], 'aria-live and aria-atomic on the live regions');
      equal([await text('announcements-polite'), await text('announcements-assertive')], ['', ''], 'the live regions before the first announcement');
      await press('button', 'Copy', EXACT);
      equal(await text('announcements-polite'), '', 'the polite region as Copy announces');
      await wait(83);
      equal(await text('announcements-polite'), '', 'the polite region 83 ms after Copy');
      await wait(34);
      equal(await text('announcements-polite'), 'Copied', 'the polite region 117 ms after Copy');
      await press('button', 'Fail to copy', EXACT);
      await wait(117);
      equal([await text('announcements-assertive'), await text('announcements-polite')], ["Couldn't copy", 'Copied'], 'the assertive and polite regions 117 ms after Fail to copy');
      equal(await findings(), [], 'findings with both regions holding text');
    },
  },
  {
    name: 'Announcements read the same text twice by clearing the region first, replace text still waiting with a newer one and ignore empty text',
    async run({ tap, press, wait, evaluate, equal }) {
      const watch = () => evaluate(`(() => {
        window.__heard = { polite: [], assertive: [] };
        for (const which of ['polite', 'assertive']) {
          const region = document.querySelector('[data-testid="announcements-' + which + '"]');
          new MutationObserver(() => window.__heard[which].push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
        }
      })()`);
      const runs = (texts) => texts.filter((text, index) => index === 0 || text !== texts[index - 1]);
      const heard = async () => { const all = await evaluate('window.__heard'); return { polite: runs(all.polite), assertive: runs(all.assertive) }; };
      await tap('page-announce');
      await watch();
      await press('button', 'Copy', EXACT);
      await wait(200);
      await press('button', 'Copy', EXACT);
      await wait(200);
      equal((await heard()).polite, ['Copied', '', 'Copied'], 'the polite region after Copy twice');
      await watch();
      await press('button', 'Save', EXACT);
      await wait(50);
      await press('button', 'Saved', EXACT);
      await wait(200);
      equal((await heard()).polite, ['', 'Saved'], 'the polite region, repeats collapsed, after Save and Saved 50 ms apart');
      await watch();
      await press('button', 'Announce nothing', EXACT);
      await wait(200);
      equal(await heard(), { polite: [], assertive: [] }, 'the live regions after an empty announcement');
    },
  },
  {
    name: 'Inline notice shows its text and announces it, politely for a status and assertively for an error, without being a live region itself',
    async run({ tap, press, byText, exposed, attribute, text, visible, wait, equal }) {
      await tap('page-announce');
      await press('button', 'Send code', EXACT);
      equal([await text('notice'), await visible('notice'), await attribute('notice', 'aria-live'), await attribute('notice', 'role')], ['Code sent. Check your email.', true, null, null], 'the notice after Send code');
      equal([await byText('Code sent. Check your email.'), await exposed('notice')], [['notice'], true], 'the one text Code sent. Check your email., in the accessibility tree');
      await wait(117);
      equal([await text('announcements-polite'), await text('announcements-assertive')], ['Code sent. Check your email.', ''], 'the live regions 117 ms after Send code');
      await press('button', 'Check code', EXACT);
      await wait(117);
      equal([await text('notice'), await text('announcements-assertive')], ["That code didn't work. Check it and try again.", "That code didn't work. Check it and try again."], 'the notice and the assertive region 117 ms after Check code');
    },
  },
  {
    name: 'Inline notice in a dialog is announced through the dialog\'s own regions while the page\'s are out of the accessibility tree',
    async run({ tap, press, exposed, text, wait, equal }) {
      await tap('page-announce');
      equal([await exposed('announcements-polite'), await exposed('dialog-announcements-polite')], [true, false], 'the page and dialog regions in the accessibility tree while the dialog is closed');
      await press('button', 'Confirm it is you', EXACT);
      await press('button', 'Check code in dialog', EXACT);
      await wait(117);
      equal([await text('dialog-notice'), await text('dialog-announcements-assertive')], ['That code has expired. We sent a new one.', 'That code has expired. We sent a new one.'], 'the dialog notice and the dialog\'s assertive region 117 ms after Check code in dialog');
      equal([await exposed('dialog-announcements-assertive'), await exposed('announcements-assertive')], [true, false], 'the dialog and page regions in the accessibility tree while the dialog is open');
      await press('button', 'Close', EXACT);
      equal([await exposed('dialog-announcements-assertive'), await exposed('announcements-assertive')], [false, true], 'the dialog and page regions in the accessibility tree once the dialog closes');
    },
  },
  {
    name: 'Announcements page has no layout finding at the largest text size, with a notice on the page or in its dialog, other than its live regions holding text',
    async run({ tap, press, wait, text, largestText, equal }) {
      const judged = (lines) => lines.filter((line) => !/^\s+clipped\s+(dialog-)?announcements-(polite|assertive) /.test(line));
      await tap('page-announce');
      await press('button', 'Check code', EXACT);
      await wait(117);
      equal(await text('announcements-assertive'), "That code didn't work. Check it and try again.", 'the assertive region before the layout check');
      equal(judged(await largestText('the announcements page with a notice')), [], 'largest text size findings on the announcements page, other than its live regions clipping their text');
      await press('button', 'Confirm it is you', EXACT);
      await press('button', 'Check code in dialog', EXACT);
      await wait(117);
      equal(await text('dialog-announcements-assertive'), 'That code has expired. We sent a new one.', "the dialog's assertive region before the layout check");
      equal(judged(await largestText('the announcements dialog with a notice')), [], 'largest text size findings with the dialog notice, other than the live regions clipping their text');
    },
  },
  {
    name: 'Focus recovery page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-focus');
      equal(await largestText('the focus page'), [], 'largest text size findings on the focus page');
    },
  },
  {
    name: 'Date page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-date');
      equal(await largestText('the date page'), [], 'largest text size findings on the date page');
    },
  },
  {
    name: 'Focus moves to the caller\'s target from an ancestor that holds it',
    async run({ tap, focus, evaluate, focusedId, equal }) {
      await tap('page-focus');
      await focus('focus-main');
      equal(await focusedId(), 'focus-main', 'the focus on the ancestor');
      await evaluate(`document.querySelector('[data-testid="focus-into-main"]').click()`);
      equal(await focusedId(), 'main-next', 'the focus after the caller moved it from the ancestor');
    },
  },
  {
    name: 'Focus recovery holder is empty in Chromium once a removed row\'s focus falls back outside every part',
    async run({ tap, text, focusedId, equal }) {
      await tap('page-focus');
      for (const id of ['laptop', 'phone', 'tablet']) await tap(`end-${id}`);
      equal([await focusedId(), await text('focus-holder')], ['devices-heading', 'holder:none'], 'the focus and the holder after the last session ended');
    },
  },
  {
    name: 'Date first day of the week gives the expected day for every tag in the recorded corpus',
    async run({ tap, evaluate, text, equal }) {
      await tap('page-date');
      const answers = [];
      for (const chunk of weekChunks()) {
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="week-corpus"]'), ${JSON.stringify(chunk.join('\n'))})`);
        const found = (await text('week-answers')).split('');
        equal(found.length, chunk.length, `the number of answers for the corpus from ${JSON.stringify(chunk[0])}`);
        answers.push(...found);
      }
      equal(weekMismatches(answers), [], `tags whose first day differs from the corpus's expected column, of ${WEEK.cases.length}`);
    },
  },
  {
    name: 'Avatar exposes a loaded image by its alt text and a fallback by its text, hides a failed image, and has no findings',
    async run({ tap, realWait, wait, ax, exposed, elements, findings, attribute, equal }) {
      await tap('page-avatar');
      await realWait(400);
      await wait(20);
      equal(pick(await ax('avatar-ada-image'), ['role', 'name']), { role: 'image', name: 'Ada Lovelace' }, 'the loaded image Ada Lovelace');
      equal(pick(await ax('avatar-hedy-image'), ['role', 'name']), { role: 'image', name: 'Hedy Lamarr' }, 'the loaded image Hedy Lamarr');
      equal([await exposed('avatar-grace-image'), await exposed('avatar-alan-image')], [false, false], 'the failed and the empty image in the accessibility tree');
      const texts = (await elements()).filter((e) => e.role === 'StaticText' && /^avatar-(ada|grace|alan|katherine|hedy)-fallback$/.test(e.testId ?? '')).map((e) => e.name);
      equal(texts, ['GH', 'AT'], 'the fallbacks the accessibility tree exposes, in order');
      equal([await exposed('avatar-ada-fallback'), await exposed('avatar-hedy-fallback')], [false, false], 'the fallbacks of the loaded images');
      equal(await attribute('avatar-grace-image', 'aria-hidden'), 'true', 'aria-hidden on the failed image');
      equal(await findings(), [], 'findings once the images loaded or failed');
    },
  },
  {
    name: 'Avatar exposes only its fallbacks while its images load, keeps the loading images out of sight and out of the accessibility tree, and has no findings',
    async run({ tap, latency, realWait, exposed, elements, findings, attribute, evaluate, equal }) {
      await latency(3000);
      await tap('page-avatar');
      await realWait(200);
      const texts = (await elements()).filter((e) => e.role === 'StaticText' && /^avatar-[a-z]+-fallback$/.test(e.testId ?? '')).map((e) => e.name);
      equal(texts, ['AL', 'GH', 'AT', 'KJ', 'HL'], 'the fallbacks exposed while every image loads');
      equal(await exposed('avatar-ada-image'), false, 'the loading image Ada Lovelace in the accessibility tree');
      equal(await attribute('avatar-ada-image', 'aria-hidden'), 'true', 'aria-hidden on the loading image');
      equal(await evaluate(`getComputedStyle(document.querySelector('[data-testid="avatar-ada-image"]')).opacity`), '0', 'the opacity of the loading image');
      equal(await findings(), [], 'findings while the images load');
    },
  },
  {
    name: 'Avatar keeps showing a loaded image while its next source loads, shows its fallback while a source given after its removal loads, and fetches an image once',
    async run({ tap, latency, realWait, wait, exposed, attribute, evaluate, text, boxOf, carrierCall, equal }) {
      const pixel = async () => {
        const box = await boxOf('avatar-ada');
        const shot = await carrierCall('Page.captureScreenshot', { format: 'png', clip: { x: box.x + box.width / 2 - 2, y: box.y + box.height / 2 - 2, width: 4, height: 4, scale: 1 } });
        return centerColour(Buffer.from(shot.data, 'base64'));
      };
      await tap('page-avatar');
      await realWait(400);
      await wait(20);
      equal(await evaluate(`performance.getEntriesByType('resource').filter((entry) => entry.name.endsWith('/assets/avatars/ada.png')).length`), 1, 'the requests for ada.png once it showed');
      await latency(1500);
      await tap('avatar-change');
      for (const after of [100, 400, 800]) {
        await realWait(after === 100 ? 100 : after / 2);
        equal([await exposed('avatar-ada-image'), await exposed('avatar-ada-fallback'), await attribute('avatar-ada-image', 'src'), await pixel()], [true, false, 'assets/avatars/ada-2.png', [51, 102, 153]], `the image, the fallback, the source and the colour drawn about ${after} ms after Change image`);
      }
      await realWait(1500);
      await wait(20);
      equal([await text('last-action'), await pixel()], ['ada: loaded', [220, 0, 0]], 'the status and the colour drawn once the next source loaded');
      await tap('avatar-remove');
      await realWait(100);
      await wait(20);
      equal([await exposed('avatar-ada-image'), await exposed('avatar-ada-fallback')], [false, true], 'the image and the fallback once the image was removed');
      await tap('avatar-next');
      await realWait(300);
      equal([await exposed('avatar-ada-image'), await exposed('avatar-ada-fallback')], [false, true], 'the image and the fallback while a source given after the removal loads');
      await realWait(1800);
      await wait(20);
      equal([await exposed('avatar-ada-image'), await exposed('avatar-ada-fallback'), await pixel()], [true, false, [0, 0, 220]], 'the image, the fallback and the colour drawn once that source loaded');
    },
  },
  {
    name: 'Avatar page has no layout finding at the largest text size',
    async run({ tap, realWait, wait, largestText, equal }) {
      await tap('page-avatar');
      await realWait(400);
      await wait(20);
      equal(await largestText('the avatar page'), [], 'largest text size findings on the avatar page');
    },
  },
  {
    name: 'Tooltip describes a trigger with a name of its own before it opens and while it is open, where it is a tooltip named by its text, and writes no open state on the trigger',
    async run({ tap, hover, wait, ax, elements, findings, attribute, equal }) {
      await tap('page-tooltip');
      equal(pick(await ax('save'), ['role', 'name', 'description']), { role: 'button', name: 'Save', description: 'Save your changes' }, 'Save before its tooltip opens');
      equal(await findings(), [], 'findings while every tooltip is closed');
      await hover('save');
      await wait(150);
      equal((await elements()).filter((e) => e.role === 'tooltip').map((e) => [e.testId, e.name]), [['save-tip', 'Save your changes']], 'the open tooltips');
      equal(pick(await ax('save'), ['role', 'name', 'description']), { role: 'button', name: 'Save', description: 'Save your changes' }, 'Save while its tooltip is open');
      equal([await attribute('save', 'aria-expanded'), await attribute('save', 'aria-haspopup'), await attribute('save', 'aria-labelledby')], [null, null, null], 'open state and naming on Save');
      equal(await findings(), [], 'findings while the Save tooltip is open');
    },
  },
  {
    name: 'Tooltip names an icon trigger that has no name of its own and adds no description to it, and an icon Button named by its label keeps that name',
    async run({ tap, ax, equal }) {
      await tap('page-tooltip');
      for (const [id, name] of [['bold', 'Bold'], ['italic', 'Italic'], ['underline', 'Underline']]) {
        equal(pick(await ax(id), ['role', 'name', 'description']), { role: 'button', name, description: undefined }, `the icon trigger named ${name}`);
      }
      equal(pick(await ax('info'), ['role', 'name', 'description']), { role: 'button', name: 'About billing', description: 'Billing runs on the first of the month.' }, 'the info trigger with a name of its own');
      equal(pick(await ax('rename'), ['role', 'name', 'description']), { role: 'button', name: 'Rename session', description: undefined }, 'the icon Button whose label its tooltip repeats');
    },
  },
  {
    name: 'Tooltip content stays out of sight and out of the accessibility tree while closed, whatever its display, and still describes its trigger',
    async run({ tap, hover, wait, visible, exposed, attribute, ax, equal }) {
      await tap('page-tooltip');
      equal([await visible('save-tip'), await exposed('save-tip'), await attribute('save-tip', 'role')], [false, false, 'tooltip'], 'the closed Save tooltip');
      await hover('save');
      await wait(150);
      equal([await visible('save-tip'), await exposed('save-tip')], [true, true], 'the open Save tooltip');
      await hover('tooltip-after');
      await wait(20);
      equal([await visible('save-tip'), await exposed('save-tip')], [false, false], 'the Save tooltip once the pointer left');
      equal((await ax('save')).description, 'Save your changes', 'the description of Save once its tooltip closed');
    },
  },
  {
    name: 'Tooltip opens above its trigger, below it on request, and flips below when there is no room above',
    async run({ tap, hover, wait, boxOf, equal }) {
      const placed = async (page) => {
        await tap(page);
        await hover('save');
        await wait(150);
        return [await boxOf('save-tip-text'), await boxOf('save')];
      };
      const [above, trigger] = await placed('page-tooltip');
      equal(above.y + above.height <= trigger.y + 1, true, `the tooltip's bottom (${above.y + above.height}) at or above the trigger's top (${trigger.y})`);
      await tap('tooltip-back');
      const [below, bottomTrigger] = await placed('page-tooltip-bottom');
      equal(below.y >= bottomTrigger.y + bottomTrigger.height - 1, true, `the tooltip's top (${below.y}) at or below the trigger's bottom (${bottomTrigger.y + bottomTrigger.height}) with side bottom`);
      await tap('tooltip-back');
      const [flipped, topTrigger] = await placed('page-tooltip-top');
      equal(flipped.y >= topTrigger.y + topTrigger.height - 1, true, `the tooltip's top (${flipped.y}) at or below the trigger's bottom (${topTrigger.y + topTrigger.height}) with no room above`);
    },
  },
  {
    name: 'Tooltip closes on Escape with focus on the page when the pointer opened it',
    async run({ tap, hover, wait, keyAtPage, focusedId, text, equal }) {
      await tap('page-tooltip');
      await hover('save');
      await wait(150);
      equal([await focusedId(), await text('tooltip-state')], [null, 'save-tip|hover|'], 'the focus and the tooltip state once the pointer opened Save');
      await keyAtPage('Escape');
      equal(await text('tooltip-state'), '||', 'the tooltip state after Escape');
    },
  },
  {
    name: 'Tooltip opened by keyboard focus inside an open popover closes alone on Escape, and the popover stays open',
    async run({ tap, keyAtPage, focusedId, evaluate, text, equal }) {
      await tap('page-tooltip');
      await tap('profile');
      const open = () => evaluate(`document.querySelector('[data-testid="profile-popover"]').matches(':popover-open')`);
      equal(await open(), true, 'the popover after a press on Profile');
      await keyAtPage('Tab');
      equal([await focusedId(), await text('tooltip-state')], ['help', 'help-tip|focus|'], 'the focus and the tooltip after Tab into the popover');
      await keyAtPage('Escape');
      equal([await focusedId(), await text('tooltip-state'), await open()], ['help', '||', true], 'the focus, the tooltip and the popover after Escape');
      await keyAtPage('Escape');
      equal(await open(), false, 'the popover after a second Escape');
    },
  },
  {
    name: 'Tooltip on a plain trigger tapped on a touch screen only presses it, and a toggleable one opens and closes on taps',
    async run({ tap, touchTap, wait, text, equal }) {
      await tap('page-tooltip-0');
      await touchTap('save');
      await wait(200);
      equal([await text('last-action'), await text('tooltip-state')], ['save', '||'], 'the last action and the tooltip after a tap on Save with no delay');
      await touchTap('info');
      await wait(200);
      equal(await text('tooltip-state'), 'info-tip|press|', 'the tooltip after a tap on About billing');
      await touchTap('info');
      await wait(200);
      equal(await text('tooltip-state'), '||', 'the tooltip after a second tap on About billing');
    },
  },
  {
    name: 'Tooltip browsers send hover events to a natively disabled button, and no click',
    async run({ evaluate, mouseAt, carrierCall, equal }) {
      await evaluate(`(() => { const button = document.createElement('button'); button.disabled = true; button.textContent = 'Disabled'; button.style.cssText = 'position: fixed; left: 300px; top: 300px; width: 80px; height: 30px'; document.body.append(button); const seen = []; for (const type of ['pointerenter', 'pointerleave', 'mouseenter', 'click']) button.addEventListener(type, () => seen.push(type)); window.seen = seen; })()`);
      for (const [x, y] of [[300, 300], [320, 305], [340, 315]]) await carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      await carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x: 340, y: 315, button: 'left', buttons: 1, clickCount: 1 });
      await carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 340, y: 315, button: 'left', buttons: 0, clickCount: 1 });
      for (const [x, y] of [[200, 200], [100, 100], [5, 5]]) await carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      equal(await evaluate('window.seen'), ['pointerenter', 'mouseenter', 'pointerleave'], 'the events a natively disabled button heard');
    },
  },
  {
    name: 'Tooltip page has no layout finding at the largest text size, with a tooltip open, other than the tooltip lying over the page',
    async run({ tap, hover, wait, largestText, equal }) {
      await tap('page-tooltip');
      await hover('save');
      await wait(150);
      equal((await largestText('the tooltip page with a tooltip open')).filter((line) => !/save-tip/.test(line)), [], 'largest text size findings on the tooltip page, other than the open tooltip overlapping the page under it');
    },
  },
  {
    name: 'Tooltip open state follows upstream\'s tooltip over every pointer sequence in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-tooltip-replay');
      const answers = [];
      for (const c of TIPS.cases) {
        answers.push(await evaluate(`((el, out, lines) => lines.map((line) => { el.value = line; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); return out.textContent; }).slice(1))(document.querySelector('[data-testid="tooltip-replay"]'), document.querySelector('[data-testid="tooltip-replay-result"]'), ${JSON.stringify(tipLines(c))})`));
      }
      equal(tipMismatches(answers), [], `cases whose open tooltip differs from upstream's, first step each, of ${TIPS.cases.length}`);
    },
  },
  {
    name: 'Tooltip on a popover trigger closes before a click or Enter opens the popover, and Tab then reaches the popover\'s first control',
    async run({ tap, hover, wait, focus, keyAtPage, keyFocused, mouseClickOn, evaluate, focusedId, text, equal }) {
      const log = () => evaluate(`(() => { window.__toggles = []; for (const id of ['profile-tip', 'profile-popover']) document.getElementById(id).addEventListener('beforetoggle', (e) => window.__toggles.push(id + ':' + e.newState)); })()`);
      const order = () => evaluate('window.__toggles');
      await tap('page-tooltip');
      await log();
      await hover('profile');
      await wait(150);
      equal(await text('tooltip-state'), 'profile-tip|hover|', 'the tooltip once the pointer rested on Profile');
      await mouseClickOn('profile');
      equal([await order(), await text('tooltip-state')], [['profile-tip:open', 'profile-tip:closed', 'profile-popover:open'], '||'], 'the toggles and the tooltip after a click on Profile');
      await keyAtPage('Tab');
      equal(await focusedId(), 'help', 'the focus after Tab from Profile once a click opened its popover');
      await tap('tooltip-back');
      await tap('page-tooltip');
      await log();
      await focus('underline');
      await keyAtPage('Tab');
      equal([await focusedId(), await text('tooltip-state')], ['profile', 'profile-tip|focus|'], 'the focus and the tooltip after Tab to Profile');
      await keyFocused('profile', 'Enter');
      equal([await order(), await text('tooltip-state')], [['profile-tip:open', 'profile-tip:closed', 'profile-popover:open'], '||'], 'the toggles and the tooltip after Enter on Profile');
      await keyAtPage('Tab');
      equal(await focusedId(), 'help', 'the focus after Tab from Profile once Enter opened its popover');
    },
  },
  {
    name: 'Tooltip on a link or a text area stays open on Space and while text is typed, and a toggleable one follows its trigger\'s activation rather than the press',
    async run({ tap, focus, keyAtPage, rawType, mouseAt, boxOf, wait, value, focusedId, text, equal }) {
      await tap('page-tooltip');
      await focus('rename');
      await keyAtPage('Tab');
      equal([await focusedId(), await text('tooltip-state')], ['changelog', 'changelog-tip|focus|'], 'the focus and the tooltip after Tab to the Changelog link');
      await rawType(' ');
      equal([await focusedId(), await text('tooltip-state')], ['changelog', 'changelog-tip|focus|'], 'the focus and the tooltip after Space on the link');
      await keyAtPage('Tab');
      await rawType('Ada Lovelace');
      equal([await focusedId(), await value('note'), await text('tooltip-state')], ['note', 'Ada Lovelace', 'note-tip|focus|'], 'the focus, the note and the tooltip after typing Ada Lovelace');
      await focus('tooltip-before');
      const info = await boxOf('info');
      await mouseAt(info.x + info.width / 2, info.y + info.height / 2, { to: [info.x + info.width / 2 + 80, info.y + info.height / 2], steps: 4 });
      await wait(20);
      equal(await text('tooltip-state'), '||', 'the tooltip after a press on About billing released beside it');
      await focus('tooltip-before');
      await keyAtPage('Alt+KeyB');
      equal(await text('tooltip-state'), 'info-tip|press|', 'the tooltip after Alt+B');
      await keyAtPage('Alt+KeyB');
      equal(await text('tooltip-state'), '||', 'the tooltip after Alt+B again');
    },
  },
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
    name: 'Select opens on Space and on Alt+ArrowDown at its focused trigger, not on Enter, on the placeholder while nothing is chosen',
    async run({ tap, focus, picker, rawType, keyAtPage, equal }) {
      await tap('page-select');
      await focus('fruit');
      await keyAtPage('Enter');
      equal(pick(await picker('fruit'), ['value', 'expanded', 'focused']), { value: 'Pick a fruit', expanded: false, focused: true }, 'the select after Enter, which does not open it');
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
  {
    name: 'WebKit: radio group and option labels act on a touch tap, a mouse click and a script click',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, checked, tapOn, click, scriptClick, equal }) {
      for (const [how, options, press] of [['touch tap', { touch: true }, tapOn], ['mouse click', {}, click], ['script click', {}, scriptClick]]) {
        const page = await pageAt('page-forms', options);
        await focus(page, 'forms-before');
        await press(page, 'forms-plan-label');
        equal(await focusedId(page), 'forms-plan-free', `the focus after a ${how} on the label Plan`);
        await press(page, 'forms-plan-enterprise-label');
        equal([await focusedId(page), await checked(page, 'forms-plan-enterprise')], ['forms-plan-enterprise', true], `the radio named Enterprise after a ${how} on its label`);
      }
    },
  },
  {
    name: 'WebKit: radio group whose checked radio is disabled keeps one Tab stop on an enabled radio in each direction',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, click, key, checked, equal }) {
      const forward = await pageAt('page-field-radios');
      await click(forward, 'sizes-small-label');
      await click(forward, 'sizes-disable');
      equal(await checked(forward, 'sizes-small'), true, 'the radio named Small, still checked once disabled');
      await focus(forward, 'sizes-before');
      await key(forward, 'Tab');
      equal(await focusedId(forward), 'sizes-medium', 'the radio named Medium after Tab from Before');
      await key(forward, 'Tab');
      equal(await focusedId(forward), 'sizes-after', 'the button named After after another Tab');
      const back = await pageAt('page-field-radios');
      await click(back, 'sizes-small-label');
      await click(back, 'sizes-disable');
      await focus(back, 'sizes-after');
      await key(back, 'Shift+Tab');
      equal(await focusedId(back), 'sizes-large', 'the radio named Large after Shift+Tab from After');
      await key(back, 'Shift+Tab');
      equal(await focusedId(back), 'sizes-before', 'the button named Before after another Shift+Tab');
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
    name: 'WebKit: radio option label activates once per touch tap, mouse click or script click',
    engine: 'webkit',
    async run({ pageAt, tapOn, click, scriptClick, equal }) {
      const touch = await pageAt('page-forms-cancel', { touch: true });
      const changes = (page) => page.locator('[data-testid="forms-changes"]').textContent();
      await tapOn(touch, 'forms-plan-pro-label');
      equal(await changes(touch), '1', 'the changes reported after one touch tap on the label Pro');
      const mouse = await pageAt('page-forms-cancel');
      await click(mouse, 'forms-plan-pro-label');
      equal(await changes(mouse), '1', 'the changes reported after one mouse click on it');
      await scriptClick(mouse, 'forms-plan-pro-label');
      equal(await changes(mouse), '2', 'the changes reported after one script click on it');
    },
  },
  {
    name: 'WebKit: radio group whose checked radio is disabled leaves another group with a similar ID alone',
    engine: 'webkit',
    async run({ pageAt, click, checked, equal }) {
      const page = await pageAt('page-radio-isolation');
      const values = () => page.locator('[data-testid="pair-values"]').textContent();
      await click(page, 'pair-small-label');
      await click(page, 'pair-small-alone-red-label');
      await click(page, 'pair-disable');
      equal([await checked(page, 'pair-small'), await checked(page, 'pair-small-alone-red'), await values()], [true, true, 'small/red'], 'Small and Red, and what their callers hold, after Disable Small');
      await click(page, 'pair-small-alone-blue-label');
      equal([await checked(page, 'pair-small'), await checked(page, 'pair-small-alone-blue'), await values()], [true, true, 'small/blue'], 'Small and Blue, and what their callers hold, after a press on Blue');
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
    name: 'WebKit: toast closed by Escape returns focus and leaves the next toast timed, and so does its caller removing every toast while one has focus',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, key, equal }) {
      const page = await pageAt('page-toast-300', { clock: 'real' });
      await page.mouse.move(0, 0);
      const toasts = () => page.locator('[role="listitem"]').count();
      await page.locator('[data-testid="toast-success"]').click();
      await focus(page, 'toast-before');
      await key(page, 'F6');
      equal(await focusedId(page), 'toasts-toast-toast-1', 'the focus after F6');
      await key(page, 'Escape');
      equal(await focusedId(page), 'toast-before', 'the focus after Escape');
      await page.locator('[data-testid="toast-success"]').click();
      await page.waitForTimeout(1000);
      equal(await toasts(), 0, 'the toasts 1000 ms after a 300 ms toast showed');
      await page.locator('[data-testid="toast-success"]').click();
      await focus(page, 'toast-before');
      await key(page, 'F6');
      equal(await focusedId(page), 'toasts-toast-toast-3', 'the focus after F6 on the third toast');
      await page.locator('[data-testid="toast-dismiss-all"]').evaluate((el) => el.click());
      await page.waitForTimeout(150);
      await page.locator('[data-testid="toast-success"]').click();
      await page.waitForTimeout(1000);
      equal(await toasts(), 0, 'the toasts 1000 ms after another 300 ms toast showed');
    },
  },
  {
    name: 'WebKit: toast focused when the caller adds another that pushes it out of view lets the new one expire, and one the caller dismisses hands focus to the toast it reveals',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, key, equal }) {
      const page = await pageAt('page-toast-max-1', { clock: 'real' });
      await page.mouse.move(0, 0);
      const named = (title) => page.locator('[role="listitem"]', { hasText: title }).count();
      const callerPress = (testId) => page.locator(`[data-testid="${testId}"]`).evaluate((el) => el.click());
      await page.locator('[data-testid="toast-first"]').click();
      await focus(page, 'toast-before');
      await key(page, 'F6');
      equal(await focusedId(page), 'toasts-toast-toast-1', 'the focus after F6');
      await callerPress('toast-second');
      await page.waitForTimeout(150);
      equal(await focusedId(page), 'toasts-toast-toast-2', 'the focus once the caller added Second');
      await focus(page, 'toast-before');
      await page.waitForTimeout(2000);
      equal(await named('Second'), 0, 'the toast named Second 2000 ms after focus left it');
      await callerPress('toast-dismiss-all');
      await page.locator('[data-testid="toast-first"]').click();
      await page.locator('[data-testid="toast-second"]').click();
      await focus(page, 'toast-before');
      await key(page, 'F6');
      equal(await focusedId(page), 'toasts-toast-toast-4', 'the focus after F6 on the newest');
      await callerPress('toast-dismiss-newest');
      await page.waitForTimeout(150);
      equal(await focusedId(page), 'toasts-toast-toast-3', 'the focus once the caller dismissed it, revealing the one waiting');
    },
  },
  {
    name: 'WebKit: toast focused when the caller dismisses it after another arrived above it hands focus to the toast it reveals',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, key, equal }) {
      const page = await pageAt('page-toast-max-2', { clock: 'real' });
      const callerPress = (testId) => page.locator(`[data-testid="${testId}"]`).evaluate((el) => el.click());
      await page.locator('[data-testid="toast-one"]').click();
      await page.locator('[data-testid="toast-two"]').click();
      await focus(page, 'toast-before');
      await key(page, 'F6');
      equal(await focusedId(page), 'toasts-toast-toast-2', 'the focus after F6');
      await callerPress('toast-three');
      await page.waitForTimeout(150);
      equal(await focusedId(page), 'toasts-toast-toast-2', 'the focus once the caller added Three');
      await callerPress('toast-dismiss-focused');
      await page.waitForTimeout(150);
      equal(await focusedId(page), 'toasts-toast-toast-1', 'the focus once the caller dismissed Two, revealing One');
    },
  },
  {
    name: 'WebKit: button with a command keeps focus when it turns pending, opens nothing meanwhile, and opens its dialog once it settles',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, key, equal }) {
      const page = await pageAt(null);
      const open = () => page.locator('[data-testid="review"]').evaluate((el) => el.open);
      const toggle = () => page.locator('[data-testid="toggle-review-busy"]').evaluate((el) => el.click());
      await focus(page, 'review-busy');
      await toggle();
      equal(await focusedId(page), 'review-busy', 'the focus once the Button turned pending');
      await key(page, 'Enter');
      equal([await open(), await focusedId(page)], [false, 'review-busy'], 'the dialog and the focus after Enter while pending');
      await toggle();
      await key(page, 'Enter');
      equal([await open(), await focusedId(page)], [true, 'review-cancel'], 'the dialog and the focus after Enter once settled');
      await key(page, 'Escape');
      equal(await focusedId(page), 'review-busy', 'the focus once the dialog closed');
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
    name: 'WebKit: toast focused when the caller dismisses it hands focus to the next one shown',
    engine: 'webkit',
    async run({ pageAt, focusedId, focus, key, equal }) {
      const page = await pageAt('page-toast', { clock: 'real' });
      await page.locator('[data-testid="toast-first"]').click();
      await page.locator('[data-testid="toast-second"]').click();
      await focus(page, 'toast-before');
      await key(page, 'F6');
      equal(await focusedId(page), 'toasts-toast-toast-2', 'the focus after F6');
      await page.locator('[data-testid="toast-dismiss-newest"]').evaluate((el) => el.click());
      await page.waitForTimeout(150);
      equal(await focusedId(page), 'toasts-toast-toast-1', 'the focus once the caller dismissed the focused toast');
    },
  },
  {
    name: 'WebKit: toast announcements write three toasts added 130 ms apart one after another, and three 50 ms apart as one',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      for (const [button, expected] of [['toast-spaced-130', ['Spaced 1', '', 'Spaced 2', '', 'Spaced 3']], ['toast-spaced-50', ['Spaced 3. Spaced 2. Spaced 1']]]) {
        const page = await pageAt('page-toast-max-6', { clock: 'real' });
        await page.evaluate(() => { window.__heard = []; const region = document.querySelector('[data-testid="toasts-polite"]'); new MutationObserver(() => window.__heard.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true }); });
        await page.locator(`[data-testid="${button}"]`).click();
        await page.waitForTimeout(1500);
        equal(await page.evaluate(() => window.__heard), expected, `every text the polite region held after ${button}`);
      }
    },
  },
  {
    name: 'WebKit: icon button keeps the look of a native button holding the same symbol',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt(null);
      const look = (testId) => page.locator(`[data-testid="${testId}"]`).evaluate((el) => { const s = getComputedStyle(el); return [s.minWidth, s.minHeight, s.borderTopStyle, s.borderTopLeftRadius, s.paddingTop, s.backgroundColor]; });
      equal(await look('rename-session'), await look('raw-rename'), 'the look of the icon Button beside a native button holding the same symbol');
    },
  },
  {
    name: 'WebKit: focus recovery moves focus from an ended session to the row that takes its place, then the last row, then the heading, and leaves focus that moved elsewhere',
    engine: 'webkit',
    async run({ pageAt, click, focusedId, equal }) {
      const page = await pageAt('page-focus');
      await click(page, 'end-laptop');
      equal(await focusedId(page), 'end-phone', 'the focus after ending laptop, the first session');
      await click(page, 'end-tablet');
      equal(await focusedId(page), 'end-phone', 'the focus after ending tablet, the last session');
      await click(page, 'end-phone');
      equal(await focusedId(page), 'devices-heading', 'the focus after ending phone, the only session');
      equal(await page.locator('[data-testid="focus-holder"]').textContent(), 'holder:[phone]', 'the holder once the last session ended, which WebKit leaves as the removed row since it sends no focusout');
      await click(page, 'focus-restore');
      await click(page, 'tree-b');
      equal(await focusedId(page), 'tree-a', 'the focus after removing the child b');
      await click(page, 'focus-end-phone');
      equal(await focusedId(page), 'focus-end-phone', 'the focus after a press outside the rows ended phone');
    },
  },
  {
    name: 'WebKit: focus follows a task the caller moves to another list, a later removal recovers focus, and a later move leaves focus that went elsewhere',
    engine: 'webkit',
    async run({ pageAt, click, key, focus, focusedId, equal }) {
      const page = await pageAt('page-focus', { clock: 'real' });
      await focus(page, 'task-write');
      await key(page, 'Enter');
      equal([await focusedId(page), await page.locator('[data-testid="done-tasks"]').textContent()], ['task-write', 'write'], 'the focus and the done list after Enter on write');
      await click(page, 'later-laptop');
      await page.waitForTimeout(450);
      equal(await focusedId(page), 'end-phone', 'the focus once laptop ended 300 ms after its press');
      await click(page, 'task-later-review');
      await click(page, 'focus-outside');
      await page.waitForTimeout(450);
      equal(await focusedId(page), 'focus-outside', 'the focus once review moved 300 ms after focus went outside');
      await click(page, 'focus-lock');
      equal(await focusedId(page), 'focus-after', 'the focus after Lock disabled itself');
    },
  },
  {
    name: 'WebKit: focus recovery reports nothing for moves inside a part, and recovers a row keyed with an empty string and a part whose key changed',
    engine: 'webkit',
    async run({ pageAt, click, key, focus, focusedId, equal }) {
      const page = await pageAt('page-focus');
      const log = () => page.locator('[data-testid="focus-log"]').textContent();
      await focus(page, 'end-laptop');
      await key(page, 'Tab');
      equal([await focusedId(page), await log()], ['later-laptop', '[laptop]'], 'the focus and the reports after Tab inside the laptop row');
      await key(page, 'Tab');
      equal([await focusedId(page), await log()], ['end-phone', '[laptop],none,[phone]'], 'the focus and the reports after Tab into the phone row');
      await click(page, 'blank-');
      equal(await focusedId(page), 'blank-x', 'the focus after removing the row keyed with an empty string');
      await click(page, 'draft-save');
      await key(page, 'Tab');
      equal([await focusedId(page), await page.locator('[data-testid="focus-holder"]').textContent()], ['draft-remove', 'holder:[saved]'], 'the focus and the holder after saving the draft and Tab inside it');
      await key(page, 'Enter');
      equal(await focusedId(page), 'draft-fallback', 'the focus after removing the part whose key changed from draft to saved');
    },
  },
  {
    name: 'WebKit: date first day of the week gives the expected day for every tag in the recorded corpus',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-date');
      const answers = [];
      for (const chunk of weekChunks()) {
        await page.locator('[data-testid="week-corpus"]').evaluate((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); }, chunk.join('\n'));
        await page.waitForTimeout(150);
        const found = (await page.locator('[data-testid="week-answers"]').textContent()).split('');
        equal(found.length, chunk.length, `the number of answers for the corpus from ${JSON.stringify(chunk[0])}`);
        answers.push(...found);
      }
      equal(weekMismatches(answers), [], `tags whose first day differs from the corpus's expected column, of ${WEEK.cases.length}`);
    },
  },
  {
    name: 'WebKit: announcements clear the region and write each text 100 ms later, the same text twice included',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt('page-announce', { clock: 'real' });
      await page.evaluate(() => {
        window.__heard = [];
        window.__pressed = [];
        const region = document.querySelector('[data-testid="announcements-polite"]');
        document.querySelector('[data-testid="announce-copy"]').addEventListener('click', () => window.__pressed.push(performance.now()), true);
        new MutationObserver(() => window.__heard.push([region.textContent, performance.now()])).observe(region, { childList: true, characterData: true, subtree: true });
      });
      for (let press = 0; press < 2; press += 1) {
        await page.locator('[data-testid="announce-copy"]').click();
        await page.waitForTimeout(500);
      }
      const { heard, pressed } = await page.evaluate(() => ({ heard: window.__heard, pressed: window.__pressed }));
      const runs = heard.filter(([text], index) => index === 0 || text !== heard[index - 1][0]);
      equal(runs.map(([text]) => text), ['Copied', '', 'Copied'], 'every text the polite region held after Copy twice');
      const written = runs.filter(([text]) => text === 'Copied').map(([, at], index) => Math.round(at - pressed[index]));
      equal(written.map((after) => after >= 100 && after < 450), [true, true], `each Copied written 100 to 450 ms after its press (${written.join(' and ')} ms)`);
      equal(Math.round(runs[1][1] - pressed[1]) < 100, true, 'the region emptied within 100 ms of the second press');
    },
  },
  {
    name: 'WebKit: avatar shows a loaded image, keeps the fallback for a missing one, and keeps the previous image while its next source loads',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      const page = await pageAt(null);
      await page.route('**/assets/avatars/ada-2.png', async (route) => { await new Promise((resolve) => setTimeout(resolve, 1500)); await route.continue(); });
      await click(page, 'page-avatar');
      await page.waitForTimeout(500);
      const shown = (testId) => page.locator(`[data-testid="${testId}"]`).isVisible();
      equal([await shown('avatar-ada-image'), await page.locator('[data-testid="avatar-ada-fallback"]').count(), await shown('avatar-grace-fallback'), await shown('avatar-alan-fallback')], [true, 0, true, true], 'the loaded image, its fallback, and the fallbacks of the missing and the empty images');
      await click(page, 'avatar-change');
      const pixel = async () => {
        const box = await page.locator('[data-testid="avatar-ada"]').boundingBox();
        return centerColour(await page.screenshot({ clip: { x: box.x + box.width / 2 - 2, y: box.y + box.height / 2 - 2, width: 4, height: 4 } }));
      };
      for (let check = 0; check < 4; check += 1) {
        equal([await shown('avatar-ada-image'), await page.locator('[data-testid="avatar-ada-fallback"]').count(), await pixel()], [true, 0, [51, 102, 153]], `the image, the fallback and the colour drawn, check ${check} while the next source loads`);
        await page.waitForTimeout(200);
      }
      await page.waitForTimeout(1200);
      equal([await page.locator('[data-testid="last-action"]').textContent(), await pixel()], ['ada: loaded', [220, 0, 0]], 'the status and the colour drawn once the next source loaded');
    },
  },
  {
    name: 'WebKit: tooltip opens after its delay on hover, closes when the pointer leaves, opens on keyboard focus and closes on Escape with focus kept',
    engine: 'webkit',
    async run({ pageAt, hoverOn, moveAway, focus, key, focusedId, equal }) {
      const page = await pageAt('page-tooltip', { clock: 'real' });
      const state = () => page.locator('[data-testid="tooltip-state"]').textContent();
      const shown = () => page.locator('[data-testid="save-tip"]').isVisible();
      await hoverOn(page, 'save');
      await page.waitForTimeout(300);
      equal([await state(), await shown()], ['save-tip|hover|', true], 'the Save tooltip after the pointer rested on Save');
      await moveAway(page);
      equal([await state(), await shown()], ['||', false], 'the Save tooltip once the pointer left');
      await focus(page, 'tooltip-before');
      await key(page, 'Tab');
      equal([await focusedId(page), await state(), await shown()], ['save', 'save-tip|focus|', true], 'the focus and the Save tooltip after Tab');
      await key(page, 'Escape');
      equal([await focusedId(page), await state(), await shown()], ['save', '||', false], 'the focus and the Save tooltip after Escape');
    },
  },
  {
    name: 'WebKit: tooltip on a plain trigger tapped on a touch screen only presses it, and a toggleable one opens and closes on taps and closes on a tap outside',
    engine: 'webkit',
    async run({ pageAt, tapOn, equal }) {
      const page = await pageAt('page-tooltip-0', { touch: true, clock: 'real' });
      const state = () => page.locator('[data-testid="tooltip-state"]').textContent();
      await tapOn(page, 'save');
      await page.waitForTimeout(200);
      equal([await page.locator('[data-testid="last-action"]').textContent(), await state()], ['save', '||'], 'the last action and the tooltip after a tap on Save');
      await tapOn(page, 'info');
      await page.waitForTimeout(200);
      equal([await state(), await page.locator('[data-testid="info-tip"]').isVisible()], ['info-tip|press|', true], 'the tooltip after a tap on About billing');
      await tapOn(page, 'info');
      await page.waitForTimeout(200);
      equal(await state(), '||', 'the tooltip after a second tap on About billing');
      await tapOn(page, 'info');
      await page.waitForTimeout(200);
      await tapOn(page, 'tooltip-after');
      await page.waitForTimeout(200);
      equal([await state(), await page.locator('[data-testid="info-tip"]').isVisible()], ['||', false], 'the tooltip after a tap outside');
    },
  },
  {
    name: 'WebKit: tooltip on a popover trigger closes before Enter or a click opens the popover, and Tab after Enter reaches the popover\'s first control',
    engine: 'webkit',
    async run({ pageAt, hoverOn, focus, key, focusedId, equal }) {
      const state = (page) => page.locator('[data-testid="tooltip-state"]').textContent();
      const log = (page) => page.evaluate(() => { window.__toggles = []; for (const id of ['profile-tip', 'profile-popover']) document.getElementById(id).addEventListener('beforetoggle', (e) => window.__toggles.push(id + ':' + e.newState)); });
      const order = (page) => page.evaluate(() => window.__toggles);
      const keyboard = await pageAt('page-tooltip', { clock: 'real' });
      await log(keyboard);
      await focus(keyboard, 'underline');
      await key(keyboard, 'Tab');
      equal([await focusedId(keyboard), await state(keyboard)], ['profile', 'profile-tip|focus|'], 'the focus and the tooltip after Tab to Profile');
      await key(keyboard, 'Enter');
      equal([await order(keyboard), await state(keyboard)], [['profile-tip:open', 'profile-tip:closed', 'profile-popover:open'], '||'], 'the toggles and the tooltip after Enter');
      await key(keyboard, 'Tab');
      equal(await focusedId(keyboard), 'help', 'the focus after Tab from Profile with its popover open');
      const mouse = await pageAt('page-tooltip', { clock: 'real' });
      await hoverOn(mouse, 'profile');
      await mouse.waitForTimeout(300);
      await log(mouse);
      equal(await state(mouse), 'profile-tip|hover|', 'the tooltip after the pointer rested on Profile');
      await mouse.mouse.down();
      await mouse.mouse.up();
      await mouse.waitForTimeout(150);
      equal([await order(mouse), await state(mouse)], [['profile-tip:closed', 'profile-popover:open'], '||'], 'the toggles and the tooltip after a click on Profile where the pointer rests');
    },
  },
  {
    name: 'WebKit: tooltip on a link or a text area stays open on Space and while text is typed, and a toggleable one follows its trigger\'s activation rather than the press',
    engine: 'webkit',
    async run({ pageAt, focus, focusedId, equal }) {
      const page = await pageAt('page-tooltip', { clock: 'real' });
      const state = () => page.locator('[data-testid="tooltip-state"]').textContent();
      await focus(page, 'changelog');
      equal([await focusedId(page), await state()], ['changelog', 'changelog-tip|focus|'], 'the focus and the tooltip once the Changelog link has focus');
      await page.keyboard.press('Space');
      await page.waitForTimeout(150);
      equal([await focusedId(page), await state()], ['changelog', 'changelog-tip|focus|'], 'the focus and the tooltip after Space on the link');
      await focus(page, 'note');
      await page.keyboard.type('Ada Lovelace');
      await page.waitForTimeout(150);
      equal([await focusedId(page), await page.locator('[data-testid="note"]').inputValue(), await state()], ['note', 'Ada Lovelace', 'note-tip|focus|'], 'the focus, the note and the tooltip after typing Ada Lovelace');
      await focus(page, 'tooltip-before');
      const info = await page.locator('[data-testid="info"]').boundingBox();
      await page.mouse.move(info.x + info.width / 2, info.y + info.height / 2);
      await page.mouse.down();
      await page.mouse.move(info.x + info.width / 2 + 80, info.y + info.height / 2, { steps: 4 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      equal(await state(), '||', 'the tooltip after a press on About billing released beside it');
      await focus(page, 'tooltip-before');
      await page.keyboard.press('Alt+KeyB');
      await page.waitForTimeout(150);
      equal(await state(), 'info-tip|press|', 'the tooltip after Alt+B');
      await page.keyboard.press('Alt+KeyB');
      await page.waitForTimeout(150);
      equal(await state(), '||', 'the tooltip after Alt+B again');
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
