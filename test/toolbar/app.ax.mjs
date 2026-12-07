import { readFileSync } from 'node:fs';

const EXACT = { exact: true };
const CORPUS = JSON.parse(readFileSync(new URL('./toolbar-corpus.json', import.meta.url), 'utf8'));
const ITEMS = { Bold: 'bold', Italic: 'italic', Underline: 'underline', Left: 'left', Center: 'center', Right: 'right', Font: 'font', 'Font size': 'size', Comment: 'comment', Undo: 'undo', Redo: 'redo', Spellcheck: 'spellcheck', Help: 'help' };
const NAMES = Object.keys(ITEMS);
const item = (name) => `formatting-item-${ITEMS[name]}`;
const nameOf = (testId) => NAMES.find((name) => item(name) === testId) ?? testId;

const focusedName = async (s) => nameOf(await s.focusedId());
const walkTo = async (s, name, page = 'page-toolbar') => {
  await s.tap(page);
  await s.focus('toolbar-before');
  await s.keyAtPage('Tab');
  s.equal(await focusedName(s), 'Bold', 'the focus after Tab from Before');
  for (const next of NAMES.slice(1, NAMES.indexOf(name) + 1)) {
    const previous = await focusedName(s);
    await s.keyAtFocus('ArrowRight');
    if ((previous === 'Font size' || previous === 'Comment') && (await focusedName(s)) === previous) await s.keyAtFocus('ArrowRight');
    s.equal(await focusedName(s), next, `the focus after ArrowRight from ${previous}`);
  }
};
const holdLinks = (s) => s.evaluate(`(() => { window.__followed = []; document.addEventListener('click', (event) => { const link = event.target.closest?.('a[href]'); if (link) { window.__followed.push(link.getAttribute('data-exact-href') ?? link.getAttribute('href')); event.preventDefault(); } }, true); })()`);
const followed = (s) => s.evaluate('window.__followed');
const toolbarElements = async (s) => {
  const all = await s.elements();
  const root = all.find((element) => element.role === 'toolbar' && element.name === 'Formatting');
  const inside = (element) => { for (let at = element; at; at = all.find((other) => other.i === at.parent)) if (at === root) return true; return false; };
  return all.filter((element) => element !== root && inside(element));
};

