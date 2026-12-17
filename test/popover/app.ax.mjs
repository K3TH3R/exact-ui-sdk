import { readFileSync } from 'node:fs';

const EXACT = { exact: true };
const CORPUS = JSON.parse(readFileSync(new URL('./popover-corpus.json', import.meta.url), 'utf8'));

const state = async ({ focusedId, visible, attribute }) => ({
  focus: await focusedId(),
  shown: await visible('profile-content'),
  expanded: await attribute('profile-trigger', 'aria-expanded'),
});

export default [
  {
    name: 'Popover trigger named Profile advertises a dialog, says whether it is open and controls the dialog, and a click opens it and a second click closes it',
    async run({ tap, one, attribute, visible, mouseClickOn, equal }) {
      await tap('page-popover');
      const trigger = await one('button', 'Profile', EXACT);
      equal([trigger, await attribute(trigger, 'aria-haspopup'), await attribute(trigger, 'aria-expanded'), await attribute(trigger, 'aria-controls'), await visible('profile-content')], ['profile-trigger', 'dialog', 'false', 'profile-content', false], 'the trigger named Profile and the popover before a click');
      await mouseClickOn(trigger);
      const dialog = await one('dialog', 'Edit profile', EXACT);
      equal([dialog, await visible(dialog), await attribute(trigger, 'aria-expanded'), await attribute(trigger, 'aria-controls')], ['profile-content', true, 'true', 'profile-content'], 'the dialog named Edit profile and the trigger after a click');
      await mouseClickOn(trigger);
      equal([await visible('profile-content'), await attribute(trigger, 'aria-expanded'), await attribute(trigger, 'aria-controls')], [false, 'false', 'profile-content'], 'the popover and the trigger after a second click');
    },
  },
  {
    name: 'Popover opens on Enter and on Space at its trigger, with focus on its field',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, one, visible, focusedId, equal }) {
      await tap('page-popover');
      for (const key of ['Enter', ' ']) {
        await focusNamed('button', 'Profile', EXACT);
        await keyFocused('profile-trigger', key);
        equal([await visible(await one('dialog', 'Edit profile', EXACT)), await one('textbox', 'Display name', EXACT), await focusedId()], [true, 'profile-name', 'profile-name'], `the dialog and the focus after ${JSON.stringify(key)} on the trigger`);
        await keyAtFocus('Escape');
      }
    },
  },
  {
    name: 'Popover opened by a click moves focus to its field, and Escape then closes it with focus back on the trigger',
    async run(s) {
      await s.tap('page-popover');
      await s.mouseClickOn('profile-trigger');
      s.equal(await state(s), { focus: 'profile-name', shown: true, expanded: 'true' }, 'the focus and the popover after a click on the trigger');
      await s.keyAtFocus('Escape');
      s.equal(await state(s), { focus: 'profile-trigger', shown: false, expanded: 'false' }, 'the focus and the popover after Escape');
    },
  },
  {
    name: 'Popover opened from the keyboard: Tab moves through its field, Save and Close in order and on to After, which closes it',
    async run(s) {
      await s.tap('page-popover');
      await s.focusNamed('button', 'Profile', EXACT);
      await s.keyFocused('profile-trigger', 'Enter');
      s.equal(await s.focusedId(), 'profile-name', 'the focus after Enter on the trigger');
      await s.keyAtFocus('Tab');
      s.equal([await s.one('button', 'Save', EXACT), await s.focusedId()], ['profile-save', 'profile-save'], 'the focus after Tab from the field');
      await s.keyAtFocus('Tab');
      s.equal([await s.one('button', 'Close', EXACT), await s.focusedId()], ['profile-close', 'profile-close'], 'the focus after Tab from Save');
      s.equal((await state(s)).shown, true, 'the popover with focus on Close');
      await s.keyAtFocus('Tab');
      s.equal(await state(s), { focus: 'popover-after', shown: false, expanded: 'false' }, 'the focus and the popover after Tab from Close');
    },
  },
  {
    name: 'Popover Shift+Tab from its field moves focus to its trigger with the popover still open, and Shift+Tab from the trigger to Before closes it',
    async run(s) {
      await s.tap('page-popover');
      await s.focusNamed('button', 'Profile', EXACT);
      await s.keyFocused('profile-trigger', 'Enter');
      s.equal(await s.focusedId(), 'profile-name', 'the focus after Enter on the trigger');
      await s.keyAtFocus('Shift+Tab');
      s.equal(await state(s), { focus: 'profile-trigger', shown: true, expanded: 'true' }, 'the focus and the popover after Shift+Tab from the field');
      await s.keyAtFocus('Shift+Tab');
      s.equal(await state(s), { focus: 'popover-before', shown: false, expanded: 'false' }, 'the focus and the popover after Shift+Tab from the trigger');
    },
  },
  {
    name: 'Popover closes on a second script click on its trigger while focus is in its field, reporting that it opened and then closed',
    async run(s) {
      await s.tap('page-popover');
      await s.mouseClickOn('profile-trigger');
      s.equal(await s.focusedId(), 'profile-name', 'the focus after a click on the trigger');
      await s.evaluate(`document.querySelector('[data-testid="profile-trigger"]').click()`);
      await s.wait(100);
      s.equal([await state(s), await s.text('popover-opens')], [{ focus: 'profile-trigger', shown: false, expanded: 'false' }, 'open;closed;'], 'the focus, the popover and the reported changes after a script click on the open trigger');
    },
  },
  {
    name: 'Popover closes on Escape and on its Close button, returning focus to the trigger after a key or a click opened it',
    async run(s) {
      await s.tap('page-popover');
      for (const [open, how] of [['key', 'Escape'], ['key', 'Close'], ['click', 'Escape'], ['click', 'Close']]) {
        if (open === 'key') {
          await s.focusNamed('button', 'Profile', EXACT);
          await s.keyFocused('profile-trigger', 'Enter');
          s.equal(await s.focusedId(), 'profile-name', 'the focus after Enter on the trigger');
        } else await s.mouseClickOn('profile-trigger');
        if (how === 'Close') {
          await s.focusNamed('button', 'Close', EXACT);
          await s.keyFocused('profile-close', 'Enter');
        } else await s.keyAtFocus('Escape');
        s.equal(await state(s), { focus: 'profile-trigger', shown: false, expanded: 'false' }, `the focus and the popover after ${how}, opened by a ${open}`);
      }
    },
  },
  {
    name: 'Popover is named by its title and described by its description each time focus moves into it, as focus arrives',
    async run({ tap, focusNamed, keyFocused, keyAtFocus, evaluate, focusedId, equal }) {
      await tap('page-popover');
      await evaluate(`(() => { window.__named = []; document.addEventListener('focusin', (event) => { const dialog = event.target.closest('[role="dialog"]'); if (!dialog) return; const text = (ids) => (ids ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? '?').join(' '); window.__named.push([dialog.getAttribute('aria-label'), text(dialog.getAttribute('aria-labelledby')), text(dialog.getAttribute('aria-describedby'))]); }, true); })()`);
      for (const time of [1, 2]) {
        await focusNamed('button', 'Profile', EXACT);
        await keyFocused('profile-trigger', 'Enter');
        equal(await focusedId(), 'profile-name', `the focus after Enter on the trigger, open ${time}`);
        await keyAtFocus('Escape');
      }
      equal(await evaluate('window.__named'), [[null, 'Edit profile', 'Your name appears on your posts.'], [null, 'Edit profile', 'Your name appears on your posts.']], 'the dialog\'s aria-label and the text its aria-labelledby and aria-describedby name as focus moved into it, on both openings');
    },
  },
  {
    name: 'Popover whose initial focus is its own trigger leaves focus on the trigger as it opens, and Shift+Tab from the trigger to Before closes it',
    async run(s) {
      await s.tap('page-popover-focus-none');
      await s.focusNamed('button', 'Profile', EXACT);
      await s.keyFocused('profile-trigger', 'Enter');
      await s.wait(100);
      s.equal(await state(s), { focus: 'profile-trigger', shown: true, expanded: 'true' }, 'the focus and the popover after Enter on the trigger');
      await s.keyAtFocus('Shift+Tab');
      s.equal(await state(s), { focus: 'popover-before', shown: false, expanded: 'false' }, 'the focus and the popover after Shift+Tab from the trigger');
    },
  },
  {
    name: 'Popover opened by a script click on its trigger or from code moves focus to its field, and one opened from code returns focus to what opened it',
    async run(s) {
      await s.tap('page-popover');
      await s.evaluate(`document.querySelector('[data-testid="profile-trigger"]').click()`);
      s.equal(await state(s), { focus: 'profile-name', shown: true, expanded: 'true' }, 'the focus and the popover after a script click on the trigger');
      await s.keyAtFocus('Escape');
      await s.focusNamed('button', 'Open with controller', EXACT);
      await s.keyFocused('popover-from-code', 'Enter');
      s.equal(await state(s), { focus: 'profile-name', shown: true, expanded: 'true' }, 'the focus and the popover after Enter on Open with controller');
      await s.keyAtFocus('Escape');
      s.equal(await state(s), { focus: 'popover-from-code', shown: false, expanded: 'false' }, 'the focus and the popover after Escape');
    },
  },
  {
    name: 'Popover tapped open on a touch screen focuses the popover itself',
    async run(s) {
      await s.tap('page-popover');
      await s.touchTap('profile-trigger');
      s.equal(await state(s), { focus: 'profile-content', shown: true, expanded: 'true' }, 'the focus and the popover after a tap on the trigger');
    },
  },
  {
    name: 'Popover stays open when a button inside it is pressed or its title is clicked',
    async run(s) {
      await s.tap('page-popover');
      await s.mouseClickOn('profile-trigger');
      await s.mouseClickOn(await s.one('button', 'Save', EXACT));
      s.equal([await s.lastAction(), (await state(s)).shown], ['save', true], 'the last action and the popover after a click on Save');
      await s.mouseClickOn(await s.one('heading', 'Edit profile', EXACT));
      s.equal((await state(s)).shown, true, 'the popover after a click on its title');
    },
  },
  {
    name: 'Popover stays open on a click on a button inside it that has no ID, and that button\'s press runs',
    async run(s) {
      await s.tap('page-popover-plain');
      await s.mouseClickOn('p-trigger');
      s.equal(await s.focusedId(), 'p-content', 'the focus after a click on Share');
      await s.mouseClickOn('plain-copy');
      s.equal([await s.visible('p-content'), await s.lastAction(), await s.text('popover-opens')], [true, 'copy', 'open;'], 'the popover, the last action and the reported changes after a click on Copy');
    },
  },
  {
    name: 'Popover stays open on a click on an SDK Button inside it whose ID does not start with the popover\'s, and the Button\'s press runs',
    async run(s) {
      await s.tap('page-popover-plain');
      await s.mouseClickOn('p-trigger');
      await s.mouseClickOn('save');
      s.equal([await s.visible('p-content'), await s.lastAction(), await s.text('popover-opens')], [true, 'save', 'open;'], 'the popover, the last action and the reported changes after a click on Save draft');
    },
  },
  {
    name: 'Popover stays open on a click on a link inside it that has no ID, and the click reaches the link',
    async run(s) {
      await s.tap('page-popover-plain');
      await s.evaluate(`(() => { const link = document.querySelector('[data-testid="plain-help"]'); link.addEventListener('click', (event) => { event.preventDefault(); link.dataset.clicked = String(Number(link.dataset.clicked ?? 0) + 1); }); })()`);
      await s.mouseClickOn('p-trigger');
      await s.mouseClickOn('plain-help');
      s.equal([await s.visible('p-content'), await s.attribute('plain-help', 'data-clicked'), await s.text('popover-opens')], [true, '1', 'open;'], 'the popover, the clicks Help heard and the reported changes after a click on Help');
    },
  },
  {
    name: 'Popover holding controls without its ID prefix still closes on a click outside and on Shift+Tab past its trigger, and stays open on Tab toward those controls',
    async run(s) {
      await s.tap('page-popover-plain');
      await s.mouseClickOn('p-trigger');
      await s.mouseClickOn('plain-copy');
      await s.mouseClickAt(5, 5);
      s.equal(await s.visible('p-content'), false, 'the popover after a click on Copy and then at 5, 5');
      await s.focus('p-trigger');
      await s.keyFocused('p-trigger', 'Enter');
      s.equal(await s.focusedId(), 'p-content', 'the focus after Enter on Share');
      await s.keyAtFocus('Shift+Tab');
      s.equal([await s.focusedId(), await s.visible('p-content')], ['p-trigger', true], 'the focus and the popover after Shift+Tab from the content');
      await s.keyAtFocus('Shift+Tab');
      s.equal([await s.focusedId(), await s.visible('p-content')], ['plain-before', false], 'the focus and the popover after Shift+Tab from the trigger to Before, which has no ID');
      await s.focus('p-trigger');
      await s.keyFocused('p-trigger', 'Enter');
      await s.keyAtFocus('Tab');
      s.equal([await s.focusedId(), await s.visible('p-content')], ['plain-copy', true], 'the focus on Copy and the popover open after Tab from the content toward Copy, which has no ID');
    },
  },
  {
    name: 'Popover tapped inside where the tap moves no focus stays open on Tab toward a control without its ID prefix',
    async run(s) {
      await s.tap('page-popover-plain');
      await s.touchTap('p-trigger');
      s.equal(await s.focusedId(), 'p-content', 'the focus after a tap on Share');
      await s.touchTap('p-title');
      s.equal([await s.focusedId(), await s.visible('p-content')], ['p-content', true], 'the focus and the popover after a tap on the title');
      await s.keyAtFocus('Tab');
      s.equal([await s.focusedId(), await s.visible('p-content')], ['plain-copy', true], 'the focus on Copy and the popover open after Tab toward Copy');
    },
  },
  {
    name: 'Popover tapped inside where the tap moves no focus closes when a script then moves focus outside it',
    async run(s) {
      await s.tap('page-popover-plain');
      await s.touchTap('p-trigger');
      await s.touchTap('p-title');
      await s.wait(200);
      s.equal([await s.focusedId(), await s.visible('p-content')], ['p-content', true], 'the focus and the popover after a tap on the title');
      await s.focus('plain-after');
      s.equal([await s.focusedId(), await s.visible('p-content')], ['plain-after', false], 'the focus and the popover after a script moved focus to After');
    },
  },
  {
    name: 'Popover tapped open on a touch screen stays open on taps on its ID-less button, its SDK Button and its link, each of which the press reaches',
    async run(s) {
      await s.tap('page-popover-plain');
      await s.evaluate(`(() => { const link = document.querySelector('[data-testid="plain-help"]'); link.addEventListener('click', (event) => { event.preventDefault(); link.dataset.clicked = String(Number(link.dataset.clicked ?? 0) + 1); }); })()`);
      await s.touchTap('p-trigger');
      await s.touchTap('plain-copy');
      s.equal([await s.visible('p-content'), await s.lastAction()], [true, 'copy'], 'the popover and the last action after a tap on Copy');
      await s.touchTap('save');
      s.equal([await s.visible('p-content'), await s.lastAction()], [true, 'save'], 'the popover and the last action after a tap on Save draft');
      await s.touchTap('plain-help');
      s.equal([await s.visible('p-content'), await s.attribute('plain-help', 'data-clicked'), await s.text('popover-opens')], [true, '1', 'open;'], 'the popover, the clicks Help heard and the reported changes after a tap on Help');
    },
  },
  {
    name: 'Popover closes on a click outside it, and a click on After reaches After and leaves focus there',
    async run(s) {
      await s.tap('page-popover');
      await s.mouseClickOn('profile-trigger');
      await s.mouseClickAt(5, 5);
      s.equal((await state(s)).shown, false, 'the popover after a click at 5, 5');
      await s.evaluate(`(() => { const after = document.querySelector('[data-testid="popover-after"]'); after.addEventListener('click', () => (after.dataset.clicked = '')); })()`);
      await s.mouseClickOn('profile-trigger');
      await s.mouseClickOn(await s.one('button', 'After', EXACT));
      s.equal([await state(s), await s.attribute('popover-after', 'data-clicked')], [{ focus: 'popover-after', shown: false, expanded: 'false' }, ''], 'the focus, the popover and After after a click on After');
    },
  },
  {
    name: 'Popover closed by a click on empty space returns focus to its trigger',
    async run(s) {
      await s.tap('page-popover');
      await s.focusNamed('button', 'Profile', EXACT);
      await s.keyFocused('profile-trigger', 'Enter');
      s.equal(await s.focusedId(), 'profile-name', 'the focus after Enter on the trigger');
      await s.mouseClickAt(5, 300);
      s.equal(await state(s), { focus: 'profile-trigger', shown: false, expanded: 'false' }, 'the focus and the popover after a click at 5, 300');
    },
  },
  {
    name: 'Popover moves no focus when focus has already left it: focus moved to After closes it and stays on After, also after an action closes it',
    async run(s) {
      await s.tap('page-popover');
      await s.focusNamed('button', 'Profile', EXACT);
      await s.keyFocused('profile-trigger', 'Enter');
      await s.focus('popover-after');
      s.equal(await state(s), { focus: 'popover-after', shown: false, expanded: 'false' }, 'the focus and the popover after focus moved to After');
      await s.evaluate(`document.querySelector('[data-testid="profile-content"]').hidePopover()`);
      await s.wait(100);
      s.equal(await state(s), { focus: 'popover-after', shown: false, expanded: 'false' }, 'the focus and the popover after a script closed it again');
    },
  },
  {
    name: 'Popover opened from an action returns focus to the control that opened it when a click on empty space closes it',
    async run(s) {
      await s.tap('page-popover');
      await s.focusNamed('button', 'Open with controller', EXACT);
      await s.keyFocused('popover-from-code', 'Enter');
      s.equal(await s.focusedId(), 'profile-name', 'the focus after Enter on Open with controller');
      await s.mouseClickAt(5, 300);
      s.equal(await state(s), { focus: 'popover-from-code', shown: false, expanded: 'false' }, 'the focus and the popover after a click at 5, 300');
    },
  },
  {
    name: 'Popover selects the text of the field it focuses as it opens, so typing replaces it',
    async run(s) {
      await s.tap('page-popover');
      await s.mouseClickOn('profile-trigger');
      s.equal([await s.focusedId(), (await s.range('profile-name')).slice(0, 2)], ['profile-name', [0, 3]], 'the focus and the selection in Display name after a click on the trigger');
      await s.insertText('B');
      s.equal(await s.value('profile-name'), 'B', 'Display name after typing B');
    },
  },
  {
    name: 'Popover opened from an action while focus is in a rich-text editor returns focus to the editor on Escape',
    async run(s) {
      await s.tap('page-popover-editor');
      s.equal(await s.evaluate(`(() => { const el = document.getElementById('notes'); el.focus(); return [el.isContentEditable, document.activeElement === el]; })()`), [true, true], 'the notes editor, editable and focused');
      await s.evaluate(`document.getElementById('profile-content').showPopover({ source: document.getElementById('profile-trigger') })`);
      await s.wait(100);
      s.equal(await s.focusedId(), 'profile-name', 'the focus once an action opened the popover');
      await s.keyAtFocus('Escape');
      s.equal([await s.evaluate(`document.activeElement === document.getElementById('notes')`), await s.visible('profile-content')], [true, false], 'the focus back in the notes editor and the popover closed after Escape');
    },
  },
  {
    name: 'Popover closes when focus moves to an element outside it even when that element\'s ID starts with its own',
    async run(s) {
      await s.tap('page-popover');
      await s.focusNamed('button', 'Profile', EXACT);
      await s.keyFocused('profile-trigger', 'Enter');
      await s.focus('profile-elsewhere');
      s.equal(await state(s), { focus: 'profile-elsewhere', shown: false, expanded: 'false' }, 'the focus and the popover after focus moved to Elsewhere, whose ID starts with profile-');
    },
  },
  {
    name: 'Popover stays open on an Escape keydown an input method is composing, and closes on the next Escape',
    async run(s) {
      await s.tap('page-popover');
      await s.focusNamed('button', 'Profile', EXACT);
      await s.keyFocused('profile-trigger', 'Enter');
      s.equal(await s.focusedId(), 'profile-name', 'the focus after Enter on the trigger');
      await s.evaluate(`document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, cancelable: true }))`);
      await s.wait(100);
      s.equal((await state(s)).shown, true, 'the popover after a composing Escape');
      await s.keyAtFocus('Escape');
      s.equal((await state(s)).shown, false, 'the popover after Escape');
    },
  },
  {
    name: 'Popover stays open when the window loses focus',
    async run(s) {
      await s.tap('page-popover');
      await s.mouseClickOn('profile-trigger');
      await s.evaluate(`window.dispatchEvent(new Event('blur'))`);
      await s.wait(100);
      s.equal((await state(s)).shown, true, 'the popover after the window blurred');
    },
  },
  {
    name: 'Popover opens below its trigger 8 px away and keeps its padding, border and visible overflow',
    async run({ tap, mouseClickOn, boxOf, evaluate, equal }) {
      await tap('page-popover');
      await mouseClickOn('profile-trigger');
      const popup = await boxOf('profile-content');
      const anchor = await boxOf('profile-trigger');
      equal(Math.round(popup.y - (anchor.y + anchor.height)), 8, 'the gap from the trigger\'s bottom edge to the popover');
      equal(await evaluate(`(({ overflow, paddingTop, borderTopWidth }) => ({ overflow, paddingTop, borderTopWidth }))(getComputedStyle(document.querySelector('[data-testid="profile-content"]')))`), { overflow: 'visible', paddingTop: '12px', borderTopWidth: '1px' }, 'the popover\'s overflow, padding and border');
    },
  },
  {
    name: 'Popover asked for the right side opens beside its trigger, past its right edge, in a window as wide as upstream\'s',
    async run({ tap, mouseClickOn, boxOf, carrierCall, wait, equal }) {
      await carrierCall('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
      await wait(50);
      await tap('page-popover-right');
      await mouseClickOn('profile-trigger');
      const popup = await boxOf('profile-content');
      const anchor = await boxOf('profile-trigger');
      equal(popup.x >= anchor.x + anchor.width - 1, true, `the popover at ${popup.x} beside the trigger whose right edge is ${anchor.x + anchor.width}`);
    },
  },
  {
    name: 'Popover asked for the top side opens above its trigger, its bottom edge at or above the trigger\'s top',
    async run({ tap, mouseClickOn, boxOf, equal }) {
      await tap('page-popover-top');
      await mouseClickOn('profile-trigger');
      const popup = await boxOf('profile-content');
      const anchor = await boxOf('profile-trigger');
      equal([anchor.y > popup.height + 8, popup.height > 0, popup.y + popup.height <= anchor.y + 0.5], [true, true, true], `the popover from ${popup.y} to ${popup.y + popup.height} above the trigger whose top is ${anchor.y}`);
    },
  },
  {
    name: 'Popover asked for the left side of a trigger near the bottom-left corner, aligned to its start, opens on the right side rather than over the trigger, in a window as wide as upstream\'s',
    async run({ tap, mouseClickOn, boxOf, evaluate, carrierCall, wait, equal }) {
      await carrierCall('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
      await wait(50);
      await tap('page-popover-kitchen-sink');
      await evaluate(`Object.assign(document.querySelector('[data-testid="ks-place-left-start-trigger"]').style, { position: 'fixed', zIndex: 100, left: '125px', top: '670px' })`);
      await mouseClickOn('ks-place-left-start-trigger');
      const anchor = await evaluate(`document.querySelector('[data-testid="ks-place-left-start-trigger"]').getBoundingClientRect().toJSON()`);
      const popup = await evaluate(`document.querySelector('[data-testid="ks-place-left-start-content"]').getBoundingClientRect().toJSON()`);
      equal([popup.left >= anchor.right, popup.bottom <= 720, popup.top >= 0], [true, true, true], `the popover at ${JSON.stringify(popup)} right of the trigger at ${JSON.stringify(anchor)} and inside the window`);
    },
  },
  {
    name: 'Popover at the bottom of the window flips above its trigger and stays against it as its content grows',
    async run({ tap, mouseClickOn, boxOf, evaluate, wait, equal }) {
      await tap('page-popover-bottom');
      await mouseClickOn('profile-trigger');
      const gap = async () => { const popup = await boxOf('profile-content'); const anchor = await boxOf('profile-trigger'); return Math.round(anchor.y - (popup.y + popup.height)); };
      equal(await gap(), 8, 'the gap from the popover\'s bottom edge to the trigger');
      const before = (await boxOf('profile-content')).height;
      await evaluate(`document.querySelector('[data-testid="profile-content"]').append(Object.assign(document.createElement('p'), { textContent: 'More' }))`);
      await wait(50);
      equal([(await boxOf('profile-content')).height > before, await gap()], [true, 8], 'the popover taller and the gap after a paragraph was added');
    },
  },
  {
    name: 'Popover follows its trigger when the page scrolls',
    async run({ tap, mouseClickOn, boxOf, evaluate, wait, equal }) {
      await tap('page-popover-tall');
      await mouseClickOn('profile-trigger');
      await evaluate('scrollTo(0, 10)');
      await wait(50);
      const popup = await boxOf('profile-content');
      const anchor = await boxOf('profile-trigger');
      equal([await evaluate('scrollY'), Math.round(popup.y - (anchor.y + anchor.height))], [10, 8], 'the page scroll and the gap below the trigger after scrolling 10 px');
    },
  },
  {
    name: 'Popover nested in another: using it keeps both open, Escape closes only it with focus back on its trigger, and a click outside closes both',
    async run(s) {
      await s.tap('page-popover-nested');
      const open = async () => {
        await s.mouseClickOn('profile-trigger');
        await s.mouseClickOn(await s.one('button', 'More', EXACT));
        s.equal([await s.one('dialog', 'More options', EXACT), await s.focusedId()], ['profile-more-content', 'profile-more-archive'], 'the nested dialog named More options and the focus after a click on More');
      };
      await open();
      await s.mouseClickOn(await s.one('button', 'Archive', EXACT));
      s.equal([await s.lastAction(), await s.visible('profile-more-content'), await s.visible('profile-content')], ['archive', true, true], 'the last action and both popovers after a click on Archive');
      await s.keyAtFocus('Escape');
      s.equal([await s.named('dialog', 'More options', EXACT), await s.visible('profile-content'), await s.focusedId()], [[], true, 'profile-more-trigger'], 'the nested dialog, the outer popover and the focus after Escape');
      await s.mouseClickOn(await s.one('button', 'More', EXACT));
      await s.mouseClickAt(5, 5);
      s.equal([await s.named('dialog', '', {}), await s.visible('profile-content'), await s.visible('profile-more-content')], [[], false, false], 'every dialog after a click at 5, 5');
    },
  },
  {
    name: 'Popover holding a menu: choosing an item closes only the menu with focus on its trigger, Escape closes only the menu, and a click outside closes both',
    async run(s) {
      await s.tap('page-popover-menu');
      await s.mouseClickOn('profile-trigger');
      await s.mouseClickOn(await s.one('button', 'Actions', EXACT));
      s.equal([await s.one('menu', 'Actions', EXACT), await s.visible('profile-content')], ['profile-actions', true], 'the menu named Actions and the popover after a click on Actions');
      await s.mouseClickOn(await s.one('menuitem', 'Duplicate', EXACT));
      s.equal([await s.named('menu', 'Actions', EXACT), await s.visible('profile-content'), await s.focusedId(), await s.lastAction()], [[], true, 'profile-actions-trigger', 'duplicate'], 'the menu, the popover, the focus and the last action after a click on Duplicate');
      await s.keyFocused('profile-actions-trigger', 'Enter');
      s.equal(await s.focusedId(), 'profile-duplicate', 'the focus after Enter on Actions');
      await s.keyAtFocus('Escape');
      s.equal([await s.named('menu', 'Actions', EXACT), await s.visible('profile-content'), await s.focusedId()], [[], true, 'profile-actions-trigger'], 'the menu, the popover and the focus after Escape');
      await s.mouseClickOn(await s.one('button', 'Actions', EXACT));
      await s.mouseClickAt(5, 5);
      s.equal([await s.named('menu', 'Actions', EXACT), await s.visible('profile-content')], [[], false], 'the menu and the popover after a click at 5, 5');
    },
  },
  {
    name: 'Popover ends open, once, after nine quick clicks on its trigger',
    async run(s) {
      await s.tap('page-popover');
      for (let k = 0; k < 9; k += 1) await s.mouseClickOn('profile-trigger');
      s.equal([(await state(s)).expanded, (await state(s)).shown, await s.named('dialog', '', {})], ['true', true, ['profile-content']], 'the trigger, the popover and the dialogs after nine clicks');
    },
  },
  {
    name: 'Popover without a title is named by its trigger, and a title it is given later names it',
    async run({ tap, mouseClickOn, one, named, keyAtFocus, attribute, equal }) {
      await tap('page-popover-untitled');
      await mouseClickOn('profile-trigger');
      equal([await one('dialog', 'Profile', EXACT), await named('heading', 'Edit profile', EXACT), await attribute('profile-content', 'aria-labelledby'), await attribute('profile-content', 'aria-label')], ['profile-content', [], 'profile-trigger', null], 'the dialog named Profile by its trigger and no title after a click');
      await keyAtFocus('Escape');
      await mouseClickOn(await one('button', 'Give it a title', EXACT));
      await mouseClickOn('profile-trigger');
      equal([await one('dialog', 'Edit profile', EXACT), await attribute('profile-content', 'aria-labelledby')], ['profile-content', 'profile-title'], 'the dialog named Edit profile once it has a title');
    },
  },
  {
    name: 'Popover exposes its heading, description, field, Save and Close in order, is never modal, and has no findings closed or open',
    async run({ tap, mouseClickOn, ax, elements, findings, attribute, equal }) {
      await tap('page-popover');
      equal(await findings(), [], 'findings while closed');
      await mouseClickOn('profile-trigger');
      const dialog = await ax('profile-content');
      const all = await elements();
      const parentOf = (element) => all.find((other) => other.i === element.parent);
      const inside = (element) => { for (let at = parentOf(element); at; at = parentOf(at)) if (at.i === dialog.i) return true; return false; };
      const under = (element, roles) => { for (let at = parentOf(element); at && at.i !== dialog.i; at = parentOf(at)) if (roles.includes(at.role)) return true; return false; };
      const tree = all.filter((element) => inside(element) && !['generic', 'none', 'InlineTextBox'].includes(element.role) && !(element.role === 'StaticText' && under(element, ['heading', 'button', 'textbox']))).map((element) => [element.role, element.name ?? '', element.value ?? null, element.states?.level ?? null]);
      equal([dialog.role, dialog.name, dialog.states.modal ?? false, await attribute('profile-content', 'aria-modal')], ['dialog', 'Edit profile', false, null], 'the dialog');
      equal(tree, [['heading', 'Edit profile', null, 2], ['paragraph', '', null, null], ['StaticText', 'Your name appears on your posts.', null, null], ['StaticText', 'Display name', null, null], ['textbox', 'Display name', 'Ada', null], ['button', 'Save', null, null], ['button', 'Close', null, null]], 'the accessibility tree of the dialog named Edit profile');
      equal(await findings(), [], 'findings while open');
    },
  },
  {
    name: 'Popover used from the keyboard: Tab from Before reaches Profile unexpanded with a dialog popup, Enter opens it on Display name, Tab reaches Save and Close, and Enter on Close returns to Profile unexpanded',
    async run({ tap, focus, keyAtFocus, focusedId, ax, equal }) {
      await tap('page-popover');
      await focus('popover-before');
      await keyAtFocus('Tab');
      const trigger = await ax('profile-trigger');
      equal([await focusedId(), trigger.role, trigger.name, trigger.states.expanded ?? false, trigger.states.haspopup ?? null], ['profile-trigger', 'button', 'Profile', false, 'dialog'], 'the focused trigger after Tab from Before');
      await keyAtFocus('Enter');
      const dialog = await ax('profile-content');
      const field = await ax('profile-name');
      equal([await focusedId(), dialog.name, dialog.description, field.role, field.name, field.value], ['profile-name', 'Edit profile', 'Your name appears on your posts.', 'textbox', 'Display name', 'Ada'], 'the dialog and the focused field after Enter');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'profile-save', 'the focus after Tab');
      await keyAtFocus('Tab');
      equal(await focusedId(), 'profile-close', 'the focus after Tab again');
      await keyAtFocus('Enter');
      const back = await ax('profile-trigger');
      equal([await focusedId(), back.states.expanded ?? false], ['profile-trigger', false], 'the focused trigger after Enter on Close');
    },
  },
  {
    name: 'Popover opened by a click whose press leaves focus elsewhere still returns focus to its trigger on Escape',
    async run(s) {
      await s.tap('page-popover');
      await s.evaluate(`document.querySelector('[data-testid="profile-trigger"]').addEventListener('mousedown', (event) => event.preventDefault())`);
      await s.focus('popover-before');
      await s.mouseClickOn('profile-trigger');
      await s.keyAtFocus('Escape');
      s.equal(await state(s), { focus: 'profile-trigger', shown: false, expanded: 'false' }, 'the focus and the popover after Escape');
    },
  },
  {
    name: 'Popover with a disabled trigger is a disabled button that opens nothing',
    async run({ tap, one, ax, mouseClickOn, visible, equal }) {
      await tap('page-popover-disabled');
      const trigger = await one('button', 'Profile', EXACT);
      equal((await ax(trigger)).states.disabled, true, 'the trigger named Profile, disabled');
      await mouseClickOn(trigger);
      equal(await visible('profile-content'), false, 'the popover after a click on the disabled trigger');
    },
  },
  {
    name: 'Popover kitchen sink: every card opens on a click and closes on Escape',
    async run({ tap, evaluate, mouseClickOn, visible, keyAtPage, equal }) {
      await tap('page-popover-kitchen-sink');
      const cards = await evaluate(`[...document.querySelectorAll('[data-testid^="ks-"][data-testid$="-trigger"]')].filter((el) => !el.closest('[popover]')).map((el) => el.dataset.testid)`);
      equal(cards.length, 28, 'the kitchen sink\'s top-level triggers');
      for (const trigger of cards) {
        const id = trigger.slice(0, -'-trigger'.length);
        await evaluate(`document.querySelector('[data-testid="${trigger}"]').scrollIntoView({ block: 'center' })`);
        await mouseClickOn(trigger);
        equal(await visible(`${id}-content`), true, `${id} after a click on its trigger`);
        await keyAtPage('Escape');
        equal(await visible(`${id}-content`), false, `${id} after Escape`);
      }
    },
  },
  {
    name: 'Popover open state, reported changes and trigger attributes follow upstream\'s popover over every press sequence in the recorded corpus',
    async run({ tap, evaluate, mouseClickOn, visible, keyAtPage, attribute, equal }) {
      await tap('page-popover-corpus');
      await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="popover-corpus"]'), ${JSON.stringify(CORPUS.cases.map((row) => row[0]).join('\n'))})`);
      equal(await attribute('corpus-0-content', 'aria-describedby'), null, 'aria-describedby on a popover without a description');
      for (const [i, row] of CORPUS.cases.entries()) {
        const id = `corpus-${i}`; await evaluate(`document.querySelector('[data-testid="${id}-trigger"]').scrollIntoView({ block: 'center', behavior: 'instant' })`);
        for (const step of row[1]) {
          if (step === 'T') await mouseClickOn(`${id}-trigger`);
          else if (await visible(`${id}-content`)) await mouseClickOn(`${id}-close`);
        }
        const seen = await evaluate(`((id) => { const trigger = document.querySelector('[data-testid="' + id + '-trigger"]'); const bit = (flag) => (flag ? '1' : '0'); const content = document.querySelector('[data-testid="' + id + '-content"]'); return [document.querySelector('[data-testid="' + id + '-reported"]').textContent, trigger.getAttribute('aria-expanded'), bit(trigger.getAttribute('aria-controls') === id + '-content'), bit(trigger.disabled), bit(content.matches(':popover-open'))]; })(${JSON.stringify(id)})`);
        equal(row[4], row[6], `row ${i}: upstream names the content in aria-controls exactly while it is shown`);
        equal(seen, [row[2], row[3], '1', row[5], row[6]], `row ${i}: disabled ${row[0]}, steps ${JSON.stringify(row[1])}`);
        if (await visible(`${id}-content`)) await keyAtPage('Escape');
      }
    },
  },
  {
    name: 'Popover page has no layout finding at the largest text size with the popover open, other than the popover lying over the page',
    async run({ tap, mouseClickOn, largestText, equal }) {
      await tap('page-popover');
      await mouseClickOn('profile-trigger');
      equal((await largestText('the popover Edit profile')).filter((line) => !/^\s+overlap\s/.test(line)), [], 'largest text size findings other than the open popover overlapping the page');
    },
  },
  {
    name: 'WebKit: popover opens on a click with focus on its field, Tab moves through it and on to After, which closes it, and Escape returns focus to the trigger',
    engine: 'webkit',
    async run({ pageAt, click, key, focusedId, equal }) {
      const page = await pageAt('page-popover');
      const shown = () => page.locator('[data-testid="profile-content"]').isVisible();
      await click(page, 'profile-trigger');
      equal([await focusedId(page), await shown()], ['profile-name', true], 'the focus and the popover after a click on the trigger');
      await key(page, 'Escape');
      equal([await focusedId(page), await shown()], ['profile-trigger', false], 'the focus and the popover after Escape');
      await click(page, 'profile-trigger');
      for (const next of ['profile-save', 'profile-close']) {
        await key(page, 'Tab');
        equal(await focusedId(page), next, `the focus after Tab toward ${next}`);
      }
      await key(page, 'Tab');
      equal([await focusedId(page), await shown()], ['popover-after', false], 'the focus and the popover after Tab from Close');
      await click(page, 'profile-trigger');
      await page.mouse.click(5, 300);
      await page.waitForTimeout(150);
      equal([await focusedId(page), await shown()], ['profile-trigger', false], 'the focus and the popover after a click on empty space');
    },
  },
  {
    name: 'WebKit: popover tapped open on a touch screen focuses the popover itself, and a tap outside closes it',
    engine: 'webkit',
    async run({ pageAt, tapOn, focusedId, equal }) {
      const page = await pageAt('page-popover', { touch: true });
      const shown = () => page.locator('[data-testid="profile-content"]').isVisible();
      await tapOn(page, 'profile-trigger');
      equal([await focusedId(page), await shown()], ['profile-content', true], 'the focus and the popover after a tap on the trigger');
      await tapOn(page, 'popover-after');
      equal(await shown(), false, 'the popover after a tap on After');
    },
  },
  {
    name: 'WebKit: popover stays open on clicks and on taps on its ID-less button, its SDK Button and its link, each of which the press reaches, and Shift+Tab and a second script click close it as upstream does',
    engine: 'webkit',
    async run({ pageAt, click, tapOn, key, focus, focusedId, scriptClick, equal }) {
      for (const touch of [false, true]) {
        const page = await pageAt('page-popover-plain', { touch });
        const how = touch ? 'tap' : 'click';
        const press = (testId) => (touch ? tapOn(page, testId) : click(page, testId));
        const shown = () => page.locator('[data-testid="p-content"]').isVisible();
        const last = () => page.locator('[data-testid="last-action"]').textContent();
        await page.locator('[data-testid="plain-help"]').evaluate((link) => link.addEventListener('click', (event) => { event.preventDefault(); link.dataset.clicked = String(Number(link.dataset.clicked ?? 0) + 1); }));
        await press('p-trigger');
        for (const [control, expected] of [['plain-copy', 'copy'], ['save', 'save']]) {
          await press(control);
          equal([await shown(), await last()], [true, expected], `the popover and the last action after a ${how} on ${control}`);
        }
        await press('plain-help');
        equal([await shown(), await page.locator('[data-testid="plain-help"]').getAttribute('data-clicked')], [true, '1'], `the popover and the clicks Help heard after a ${how} on Help`);
        if (touch) {
          await tapOn(page, 'p-title');
          await focus(page, 'plain-after');
          equal([await focusedId(page), await shown()], ['plain-after', false], 'the focus and the popover after a tap on the title and a script moving focus to After');
        }
      }
      const page = await pageAt('page-popover');
      const shown = () => page.locator('[data-testid="profile-content"]').isVisible();
      await focus(page, 'profile-trigger');
      await key(page, 'Enter');
      equal(await focusedId(page), 'profile-name', 'the focus after Enter on Profile');
      await key(page, 'Shift+Tab');
      equal([await focusedId(page), await shown()], ['profile-trigger', true], 'the focus and the popover after Shift+Tab from the field');
      await key(page, 'Shift+Tab');
      equal([await focusedId(page), await shown()], ['popover-before', false], 'the focus and the popover after Shift+Tab from the trigger');
      await click(page, 'profile-trigger');
      await scriptClick(page, 'profile-trigger');
      equal([await focusedId(page), await shown(), await page.locator('[data-testid="popover-opens"]').textContent()], ['profile-trigger', false, 'open;closed;open;closed;'], 'the focus, the popover and the reported changes after a click and a script click on the trigger');
    },
  },
  {
    name: 'WebKit: popover opens below its trigger 8 px away, flips above it at the bottom of the window, and opens right of a trigger near the bottom-left corner that asks for its left',
    engine: 'webkit',
    async run({ pageAt, click, equal }) {
      for (const [button, side] of [['page-popover', 'below'], ['page-popover-bottom', 'above']]) {
        const page = await pageAt(button);
        await click(page, 'profile-trigger');
        const popup = await page.locator('[data-testid="profile-content"]').boundingBox();
        const anchor = await page.locator('[data-testid="profile-trigger"]').boundingBox();
        equal(Math.round(side === 'below' ? popup.y - (anchor.y + anchor.height) : anchor.y - (popup.y + popup.height)), 8, `the gap between the trigger and the popover ${side} it`);
      }
      const page = await pageAt('page-popover-kitchen-sink');
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.locator('[data-testid="ks-place-left-start-trigger"]').evaluate((el) => Object.assign(el.style, { position: 'fixed', zIndex: 100, left: '125px', top: '670px' }));
      await click(page, 'ks-place-left-start-trigger');
      const anchor = await page.locator('[data-testid="ks-place-left-start-trigger"]').boundingBox();
      const popup = await page.locator('[data-testid="ks-place-left-start-content"]').boundingBox();
      equal([popup.x >= anchor.x + anchor.width, popup.y + popup.height <= 720], [true, true], `the popover at ${JSON.stringify(popup)} right of the trigger at ${JSON.stringify(anchor)} and inside the window`);
    },
  },
  {
    name: 'Popover plays entrance and exit animations, reopens cleanly mid-exit, and rapid toggling ends in a consistent state',
    async run(s) {
      await s.tap('page-popover');
      await s.mouseClickOn('profile-trigger');
      const enterAnim = await s.evaluate(`(() => { const el = document.querySelector('[data-testid="profile-content"]'); return { open: el.matches(':popover-open'), anim: getComputedStyle(el).animationName }; })()`);
      s.equal([enterAnim.open, enterAnim.anim !== 'none'], [true, true], 'popover opens with an entrance animation');
      // Rapid toggle open/close sequence ends cleanly closed, then reopen ends cleanly open
      await s.mouseClickOn('profile-trigger');
      await s.mouseClickOn('profile-trigger');
      s.equal([await s.visible('profile-content'), await s.attribute('profile-trigger', 'aria-expanded')], [true, 'true'], 'reopening popover immediately during exit animation leaves it cleanly open');
      await s.mouseClickOn('profile-trigger');
      await s.wait(140);
      s.equal([await s.visible('profile-content'), await s.attribute('profile-trigger', 'aria-expanded')], [false, 'false'], 'closing popover settles closed after its exit animation');
    },
  },
];
