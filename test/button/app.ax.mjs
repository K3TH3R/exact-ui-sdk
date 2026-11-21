const EXACT = { exact: true };
const pick = (element, keys) => element && Object.fromEntries(keys.map((key) => [key, key === 'states' ? element.states : element[key]]));

export default [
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
    name: 'WebKit: icon button keeps the look of a native button holding the same symbol',
    engine: 'webkit',
    async run({ pageAt, equal }) {
      const page = await pageAt(null);
      const look = (testId) => page.locator(`[data-testid="${testId}"]`).evaluate((el) => { const s = getComputedStyle(el); return [s.minWidth, s.minHeight, s.borderTopStyle, s.borderTopLeftRadius, s.paddingTop, s.backgroundColor]; });
      equal(await look('rename-session'), await look('raw-rename'), 'the look of the icon Button beside a native button holding the same symbol');
    },
  },
];