export default [
  {
    name: 'Toolbar is named and horizontal',
    async run({ tap, one, visible, attribute, equal }) {
      await tap('page-toolbar');
      const bar = await one('toolbar', 'Formatting', EXACT);
      equal([bar, await visible(bar), await attribute(bar, 'aria-orientation')], ['formatting', true, 'horizontal'], 'the toolbar named Formatting, whether it shows, and its aria-orientation');
    },
  },
  {
    name: 'Toolbar Tab lands on its first item, and Tab again leaves it',
    async run(s) {
      await s.tap('page-toolbar');
      await s.focus('toolbar-before');
      await s.keyAtPage('Tab');
      s.equal(await focusedName(s), 'Bold', 'the focus after Tab from Before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'toolbar-after', 'the focus after a second Tab');
    },
  },
  {
    name: 'Toolbar Shift+Tab from after it lands on its tab stop',
    async run(s) {
      await s.tap('page-toolbar');
      await s.focus('toolbar-after');
      await s.keyAtPage('Shift+Tab');
      s.equal(await focusedName(s), 'Bold', 'the focus after Shift+Tab from After');
    },
  },
  {
    name: 'Toolbar ArrowRight moves through every item, into toggle groups and out of fields',
    async run(s) {
      await walkTo(s, 'Help');
    },
  },
  {
    name: 'Toolbar ArrowRight on the last item wraps to the first, and ArrowLeft back',
    async run(s) {
      await walkTo(s, 'Help');
      await s.keyAtFocus('ArrowRight');
      s.equal(await focusedName(s), 'Bold', 'the focus after ArrowRight from Help');
      await s.keyAtFocus('ArrowLeft');
      s.equal(await focusedName(s), 'Help', 'the focus after ArrowLeft from Bold');
    },
  },
  {
    name: 'Toolbar arrow keys never press a toggle, and Space and Enter do',
    async run(s) {
      await walkTo(s, 'Italic');
      s.equal(await s.attribute(item('Italic'), 'aria-pressed'), 'false', 'Italic pressed after the arrows reach it');
      await s.keyAtFocus(' ');
      s.equal([await s.attribute(item('Italic'), 'aria-pressed'), await s.lastAction()], ['true', 'Text style: bold, italic'], 'Italic pressed and the last action after Space');
      await s.keyAtFocus('ArrowRight');
      s.equal(await focusedName(s), 'Underline', 'the focus after ArrowRight');
      await s.keyAtFocus('ArrowRight');
      await s.keyAtFocus('ArrowRight');
      await s.keyAtFocus('Enter');
      s.equal(await s.lastAction(), 'Alignment: center', 'the last action after two ArrowRights and Enter');
    },
  },
  {
    name: 'Toolbar Tab comes back to the item focused last',
    async run(s) {
      await walkTo(s, 'Center');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'toolbar-after', 'the focus after Tab from Center');
      await s.keyAtPage('Shift+Tab');
      s.equal(await focusedName(s), 'Center', 'the focus after Shift+Tab');
    },
  },
  {
    name: 'Toolbar toggle group inside it is no tab stop of its own',
    async run(s) {
      await s.tap('page-toolbar');
      await s.focus('toolbar-before');
      await s.keyAtPage('Tab');
      s.equal(await focusedName(s), 'Bold', 'the focus after Tab from Before');
      await s.keyAtPage('Tab');
      s.equal([await s.focusedId(), await s.attribute(item('Left'), 'tabindex')], ['toolbar-after', '-1'], 'the focus after a second Tab, and Left\'s tabindex');
    },
  },
  {
    name: 'Toolbar disabled button stays reachable, says it is disabled and does nothing',
    async run(s) {
      await walkTo(s, 'Redo');
      s.equal(await s.attribute(item('Redo'), 'aria-disabled'), 'true', 'Redo\'s aria-disabled');
      await s.keyAtFocus('Enter');
      await s.keyAtFocus(' ');
      await s.mouseClickOn(item('Redo'));
      s.equal(await s.lastAction(), '', 'the last action after Enter, Space and a click on Redo');
      await s.keyAtFocus('ArrowRight');
      s.equal(await focusedName(s), 'Spellcheck', 'the focus after ArrowRight from Redo');
    },
  },
  {
    name: 'Toolbar button runs its action when pressed',
    async run({ tap, mouseClickOn, lastAction, equal }) {
      await tap('page-toolbar');
      await mouseClickOn(item('Undo'));
      equal(await lastAction(), 'undo', 'the last action after a click on Undo');
    },
  },
  {
    name: 'Toolbar toggle takes focus when a script clicks it, as Safari\'s click does not, and a button leaves focus to the page, as upstream\'s does',
    async run(s) {
      await s.tap('page-toolbar');
      await s.focus('toolbar-before');
      await s.evaluate(`document.querySelector('[data-testid="${item('Undo')}"]').click()`);
      s.equal([await s.lastAction(), await s.focusedId()], ['undo', 'toolbar-before'], 'the last action and the focus after a script click on Undo');
      await s.evaluate(`document.querySelector('[data-testid="${item('Spellcheck')}"]').click()`);
      s.equal([await s.lastAction(), await focusedName(s)], ['spellcheck: on', 'Spellcheck'], 'the last action and the focus after a script click on Spellcheck');
    },
  },
  {
    name: 'Toolbar text field keeps Home and End for its caret',
    async run(s) {
      await walkTo(s, 'Comment');
      await s.keyAtFocus('Home');
      s.equal([await focusedName(s), (await s.range(item('Comment')))[0]], ['Comment', 0], 'the focus and the caret after Home');
      await s.keyAtFocus('End');
      s.equal([await focusedName(s), (await s.range(item('Comment')))[0]], ['Comment', 5], 'the focus and the caret after End');
    },
  },
  {
    name: 'Toolbar separators run across it',
    async run(s) {
      await s.tap('page-toolbar');
      const separators = (await toolbarElements(s)).filter((element) => element.role === 'separator');
      s.equal([separators.length, await s.attribute(separators[0].testId, 'aria-orientation')], [2, 'vertical'], 'the separators in the toolbar and the first one\'s aria-orientation');
    },
  },
  {
    name: 'Toolbar group of buttons is named',
    async run(s) {
      await s.tap('page-toolbar');
      const group = (await toolbarElements(s)).find((element) => element.role === 'group' && element.name === 'History');
      s.equal([group?.testId, await s.visible(group?.testId)], ['formatting-group-history', true], 'the group named History inside the toolbar');
    },
  },
  {
    name: 'Toolbar link is activated with Enter, toward its href',
    async run(s) {
      await walkTo(s, 'Help');
      await holdLinks(s);
      await s.keyAtFocus('Enter');
      s.equal(await followed(s), ['#help'], 'the links Enter on Help followed');
    },
  },
  {
    name: 'Toolbar vertical moves with ArrowDown and ArrowUp, and not ArrowRight',
    async run(s) {
      await s.tap('page-toolbar-vertical');
      s.equal(await s.attribute('formatting', 'aria-orientation'), 'vertical', 'the toolbar\'s aria-orientation');
      await s.focus('toolbar-before');
      await s.keyAtPage('Tab');
      await s.keyAtFocus('ArrowDown');
      s.equal(await focusedName(s), 'Italic', 'the focus after Tab and ArrowDown');
      await s.keyAtFocus('ArrowRight');
      s.equal(await focusedName(s), 'Italic', 'the focus after ArrowRight');
      await s.keyAtFocus('ArrowUp');
      s.equal(await focusedName(s), 'Bold', 'the focus after ArrowUp');
    },
  },
  {
    name: 'Toolbar vertical has separators that run across it',
    async run(s) {
      await s.tap('page-toolbar-vertical');
      const separator = (await toolbarElements(s)).find((element) => element.role === 'separator');
      s.equal(await s.attribute(separator.testId, 'aria-orientation'), 'horizontal', 'the first separator\'s aria-orientation');
    },
  },
  {
    name: 'Toolbar with loop off stops the arrows at the ends',
    async run(s) {
      await s.tap('page-toolbar-loop-off');
      await s.focus('toolbar-before');
      await s.keyAtPage('Tab');
      await s.keyAtFocus('ArrowLeft');
      s.equal(await focusedName(s), 'Bold', 'the focus after Tab and ArrowLeft');
    },
  },
  {
    name: 'Toolbar disabled keeps one tab stop, says every item is disabled and presses nothing',
    async run(s) {
      await s.tap('page-toolbar-disabled');
      await s.focus('toolbar-before');
      await s.keyAtPage('Tab');
      s.equal([await focusedName(s), await s.attribute(await s.one('button', 'Bold', EXACT), 'aria-disabled'), await s.attribute(await s.one('button', 'Undo', EXACT), 'aria-disabled'), await s.attribute(await s.one('link', 'Help', EXACT), 'aria-disabled')], ['Bold', 'true', 'true', 'true'], 'the focus, and the aria-disabled of the button named Bold, the button named Undo and the link named Help');
      await s.keyAtFocus(' ');
      await s.keyAtFocus('ArrowRight');
      s.equal([await focusedName(s), await s.lastAction()], ['Italic', ''], 'the focus and the last action after Space and ArrowRight');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'toolbar-after', 'the focus after Tab');
    },
  },
  {
    name: 'Toolbar toggles and toggle groups in a disabled group are disabled',
    async run(s) {
      await s.tap('page-toolbar-locked');
      s.equal(await Promise.all(['Bold', 'Italic', 'Spellcheck', 'Undo'].map((name) => s.attribute(item(name), 'aria-disabled'))), ['true', 'true', 'true', 'true'], 'Bold\'s, Italic\'s, Spellcheck\'s and Undo\'s aria-disabled');
      await s.mouseClickOn(item('Spellcheck'));
      await s.mouseClickOn(item('Italic'));
      s.equal([await s.lastAction(), await s.attribute(item('Italic'), 'aria-pressed')], ['', 'false'], 'the last action and Italic pressed after clicks on Spellcheck and Italic');
    },
  },
  {
    name: 'Toolbar link in a disabled group is disabled and follows nothing, and follows its href once enabled',
    async run(s) {
      await s.tap('page-toolbar-locked');
      const help = await s.one('link', 'Help', EXACT);
      await holdLinks(s);
      s.equal(await s.attribute(help, 'aria-disabled'), 'true', 'Help\'s aria-disabled');
      await s.mouseClickOn(help);
      s.equal(await followed(s), [], 'the links a click on Help followed');
      await s.press('button', 'Unlock', EXACT);
      s.equal(await s.attribute(item('Help'), 'aria-disabled'), null, 'Help\'s aria-disabled once unlocked');
      await s.mouseClickOn(item('Help'));
      s.equal(await followed(s), ['#help'], 'the links a click on Help followed once unlocked');
    },
  },
  {
    name: 'Toolbar disabled link stays reachable with the arrow keys, says it is disabled and follows nothing on Enter',
    async run(s) {
      await s.tap('page-toolbar-locked');
      await holdLinks(s);
      await s.focus(item('Spellcheck'));
      await s.keyAtFocus('ArrowRight');
      s.equal([await s.focusedId(), await s.attribute(item('Help'), 'aria-disabled'), (await s.ax(item('Help'))).role], [item('Help'), 'true', 'link'], 'the focus after ArrowRight from Spellcheck, Help\'s aria-disabled and its role');
      await s.keyAtFocus('Enter');
      await s.keyAtFocus('ArrowLeft');
      s.equal([await followed(s), await focusedName(s)], [[], 'Spellcheck'], 'the links Enter followed, and the focus after ArrowLeft');
    },
  },
  {
    name: 'Toolbar text field shows its caller\'s text: an edit the caller refuses leaves the old text, and one it normalises shows the caller\'s form',
    async run(s) {
      await s.tap('page-toolbar-controlled');
      await s.focus(item('Comment'));
      await s.keyAtFocus('End');
      await s.keyAtFocus('x');
      s.equal([await s.value(item('Comment')), await s.lastAction()], ['Draft', 'Draftx'], 'Comment\'s text and the edit its caller heard and refused');
      await s.type(item('Font size'), 'abc');
      s.equal([await s.value(item('Font size')), await s.lastAction()], ['ABC', 'abc'], 'Font size\'s text and the edit its caller heard and uppercased');
      await s.type(item('Font size'), 'abd');
      s.equal(await s.value(item('Font size')), 'ABD', 'Font size\'s text after a second edit');
    },
  },
  {
    name: 'Toolbar keeps focus on a toggle in a group when its caller adds a command before it',
    async run(s) {
      await s.tap('page-toolbar-dynamic');
      await s.focus(item('Left'));
      await s.evaluate('document.activeElement.__held = true');
      await s.evaluate(`document.querySelector('[data-testid="add-command"]').click()`);
      await s.wait(0);
      s.equal([await s.focusedId(), await s.evaluate('document.activeElement.__held === true'), await s.count('[data-testid="formatting-item-new"]')], [item('Left'), true, 1], 'the focus, whether it is the same element, and the added command');
    },
  },
  {
    name: 'Toolbar keeps focus on an item outside a group when its caller adds a command before it',
    async run(s) {
      await s.tap('page-toolbar-dynamic');
      await s.focus(item('Font'));
      await s.evaluate('document.activeElement.__held = true');
      await s.evaluate(`document.querySelector('[data-testid="add-command"]').click()`);
      await s.wait(0);
      s.equal([await s.focusedId(), await s.evaluate('document.activeElement.__held === true'), await s.count('[data-testid="formatting-item-new"]')], [item('Font'), true, 1], 'the focus, whether it is the same element, and the added command');
    },
  },
  {
    name: 'Toolbar disabled link keeps focus as its group is enabled, on the link to its href that replaces it',
    async run(s) {
      await s.tap('page-toolbar-locked');
      await s.focus(item('Help'));
      await s.evaluate(`document.querySelector('[data-testid="unlock"]').click()`);
      await s.wait(0);
      s.equal([await s.focusedId(), await s.evaluate('document.activeElement.tagName'), await s.evaluate(`(() => { const a = document.querySelector('[data-testid="${item('Help')}"]'); return a?.getAttribute('data-exact-href') ?? a?.getAttribute('href'); })()`), await s.attribute(item('Help'), 'tabindex')], [item('Help'), 'A', '#help', '0'], 'the focus, its element, its href and its tabindex');
    },
  },
  {
    name: 'Toolbar disabled item keeps the keys it refuses from its caller\'s key handlers, and an enabled one lets them through',
    async run(s) {
      await s.tap('page-toolbar-locked');
      await s.focus(item('Redo'));
      await s.keyAtFocus('ArrowDown');
      s.equal(await s.lastAction(), '', 'the last action after ArrowDown on the disabled Redo');
      await s.focus(item('Left'));
      await s.keyAtFocus('ArrowDown');
      s.equal(await s.lastAction(), 'parent ArrowDown', 'the last action after ArrowDown on the enabled Left');
    },
  },
  {
    name: 'Toolbar leaves an arrow key to an input method composing in a field',
    async run(s) {
      await s.tap('page-toolbar-vertical');
      await s.focus(item('Comment'));
      await s.carrierCall('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 });
      await s.carrierCall('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
      await s.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
      await s.wait(0);
      s.equal(await s.focusedId(), item('Comment'), 'the focus after ArrowDown while composing');
      await s.carrierCall('Input.insertText', { text: 'に' });
      await s.wait(0);
      await s.keyAtFocus('ArrowDown');
      s.equal(await s.focusedId(), item('Undo'), 'the focus after ArrowDown once the composition is committed');
    },
  },
  {
    name: 'Toolbar enabling a group enables the toggles and buttons in it',
    async run(s) {
      await s.tap('page-toolbar-locked');
      await s.press('button', 'Unlock', EXACT);
      s.equal(await Promise.all(['Bold', 'Italic', 'Spellcheck', 'Undo'].map((name) => s.attribute(item(name), 'aria-disabled'))), ['false', 'false', 'false', 'false'], 'Bold\'s, Italic\'s, Spellcheck\'s and Undo\'s aria-disabled once unlocked');
      await s.mouseClickOn(item('Spellcheck'));
      s.equal(await s.lastAction(), 'spellcheck: on', 'the last action after a click on Spellcheck');
      await s.mouseClickOn(item('Italic'));
      s.equal(await s.lastAction(), 'Text style: bold, italic', 'the last action after a click on Italic');
      await s.mouseClickOn(item('Undo'));
      s.equal(await s.lastAction(), 'undo', 'the last action after a click on Undo');
    },
  },
  {
    name: 'Toolbar Home and End go to the first and last items',
    async run(s) {
      await walkTo(s, 'Center');
      await s.keyAtFocus('End');
      s.equal(await focusedName(s), 'Help', 'the focus after End');
      await s.keyAtFocus('Home');
      s.equal(await focusedName(s), 'Bold', 'the focus after Home');
    },
  },
  {
    name: 'Toolbar arrow moves through a text field with one press each way, and the other arrow edits it',
    async run(s) {
      await walkTo(s, 'Font');
      for (const [key, name] of [['ArrowRight', 'Font size'], ['ArrowRight', 'Comment'], ['ArrowRight', 'Undo'], ['ArrowLeft', 'Comment'], ['ArrowLeft', 'Font size'], ['ArrowRight', 'Font size']]) {
        await s.keyAtFocus(key);
        s.equal(await focusedName(s), name, `the focus after ${key}`);
      }
      s.equal((await s.range(item('Font size')))[0], 1, 'Font size\'s caret after the last ArrowRight');
    },
  },
  {
    name: 'Toolbar in a right-to-left layout moves to the next item with ArrowLeft and back with ArrowRight',
    async run(s) {
      await s.tap('page-toolbar-rtl');
      await s.focus('toolbar-before');
      await s.keyAtPage('Tab');
      s.equal(await focusedName(s), 'Bold', 'the focus after Tab from Before');
      await s.keyAtFocus('ArrowLeft');
      s.equal(await focusedName(s), 'Italic', 'the focus after ArrowLeft');
      await s.keyAtFocus('ArrowRight');
      s.equal(await focusedName(s), 'Bold', 'the focus after ArrowRight');
    },
  },
  {
    name: 'Toolbar in a right-to-left layout leaves a text field by the arrow that points away from its text',
    async run(s) {
      await s.tap('page-toolbar-rtl');
      await s.focus(item('Comment'));
      await s.select(item('Comment'), 5, 5);
      await s.keyAtFocus('ArrowLeft');
      s.equal([await focusedName(s), await s.evaluate('getComputedStyle(document.querySelector(\'[data-testid="formatting"]\')).direction')], ['Undo', 'rtl'], 'the focus after ArrowLeft at the end of Comment, and the toolbar\'s direction');
    },
  },
  {
    name: 'Toolbar disabled items: a focusable one says it is disabled and its field is read only, an unfocusable one is natively disabled and the arrows pass over it',
    async run(s) {
      await s.tap('page-toolbar-disabled-items');
      const read = (testId) => Promise.all(['type', 'disabled', 'aria-disabled', 'readonly'].map((name) => s.attribute(testId, name)));
      s.equal([await read('mail-item-archive'), await read('mail-item-delete'), await read('mail-item-find'), await read('mail-item-replace')], [['button', null, 'true', null], ['button', '', 'true', null], ['text', null, 'true', ''], ['text', '', 'false', null]], 'type, disabled, aria-disabled and readonly of Archive, Delete, Find and Replace');
      await s.focus('mail-before');
      await s.keyAtPage('Tab');
      const seen = [await s.focusedId()];
      for (let k = 0; k < 4; k += 1) {
        await s.keyAtFocus('ArrowRight');
        if ((await s.focusedId()) === 'mail-item-find' && seen.at(-1) === 'mail-item-find') await s.keyAtFocus('ArrowRight');
        seen.push(await s.focusedId());
      }
      s.equal(seen, ['mail-item-reply', 'mail-item-forward', 'mail-item-archive', 'mail-item-find', 'mail-item-reply'], 'the focus after Tab and each ArrowRight');
      await s.mouseClickOn('mail-item-archive');
      await s.focus('mail-item-find');
      await s.keyAtFocus('x');
      s.equal([await s.lastAction(), await s.value('mail-item-find')], ['', 'Draft'], 'the last action after a click on Archive, and Find\'s text after typing in it');
    },
  },
  {
    name: 'Toolbar hands its tab stop to the next item when the item focused last becomes disabled and unfocusable',
    async run(s) {
      await s.tap('page-toolbar-disabled-items');
      await s.focus('mail-before');
      await s.keyAtPage('Tab');
      s.equal([await s.focusedId(), await s.attribute('mail-item-reply', 'tabindex')], ['mail-item-reply', '0'], 'the focus after Tab from Before, and Reply\'s tabindex');
      await s.press('button', 'Disable Reply', EXACT);
      s.equal([await s.attribute('mail-item-reply', 'disabled'), await s.attribute('mail-item-forward', 'tabindex')], ['', '0'], 'Reply\'s disabled and Forward\'s tabindex once Reply is disabled');
      await s.focus('mail-before');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), 'mail-item-forward', 'the focus after Tab from Before');
    },
  },
  ...[['at rest', 'page-toolbar', null], ['in a vertical toolbar', 'page-toolbar-vertical', null], ['in a disabled toolbar', 'page-toolbar-disabled', null], ['with focus on a disabled button', 'page-toolbar', 'Redo']].map(([state, page, walk]) => ({
    name: `Toolbar ${state} has no findings`,
    async run(s) {
      if (walk) await walkTo(s, walk, page);
      else await s.tap(page);
      s.equal(await s.findings(), [], 'findings');
    },
  })),
  {
    name: 'Toolbar exposes its groups, toggles, separators, button, fields, history group, toggle and link in order, with their states',
    async run(s) {
      await s.tap('page-toolbar');
      const found = [];
      for (const element of await toolbarElements(s)) {
        if (['button', 'group', 'separator', 'link'].includes(element.role)) found.push(`${element.role}${element.name ? ` ${element.name}` : ''}${element.states.pressed ? ' [pressed]' : ''}${element.states.disabled ? ' [disabled]' : ''}`);
        else if (element.role === 'textbox') found.push(`textbox ${element.name}: ${await s.value(element.testId)}`);
      }
      s.equal(found, ['group Text style', 'button Bold [pressed]', 'button Italic', 'button Underline [disabled]', 'separator', 'group Alignment', 'button Left [pressed]', 'button Center', 'button Right', 'separator', 'button Font', 'textbox Font size: 14', 'textbox Comment: Draft', 'group History', 'button Undo', 'button Redo [disabled]', 'button Spellcheck', 'link Help'], 'the toolbar\'s accessibility tree, in order');
    },
  },
  {
    name: 'Toolbar used from the keyboard: Tab reaches Bold pressed, the arrows reach Italic unpressed, Underline disabled and Left pressed, and Tab leaves',
    async run(s) {
      await s.tap('page-toolbar');
      await s.focus('toolbar-before');
      const at = async () => { const id = await s.focusedId(); const node = await s.ax(id); return `${node.role}, ${node.name}${node.states.disabled ? ', disabled' : ''}${node.states.pressed === true ? ', pressed' : node.states.pressed === false ? ', not pressed' : ''}`; };
      const seen = [];
      await s.keyAtPage('Tab');
      seen.push(await at());
      for (let k = 0; k < 3; k += 1) {
        await s.keyAtFocus('ArrowRight');
        seen.push(await at());
      }
      await s.keyAtPage('Tab');
      seen.push(await at());
      s.equal(seen, ['button, Bold, pressed', 'button, Italic, not pressed', 'button, Underline, disabled, not pressed', 'button, Left, pressed', 'button, After'], 'what each step reaches');
    },
  },
  {
    name: 'Toolbar focus, tab stop, pressed toggles, field carets, followed links and reported changes follow upstream\'s toolbar over every event sequence in the recorded corpus',
    async run({ tap, evaluate, mouseClickOn, keyAtFocus, focus, equal }) {
      await tap('page-toolbar-corpus');
      await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="toolbar-corpus"]'), ${JSON.stringify(CORPUS.cases.map((row) => row.slice(0, 3).join(';')).join('\n'))})`);
      await evaluate(`addEventListener('keydown', (event) => { window.__prevented = event.defaultPrevented; })`);
      await evaluate(`(() => { window.__followed = []; document.addEventListener('click', (event) => { const link = event.target.closest?.('a[href]'); if (link) { window.__followed.push(link.dataset.testid); event.preventDefault(); } }, true); })()`);
      const focusedIn = (i) => `(() => { const active = document.activeElement; return active?.dataset?.testid?.startsWith('corpus-${i}-item-') ? active : null; })()`;
      const read = (i) => evaluate(`(() => {
        const row = document.querySelector('[data-testid="corpus-${i}"]');
        const value = (el) => decodeURIComponent(el.dataset.testid.slice('corpus-${i}-item-'.length));
        const active = ${focusedIn(i)};
        return [
          document.querySelector('[data-testid="corpus-${i}-asks"]').textContent,
          document.querySelector('[data-testid="corpus-${i}-last"]').textContent,
          active ? value(active) : '',
          [...row.querySelectorAll('[tabindex="0"]')].map(value).join('+'),
          [...row.querySelectorAll('[aria-pressed="true"]')].map(value).join('+'),
          window.__prevented ? '1' : '0',
          active instanceof HTMLInputElement ? active.selectionStart + '-' + active.selectionEnd : '',
          window.__followed.length ? 'l:' + decodeURIComponent(window.__followed.at(-1).slice('corpus-${i}-item-'.length)) : '',
          window.__followed.length,
        ];
      })()`);
      const mismatches = [];
      for (const [i, row] of CORPUS.cases.entries()) {
        let asks = '0';
        let follows = await evaluate('window.__followed.length');
        const got = [];
        for (const event of row[3].split(',')) {
          const [kind, name, mods = ''] = event.split('/');
          await evaluate('window.__prevented = false');
          let skipped = false;
          if (kind === 'tab') await evaluate(`(() => { const el = document.querySelector('[data-testid="corpus-${i}"] [tabindex="0"]'); el?.focus(); if (el instanceof HTMLInputElement) el.setSelectionRange(el.value.length, el.value.length); })()`);
          else if (kind === 'leave') await focus('corpus-outside');
          else if (kind === 'sel') {
            const done = await evaluate(`(() => { const el = ${focusedIn(i)}; if (!(el instanceof HTMLInputElement)) return false; el.setSelectionRange(Math.min(${Number(name)}, ${Number(mods)}, el.value.length), Math.min(${Number(mods)}, el.value.length)); return true; })()`);
            if (!done) skipped = true;
            await evaluate('new Promise((resolve) => setTimeout(resolve, 0))');
          } else if (kind === 'p') {
            const id = `corpus-${i}-item-${encodeURIComponent(name)}`;
            const input = await evaluate(`(() => { const el = document.querySelector('[data-testid="${id}"]'); el.scrollIntoView({ block: 'center' }); if (!(el instanceof HTMLInputElement)) return false; if (!el.disabled) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } return true; })()`);
            if (!input) await mouseClickOn(id);
          } else {
            const key = name === 'Space' ? ' ' : name;
            const at = await evaluate(`(() => { const el = ${focusedIn(i)}; return el ? (el instanceof HTMLInputElement ? 'input' : 'item') : ''; })()`);
            if (!at || (at === 'input' && (key === ' ' || key === 'Enter'))) skipped = true;
            else {
              const chord = { S: 'Shift', A: 'Alt', C: 'Control', M: 'Meta' }[mods];
              await keyAtFocus(chord ? `${chord}+${key}` : key);
              await evaluate(`(() => { const el = ${focusedIn(i)}; if (el instanceof HTMLInputElement && !window.__prevented) el.setSelectionRange(el.value.length, el.value.length); return new Promise((resolve) => setTimeout(resolve, 0)); })()`);
            }
          }
          if (kind === 'tab' || kind === 'p') await evaluate('new Promise((resolve) => setTimeout(resolve, 0))');
          const [count, last, focused, stop, pressed, prevented, caret, link, followCount] = await read(i);
          got.push(skipped ? 'x' : [count !== asks ? last : followCount !== follows ? link : '-', focused, stop, pressed, kind === 'k' ? prevented : '0', caret].join('/'));
          asks = count;
          follows = followCount;
        }
        if (got.join(',') !== row[4]) mismatches.push(`${row.slice(0, 4).join(';')} gave ${got.join(',')}, expected ${row[4]}`);
      }
      equal(mismatches, [], `event sequences whose steps differ from upstream's, of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'Toolbar page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-toolbar');
      equal(await largestText('the toolbar page'), [], 'largest text size findings on the toolbar page');
    },
  },
  {
    name: 'Toolbar vertical page has no layout finding at the largest text size',
    async run({ tap, largestText, equal }) {
      await tap('page-toolbar-vertical');
      equal(await largestText('the vertical toolbar page'), [], 'largest text size findings on the vertical toolbar page');
    },
  },
  {
    name: 'WebKit: toolbar item takes focus on a click, the arrow keys move from it and Space presses a toggle',
    engine: 'webkit',
    async run({ pageAt, click, key, focusedId, equal }) {
      const page = await pageAt('page-toolbar');
      await click(page, item('Center'));
      equal([await page.locator(`[data-testid="${item('Center')}"]`).getAttribute('aria-pressed'), await focusedId(page)], ['true', item('Center')], 'Center and the focus after a click');
      await key(page, 'ArrowRight');
      equal(await focusedId(page), item('Right'), 'the focus after ArrowRight');
      await key(page, ' ');
      equal(await page.locator(`[data-testid="${item('Right')}"]`).getAttribute('aria-pressed'), 'true', 'Right after Space');
    },
  },
];
