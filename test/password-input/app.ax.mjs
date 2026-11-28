const EXACT = { exact: true };
const KITCHEN = ['default', 'default-visible', 'default-value', 'new-password', 'disabled', 'read-only', 'rtl', 'field', 'controlled', 'cancel'];
const press = async (s, key, code, keyCode, text) => {
  await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, ...(text ? { text } : {}) });
  await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
  await s.wait(16);
};
const fill = async (s, testId, text) => {
  await s.focus(testId);
  await s.insertText(text);
};
const field = (s) => Promise.all([s.attribute('password', 'type'), s.attribute('password-toggle', 'aria-pressed')]);

export default [
  {
    name: 'Password input field is a password field named Password and described by At least 8 characters.',
    async run(s) {
      await s.tap('page-password-input');
      s.equal(await s.one('textbox', 'Password', EXACT), 'password', 'the text box named Password');
      s.equal([await s.attribute('password', 'type'), (await s.ax('password'))?.description], ['password', 'At least 8 characters.'], 'its type and description');
    },
  },
  {
    name: 'Password input toggle is a button named Show password, not pressed',
    async run(s) {
      await s.tap('page-password-input');
      s.equal(await s.one('button', 'Show password', EXACT), 'password-toggle', 'the button named Show password');
      s.equal([await s.attribute('password-toggle', 'aria-pressed'), await s.attribute('password-toggle', 'type'), (await s.ax('password-toggle'))?.states?.pressed ?? false], ['false', 'button', false], 'its aria-pressed, type and pressed state');
    },
  },
  {
    name: 'Password input pressing the toggle shows the password, and pressing it again hides it and keeps the text',
    async run(s) {
      await s.tap('page-password-input');
      await fill(s, 'password', 'hunter22');
      await s.mouseClickOn('password-toggle');
      s.equal([...(await field(s)), await s.lastAction()], ['text', 'true', 'visible: true'], 'the field type, aria-pressed and last action after one press');
      await s.mouseClickOn('password-toggle');
      s.equal([...(await field(s)), await s.value('password')], ['password', 'false', 'hunter22'], 'the field type, aria-pressed and value after a second press');
    },
  },
  {
    name: 'Password input Space on the focused toggle shows the password and keeps focus on the toggle',
    async run(s) {
      await s.tap('page-password-input');
      await s.focus('password-toggle');
      await press(s, ' ', 'Space', 32, ' ');
      s.equal([await s.attribute('password', 'type'), await s.focusedId()], ['text', 'password-toggle'], 'the field type and the focus after Space');
    },
  },
  {
    name: 'Password input Enter on the focused toggle shows the password and keeps focus on the toggle',
    async run(s) {
      await s.tap('page-password-input');
      await s.focus('password-toggle');
      await press(s, 'Enter', 'Enter', 13, '\r');
      s.equal([await s.attribute('password', 'type'), await s.focusedId()], ['text', 'password-toggle'], 'the field type and the focus after Enter');
    },
  },
  {
    name: 'Password input toggle keeps its name, Show password, while the password shows',
    async run(s) {
      await s.tap('page-password-input');
      await s.mouseClickOn('password-toggle');
      s.equal([(await s.ax('password-toggle'))?.name, await s.attribute('password-toggle', 'aria-pressed'), (await s.ax('password-toggle'))?.states?.pressed], ['Show password', 'true', true], 'the toggle\'s name, aria-pressed and pressed state');
    },
  },
  {
    name: 'Password input Enter in the field calls the caller\'s submit and never presses the toggle',
    async run(s) {
      await s.tap('page-password-input');
      await fill(s, 'password', 'hunter22');
      await press(s, 'Enter', 'Enter', 13, '\r');
      s.equal([await s.lastAction(), await s.attribute('password-toggle', 'aria-pressed')], ['submitted as password', 'false'], 'the last action and the toggle after Enter');
    },
  },
  {
    name: 'Password input hands each edit of the password to its caller',
    async run(s) {
      await s.tap('page-password-input');
      await fill(s, 'password', 'hunter22');
      s.equal(await s.text('password-value'), 'hunter22', 'the password the caller holds');
    },
  },
  {
    name: 'Password input can start shown',
    async run(s) {
      await s.tap('page-password-input-default-visible');
      s.equal(await field(s), ['text', 'true'], 'the field type and aria-pressed at first');
    },
  },
  {
    name: 'Password input whose caller refuses every change stays hidden after a press',
    async run(s) {
      await s.tap('page-password-input-cancel');
      await s.mouseClickOn('password-toggle');
      s.equal([...(await field(s)), await s.lastAction()], ['password', 'false', ''], 'the field type, aria-pressed and last action');
    },
  },
  {
    name: 'Password input disabled disables the field and the toggle, and has no findings',
    async run(s) {
      await s.tap('page-password-input-disabled');
      s.equal(await s.evaluate(`['password', 'password-toggle'].map((id) => document.querySelector('[data-testid="' + id + '"]').disabled)`), [true, true], 'whether the field and the toggle are disabled');
      await s.evaluate(`document.querySelector('[data-testid="password-toggle"]').click()`);
      await s.wait(16);
      s.equal(await field(s), ['password', 'false'], 'the field after a script click on the toggle');
      s.equal(await s.findings(), [], 'findings while disabled');
    },
  },
  {
    name: 'Password input read-only field can still be shown, and has no findings',
    async run(s) {
      await s.tap('page-password-input-read-only');
      s.equal([await s.attribute('password', 'readonly'), await s.evaluate(`document.querySelector('[data-testid="password-toggle"]').disabled`)], ['', false], 'the readonly attribute and whether the toggle is disabled');
      s.equal(await s.findings(), [], 'findings while read-only');
      await s.mouseClickOn('password-toggle');
      s.equal(await s.attribute('password', 'type'), 'text', 'the field type after a press');
    },
  },
  {
    name: 'Password input shown and hidden by its caller from a button outside it',
    async run(s) {
      await s.tap('page-password-input');
      await s.tap('password-controller');
      s.equal([...(await field(s)), await s.lastAction()], ['text', 'true', 'visible: true'], 'the field, aria-pressed and last action after the outside button');
      await s.tap('password-controller');
      s.equal(await field(s), ['password', 'false'], 'the field after the outside button again');
    },
  },
  {
    name: 'Password input a click with no pointer behind it, as a screen reader\'s, shows the password and keeps focus on the toggle',
    async run(s) {
      await s.tap('page-password-input');
      await s.focus('password-toggle');
      await s.evaluate(`document.querySelector('[data-testid="password-toggle"]').click()`);
      await s.wait(16);
      s.equal([await s.attribute('password', 'type'), await s.focusedId()], ['text', 'password-toggle'], 'the field type and the focus');
    },
  },
  {
    name: 'Password input showing the password keeps focus in the field with the caret where it was, so typing goes on there',
    async run(s) {
      await s.tap('page-password-input');
      await fill(s, 'password', 'correct horse');
      await s.select('password', 2, 2);
      await s.mouseClickOn('password-toggle');
      s.equal([await s.attribute('password', 'type'), await s.focusedId()], ['text', 'password'], 'the field type and the focus after a press');
      await s.wait(50);
      s.equal((await s.range('password')).slice(0, 2), [2, 2], 'the caret after a press');
      await s.rawType('X');
      s.equal(await s.value('password'), 'coXrrect horse', 'the text after typing X');
    },
  },
  {
    name: 'Password input showing and hiding the password keeps the selection',
    async run(s) {
      await s.tap('page-password-input');
      await fill(s, 'password', 'correct horse');
      await s.select('password', 3, 7);
      await s.mouseClickOn('password-toggle');
      await s.wait(50);
      s.equal([await s.attribute('password', 'type'), (await s.range('password')).slice(0, 2)], ['text', [3, 7]], 'the field type and the selection once shown');
      await s.mouseClickOn('password-toggle');
      await s.wait(50);
      s.equal([await s.attribute('password', 'type'), await s.focusedId(), (await s.range('password')).slice(0, 2)], ['password', 'password', [3, 7]], 'the field type, the focus and the selection once hidden');
    },
  },
  {
    name: 'Password input a click on the toggle while typing never blurs the field',
    async run(s) {
      await s.tap('page-password-input');
      await fill(s, 'password', 'hunter22');
      await s.evaluate(`(() => { window.__blurs = 0; document.querySelector('[data-testid="password"]').addEventListener('blur', () => { window.__blurs += 1; }); })()`);
      await s.mouseClickOn('password-toggle');
      s.equal([await s.attribute('password', 'type'), await s.evaluate('window.__blurs')], ['text', 0], 'the field type and how many times it blurred');
    },
  },
  {
    name: 'Password input a click on the toggle from elsewhere brings focus back to the field, with its caret',
    async run(s) {
      await s.tap('page-password-input');
      await fill(s, 'password', 'hunter22');
      await s.select('password', 3, 3);
      await s.focus('password-after');
      await s.mouseClickOn('password-toggle');
      s.equal([await s.focusedId(), (await s.range('password')).slice(0, 2)], ['password', [3, 3]], 'the focus and the caret after the press');
    },
  },
  {
    name: 'Password input a shown password is never spellchecked, autocorrected or capitalized',
    async run(s) {
      await s.tap('page-password-input');
      await s.mouseClickOn('password-toggle');
      s.equal(await Promise.all(['spellcheck', 'autocorrect', 'autocapitalize'].map((name) => s.attribute('password', name))), ['false', 'off', 'off'], 'the spellcheck, autocorrect and autocapitalize attributes');
    },
  },
  {
    name: 'Password input asks password managers for the current password, or for a new one',
    async run(s) {
      await s.tap('page-password-input');
      s.equal(await s.attribute('password', 'autocomplete'), 'current-password', 'the autocomplete of the sign-in field');
    },
  },
  {
    name: 'Password input for a new password asks password managers for one',
    async run(s) {
      await s.tap('page-password-input-new-password');
      s.equal(await s.attribute('password', 'autocomplete'), 'new-password', 'the autocomplete of the new password field');
    },
  },
  {
    name: 'Password input toggle has its own ID and controls the field, whose ID is unique',
    async run(s) {
      await s.tap('page-password-input');
      s.equal([await s.attribute('password-toggle', 'id'), await s.attribute('password-toggle', 'aria-controls'), await s.count('#password')], ['password-toggle', 'password', 1], 'the toggle\'s ID and aria-controls, and how many elements have the field\'s ID');
    },
  },
  {
    name: 'Password input in a right-to-left layout keeps the caret where it was as the password shows',
    async run(s) {
      await s.tap('page-password-input-rtl');
      await fill(s, 'password', 'שלום עולם');
      await s.select('password', 4, 4);
      await s.mouseClickOn('password-toggle');
      await s.wait(50);
      s.equal([await s.attribute('password', 'type'), await s.focusedId(), (await s.range('password')).slice(0, 2)], ['text', 'password', [4, 4]], 'the field type, the focus and the caret');
    },
  },
  {
    name: 'Password input page has no findings at rest or with the password shown',
    async run(s) {
      await s.tap('page-password-input');
      s.equal(await s.findings(), [], 'findings at rest');
      await fill(s, 'password', 'hunter22');
      await s.mouseClickOn('password-toggle');
      s.equal([await s.attribute('password-toggle', 'aria-pressed'), await s.findings()], ['true', []], 'aria-pressed and findings with the password shown');
    },
  },
  {
    name: 'Password input field is a text box named by its label, and the toggle a button named by its text',
    async run(s) {
      await s.tap('page-password-input');
      s.equal([await s.visible(await s.one('textbox', 'Password', EXACT)), await s.visible(await s.one('button', 'Show password', EXACT))], [true, true], 'whether the field and the toggle show');
      s.equal([(await s.ax('password'))?.nameFrom, await s.attribute('password-toggle', 'aria-label')], ['relatedElement', null], 'what names the field and the toggle');
    },
  },
  {
    name: 'Password input form exposes the Account group of Email, Password and Show password, then Sign in and Reset, and the toggle pressed once shown',
    async run(s) {
      await s.tap('page-password-input');
      const shown = async () => {
        const all = await s.elements();
        const form = all.find((element) => element.role === 'form' && element.name === 'Sign in');
        const inside = (element) => { for (let at = element; at; at = all.find((other) => other.i === at.parent)) if (at === form) return true; return false; };
        return all.filter((element) => element !== form && inside(element) && ['group', 'textbox', 'button'].includes(element.role)).map((element) => `${element.role} ${element.name}${element.states?.pressed ? ' [pressed]' : ''}`);
      };
      s.equal(await shown(), ['group Account', 'textbox Email', 'textbox Password', 'button Show password', 'button Sign in', 'button Reset'], 'the form at rest');
      await s.mouseClickOn('password-toggle');
      s.equal(await shown(), ['group Account', 'textbox Email', 'textbox Password', 'button Show password [pressed]', 'button Sign in', 'button Reset'], 'the form with the password shown');
    },
  },
  {
    name: 'Password input kitchen-sink cards each show and hide on a press unless disabled or refused, rendered under a for',
    async run(s) {
      await s.tap('page-password-input-kitchen-sink');
      for (const id of KITCHEN) {
        const toggle = `ks-${id}-password-toggle`;
        const input = `ks-${id}-password`;
        await s.boxOf(toggle);
        const before = await s.attribute(input, 'type');
        const blocked = id === 'disabled' || id === 'cancel';
        await s.evaluate(`document.querySelector('[data-testid="${toggle}"]').click()`);
        await s.wait(16);
        s.equal(await s.attribute(input, 'type'), blocked ? before : before === 'password' ? 'text' : 'password', `the ${id} card's field type after a press`);
      }
      s.equal(await s.value('ks-default-value-password'), 'hunter22', 'the value card\'s text');
      await s.tap('ks-controlled-show');
      s.equal(await s.attribute('ks-controlled-password', 'type'), 'text', 'the controlled card after Show, having been shown by its press');
      await s.tap('ks-controlled-hide');
      s.equal(await s.attribute('ks-controlled-password', 'type'), 'password', 'the controlled card after Hide');
      await s.tap('ks-controlled-show');
      s.equal(await s.attribute('ks-controlled-password', 'type'), 'text', 'the controlled card after Show');
      s.equal(await s.pageErrors(), [], 'errors in the page');
    },
  },
  {
    name: 'Password input page has no layout finding at the largest text size',
    async run(s) {
      await s.tap('page-password-input');
      s.equal(await s.largestText('the password input page'), [], 'largest text size findings on the password input page');
    },
  },
  {
    name: 'Password input kitchen-sink page has no layout finding at the largest text size',
    async run(s) {
      await s.tap('page-password-input-kitchen-sink');
      s.equal(await s.largestText('the password input kitchen-sink page'), [], 'largest text size findings on the password input kitchen-sink page');
    },
  },
  {
    name: 'Password input a mouse press on the toggle that the window losing focus cancels leaves a later Enter on it keeping focus there',
    async run(s) {
      await s.tap('page-password-input');
      const [x, y] = await s.evaluate(`(({ left, top, width, height }) => [left + width / 2, top + height / 2])(document.querySelector('[data-testid="password-toggle"]').getBoundingClientRect())`);
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
      await s.wait(32);
      await s.evaluate("void window.dispatchEvent(new Event('blur'))");
      await s.wait(32);
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
      await s.wait(32);
      s.equal(await s.attribute('password', 'type'), 'password', 'the field after the cancelled press');
      await s.focus('password-toggle');
      await press(s, 'Enter', 'Enter', 13, '\r');
      s.equal([await s.attribute('password', 'type'), await s.focusedId()], ['text', 'password-toggle'], 'the field type and the focus after Enter on the toggle');
    },
  },
  {
    name: 'Password input a mouse press dragged off the toggle leaves a later key press on it keeping focus there',
    async run(s) {
      await s.tap('page-password-input');
      const [x, y] = await s.evaluate(`(({ left, top, width, height }) => [left + width / 2, top + height / 2])(document.querySelector('[data-testid="password-toggle"]').getBoundingClientRect())`);
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
      await s.wait(16);
      for (let at = 1; at <= 5; at += 1) { await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: y + at * 30, button: 'left', buttons: 1 }); await s.wait(16); }
      await s.carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y: y + 150, button: 'left', buttons: 0, clickCount: 1 });
      await s.wait(16);
      s.equal(await s.attribute('password', 'type'), 'password', 'the field after a press dragged off the toggle');
      await s.focus('password-toggle');
      await press(s, ' ', 'Space', 32, ' ');
      s.equal([await s.attribute('password', 'type'), await s.focusedId()], ['text', 'password-toggle'], 'the field type and the focus after Space on the toggle');
    },
  },
  {
    name: 'WebKit: password input hidden by its caller as exactPage() reports the page going into the back-forward cache',
    engine: 'webkit',
    async run({ pageAt, click, advance, equal }) {
      const page = await pageAt('page-password-input', { clock: 'playwright' });
      const at = (testId) => page.locator(`[data-testid="${testId}"]`);
      await at('password').fill('hunter22');
      await click(page, 'password-toggle');
      equal(await at('password').getAttribute('type'), 'text', 'the field once shown');
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
      await advance(page, 64);
      equal([await at('password').getAttribute('type'), await at('last-action').textContent()], ['password', 'visible: false'], 'the field and the last action after a persisted pagehide');
    },
  },
  {
    name: 'WebKit: password input a press on the toggle from elsewhere brings focus back to the field with its caret where it was',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      const page = await pageAt('page-password-input');
      const at = (testId) => page.locator(`[data-testid="${testId}"]`);
      await at('password').fill('correct horse');
      await at('password').evaluate((el) => el.setSelectionRange(3, 3));
      await page.waitForTimeout(100);
      await at('password-after').focus();
      await click(page, 'password-toggle');
      await page.waitForTimeout(100);
      equal(await at('password').evaluate((el) => [el.type, document.activeElement === el, el.selectionStart, el.selectionEnd]), ['text', true, 3, 3], 'the field after a press from elsewhere');
    },
  },
  {
    name: 'WebKit: password input shows on a press with the caret kept, and hides again',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      const page = await pageAt('page-password-input');
      const at = (testId) => page.locator(`[data-testid="${testId}"]`);
      await at('password').fill('correct horse');
      await at('password').evaluate((el) => el.setSelectionRange(2, 2));
      await click(page, 'password-toggle');
      await page.waitForTimeout(100);
      equal(await at('password').evaluate((el) => [el.type, document.activeElement === el, el.selectionStart, el.selectionEnd]), ['text', true, 2, 2], 'the field after a press');
      await click(page, 'password-toggle');
      equal(await at('password').getAttribute('type'), 'password', 'the field after a second press');
    },
  },
];
