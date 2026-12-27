import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./trigger-menu-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 25;
const chunks = (rows, size = CHUNK) => Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, i * size + size));
const pageOf = (config) => `page-${config.replaceAll(' ', '_').replaceAll('=', '-').replaceAll(',', '-')}`;
const FIELD = 'message';
const open = (t, config = 'message') => t.tap(pageOf(config));
const rect = (t, id) => t.evaluate(`(({ left, top, right, bottom }) => ({ left, top, right, bottom }))(document.getElementById('${id}').getBoundingClientRect())`);
const shown = (t, id = FIELD) => t.evaluate(`document.getElementById('${id}-content').matches(':popover-open')`);
const optionNames = (t, id = FIELD) => t.evaluate(`[...document.querySelectorAll('#${id}-list [role="option"]')].map((el) => el.textContent)`);
const highlighted = (t, id = FIELD) => t.evaluate(`[...document.querySelectorAll('#${id}-list [role="option"][aria-selected="true"]')].map((el) => el.textContent).join('')`);
const type = async (t, text) => t.rawType(text);
const scriptClick = (t, testId) => t.evaluate(`document.querySelector('[data-testid="${testId}"]').click()`);
const PEOPLE = ['Alice Smith', 'Bob Jones', 'Carol White', 'Dan Brown', 'José García', '山田太郎'];
const feed = (t, id, text) => t.evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="${id}"]'), ${JSON.stringify(text)})`);
const answers = (t, prefix) => t.evaluate(`[...document.querySelectorAll('[data-testid^="${prefix}-"]')].map((el) => el.textContent)`);
const rulesLine = (rules) => rules.map((rule) => rule.join('^')).join('|');
const escapeLine = (text) => text.replaceAll('\n', '\\n');
const matchText = (found) => (found ? `${found[0]}:${found[1]}:${found[2]}:${found[3]}:${found[4]}` : 'none');
const stepText = ([text, caret, isOpen, query, highlight, navigated, list, prevented]) => `${escapeLine(text)}#${caret}#${isOpen}#${escapeLine(query)}#${highlight}#${navigated}#${list}#${prevented}`;

export default [
  {
    name: 'Trigger Menu typing @ opens the list at the caret with every person, and the text after it filters them',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, 'hi @');
      t.equal([await shown(t), await optionNames(t), await t.statusText('Open')], [true, PEOPLE, 'true'], 'the list, its options and the reported opening after hi @');
      await type(t, 'car');
      t.equal([await optionNames(t), await t.statusText('Query')], [['Carol White'], 'car'], 'the options and the reported query after car');
    },
  },
  {
    name: 'Trigger Menu matches Unicode letters, ignoring case, and text an input method commits',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, '@山');
      t.equal(await optionNames(t), ['山田太郎'], 'the options for @山');
      await t.select(FIELD, 0, 99);
      await t.keyAtFocus('Backspace');
      await type(t, '@JOS');
      t.equal(await optionNames(t), ['José García'], 'the options for @JOS');
      await t.select(FIELD, 0, 99);
      await t.keyAtFocus('Backspace');
      await type(t, 'hi @');
      await t.compose('やまだ');
      await t.insertText('山田');
      t.equal([await t.value(FIELD), await optionNames(t)], ['hi @山田', ['山田太郎']], 'the text and options once the input method commits 山田');
    },
  },
  {
    name: 'Trigger Menu stays closed for a trigger mid-word, one followed by a space and a command trigger after a leading space',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, 'mail@a');
      t.equal(await shown(t), false, 'the list after mail@a');
      await t.select(FIELD, 0, 99);
      await t.keyAtFocus('Backspace');
      await type(t, '@ a');
      t.equal(await shown(t), false, 'the list after @ a');
      await t.select(FIELD, 0, 99);
      await t.keyAtFocus('Backspace');
      await type(t, ' /m');
      t.equal(await shown(t), false, 'the list after a leading space and /m');
      await t.select(FIELD, 0, 99);
      await t.keyAtFocus('Backspace');
      await type(t, '/m');
      t.equal(await optionNames(t), ['model'], 'the options for /m at the start');
    },
  },
  {
    name: 'Trigger Menu in a textarea opens its list at the trigger, inside the field, and keeps it there as the query grows',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, 'hi @');
      const before = await t.boxOf('message-content');
      await type(t, 'al');
      const after = await t.boxOf('message-content');
      const field = await t.boxOf(FIELD);
      t.equal([Math.abs(after.x - before.x) < 1, before.x > field.x + 10, before.y > field.y], [true, true, true], `the list at ${before.x},${before.y} then ${after.x},${after.y}, the field at ${field.x},${field.y}`);
    },
  },
  {
    name: 'Trigger Menu pasting a trigger and its query opens the list, while focusing a field that already holds a match or moving the caret into one does not',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await t.insertText('hi @al');
      t.equal(await optionNames(t), ['Alice Smith'], 'the options after pasting hi @al');
      await t.focus('after');
      await t.focus(FIELD);
      t.equal(await shown(t), false, 'the list after focus leaves and comes back');
      await t.select(FIELD, 0, 99);
      await t.keyAtFocus('Backspace');
      await type(t, '@al and more');
      t.equal(await shown(t), false, 'the list after @al and more');
      for (let k = 0; k < 9; k += 1) await t.keyAtFocus('ArrowLeft');
      t.equal(await shown(t), false, 'the list after moving the caret into @al');
    },
  },
  {
    name: 'Trigger Menu text its caller writes never opens the list',
    async run(t) {
      await open(t);
      await t.tap('write-mention');
      await t.focus(FIELD);
      await t.select(FIELD, 3, 3);
      t.equal([await t.value(FIELD), await shown(t)], ['@al', false], 'the text and the list after the caller writes @al');
    },
  },
  {
    name: 'Trigger Menu a query that matches nothing closes the list and Backspace opens it again, while an empty message keeps it open',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, '@alicex');
      t.equal(await shown(t), false, 'the list after @alicex');
      await t.keyAtFocus('Backspace');
      t.equal(await optionNames(t), ['Alice Smith'], 'the options after Backspace');
      await scriptClick(t, 'back');
      await open(t, 'message empty');
      await t.focus(FIELD);
      await type(t, '@zz');
      t.equal([await shown(t), await t.text('message-empty'), await optionNames(t)], [true, 'No matches', []], 'the list, its message and its options after @zz');
    },
  },
  {
    name: 'Trigger Menu highlights the first match, and Enter inserts it with a space, closes the list and reports the choice',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, 'hi @car');
      t.equal(await highlighted(t), 'Carol White', 'the highlight after hi @car');
      await t.keyAtFocus('Enter');
      t.equal([await t.value(FIELD), await shown(t), await t.statusText('Last action'), await t.statusText('Value')], ['hi @Carol White ', false, 'select:carol:', 'hi @Carol White '], 'the text, the list, the choice and the caller\'s value after Enter');
    },
  },
  {
    name: 'Trigger Menu Tab accepts the highlighted suggestion with focus kept in the field',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, '@bo');
      await t.keyAtFocus('Tab');
      t.equal([await t.value(FIELD), await t.focusedId()], ['@Bob Jones ', FIELD], 'the text and focus after Tab');
    },
  },
  {
    name: 'Trigger Menu arrow keys move the highlight and wrap, and without loop stop at the ends',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, '@');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Bob Jones', 'after ArrowDown');
      await t.keyAtFocus('ArrowUp');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), '山田太郎', 'after two ArrowUp');
      await scriptClick(t, 'back');
      await open(t, 'message noloop');
      await t.focus(FIELD);
      await type(t, '@');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Alice Smith', 'ArrowUp from the first without loop');
    },
  },
  {
    name: 'Trigger Menu a disabled person can be highlighted but not chosen',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, '@dan');
      t.equal(await highlighted(t), 'Dan Brown', 'the highlight after @dan');
      await t.keyAtFocus('Enter');
      t.equal([await t.value(FIELD), await t.attribute('message-option-dan', 'aria-disabled')], ['@dan', 'true'], 'the text after Enter and Dan Brown disabled');
    },
  },
  {
    name: 'Trigger Menu a click on a person inserts it, keeping focus and the caret in the field, and text after the caret stays where it was',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, 'hi @');
      await t.mouseClickOn('message-option-bob');
      t.equal([await t.value(FIELD), await t.focusedId()], ['hi @Bob Jones ', FIELD], 'the text and focus after a click on Bob Jones');
      await type(t, 'x');
      t.equal(await t.value(FIELD), 'hi @Bob Jones x', 'the text after typing x');
      await t.tap('write-text');
      await t.focus(FIELD);
      await t.select(FIELD, 3, 3);
      await type(t, '@al');
      await t.keyAtFocus('Enter');
      t.equal(await t.value(FIELD), 'hi @Alice Smith there', 'the text after choosing Alice Smith before there');
    },
  },
  {
    name: 'Trigger Menu a click on a person reports the list closing, then the inserted text, then the choice, closes the list and ends the match, so the next trigger starts a new query',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, 'hi @b');
      t.equal([await shown(t), await t.statusText('Open'), await t.statusText('Query'), await t.text('open-count')], [true, 'true', 'b', '1'], 'the list, the reported opening, the query and the open changes before the click');
      await t.evaluate(`document.getElementById('order-log').value = ''`);
      await t.mouseClickOn('message-option-bob');
      t.equal(await t.value('order-log'), 'open:false;change:hi @Bob Jones ;select:bob;', 'the callbacks the caller heard, in the order their commands ran');
      t.equal([await t.value(FIELD), await shown(t), await t.statusText('Open'), await t.text('open-count'), await optionNames(t), await t.attribute(FIELD, 'aria-controls')], ['hi @Bob Jones ', false, 'false', '2', [], null], 'the text, the list, the reported closing, reported once, the options and the field\'s list reference after the click');
      await type(t, '@ca');
      t.equal([await shown(t), await t.statusText('Open'), await t.statusText('Query'), await optionNames(t)], [true, 'true', 'ca', ['Carol White']], 'the list, the reported opening, the query and the options of the next trigger');
    },
  },
  {
    name: 'Trigger Menu a click on a person inserts it before the caller hears the choice, so a selection the caller sets then stays',
    async run(t) {
      await open(t, 'message caret');
      await t.focus(FIELD);
      await type(t, 'hi @');
      await t.mouseClickOn('message-option-bob');
      t.equal([await t.value(FIELD), await t.evaluate(`[document.getElementById('message').selectionStart, document.getElementById('message').selectionEnd]`)], ['hi @Bob Jones ', [0, 0]], 'the text and the selection the caller set after the click');
    },
  },
  {
    name: 'Trigger Menu a click on an enabled option whose value is empty inserts it and closes the list, as upstream does',
    async run(t) {
      await open(t, 'message nobody');
      await t.focus(FIELD);
      await type(t, '@Nob');
      t.equal([await shown(t), await optionNames(t)], [true, ['Nobody']], 'the list and its options after @Nob');
      const option = await t.evaluate(`[...document.querySelectorAll('#message-list [role="option"]')].find((el) => el.textContent === 'Nobody').dataset.testid`);
      await t.mouseClickOn(option);
      t.equal([await t.value(FIELD), await shown(t), await t.statusText('Open'), await t.statusText('Last action'), await t.focusedId()], ['@Nobody ', false, 'false', '', FIELD], 'the text, the list, the reported closing, the choice reported and focus after the click');
    },
  },
  {
    name: 'Trigger Menu a click on a disabled person, or on the message of an empty list, chooses nothing and leaves the list open',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, '@da');
      await t.mouseClickOn('message-option-dan');
      t.equal([await t.value(FIELD), await shown(t), await t.statusText('Open'), await t.statusText('Last action'), await optionNames(t), await t.focusedId()], ['@da', true, 'true', '', ['Dan Brown'], FIELD], 'the text, the list, the reported opening, the choice, the options and focus after a click on the disabled Dan Brown');
      await scriptClick(t, 'back');
      await open(t, 'message empty');
      await t.focus(FIELD);
      await type(t, '@zz');
      t.equal([await shown(t), await optionNames(t)], [true, []], 'the empty list open after @zz');
      await t.mouseClickOn('message-empty');
      t.equal([await t.value(FIELD), await shown(t), await t.statusText('Open'), await t.statusText('Last action')], ['@zz', true, 'true', ''], 'the text, the list, the reported opening and the choice after a click on the empty message');
    },
  },
  {
    name: 'Trigger Menu Escape closes the list and keeps the text and focus, and the dismissed match stays closed through caret moves, typing and clicks',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, '@al');
      await t.keyAtFocus('Escape');
      t.equal([await shown(t), await t.value(FIELD), await t.focusedId(), await t.statusText('Open')], [false, '@al', FIELD, 'false'], 'the list, the text, focus and the reported closing after Escape');
      await t.keyAtFocus('ArrowLeft');
      await t.keyAtFocus('ArrowRight');
      await type(t, 'ice');
      t.equal(await shown(t), false, 'the list after caret moves and typing ice');
      await t.mouseClickOn('after');
      await t.mouseClickOn(FIELD);
      await t.keyAtFocus('End');
      await t.keyAtFocus('Backspace');
      t.equal(await shown(t), false, 'the list after a click away, a click back, End and Backspace');
    },
  },
  {
    name: 'Trigger Menu a new trigger after a dismissed one opens, and so does deleting and retyping the trigger',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, '@al');
      await t.keyAtFocus('Escape');
      await type(t, ' @bo');
      t.equal(await optionNames(t), ['Bob Jones'], 'the options after a new @bo');
      await t.select(FIELD, 0, 99);
      await t.keyAtFocus('Backspace');
      await type(t, '@');
      await t.keyAtFocus('Escape');
      await t.keyAtFocus('Backspace');
      await type(t, '@');
      t.equal(await shown(t), true, 'the list after deleting and retyping @');
    },
  },
  {
    name: 'Trigger Menu Control+Space reopens a dismissed match',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, '@al');
      await t.keyAtFocus('Escape');
      await t.keyAtFocus('Control+ ');
      t.equal([await optionNames(t), await t.statusText('Open')], [['Alice Smith'], 'true'], 'the options and the reported opening after Control+Space');
    },
  },
  {
    name: 'Trigger Menu moving the caret out of the match closes the list, and so does a press outside',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, 'hi @al');
      for (let k = 0; k < 3; k += 1) await t.keyAtFocus('ArrowLeft');
      t.equal([await shown(t), await t.statusText('Open'), await t.statusText('Query')], [false, 'false', 'al'], 'the list, the reported closing and the last reported query after three ArrowLeft');
      await t.keyAtFocus('End');
      await t.select(FIELD, 0, 99);
      await t.keyAtFocus('Backspace');
      await type(t, '@al');
      const page = await t.boxOf('message-page');
      await t.mouseClickAt(page.x + page.width - 4, page.y + page.height - 2);
      t.equal(await shown(t), false, 'the list after a press outside');
    },
  },
  {
    name: 'Trigger Menu in a single-line input is a combobox that says whether it is expanded, and choosing works the same',
    async run(t) {
      await open(t, 'message input');
      const before = await t.ax(FIELD);
      t.equal([before.role, before.name, before.states.expanded], ['combobox', 'Message', false], 'the input at first');
      await t.focus(FIELD);
      await type(t, '@bo');
      t.equal([await optionNames(t), (await t.ax(FIELD)).states.expanded], [['Bob Jones'], true], 'the options and the expanded state after @bo');
      await t.keyAtFocus('Enter');
      t.equal(await t.value(FIELD), '@Bob Jones ', 'the text after Enter');
    },
  },
  {
    name: 'Trigger Menu in a textarea stays a textbox with no expanded state that has a listbox popup and controls the list while open',
    async run(t) {
      await open(t);
      const field = await t.ax(FIELD);
      t.equal([field.role, field.name, field.states.expanded ?? null], ['textbox', 'Message', null], 'the textarea at first');
      t.equal([await t.attribute(FIELD, 'aria-haspopup'), await t.attribute(FIELD, 'aria-expanded'), await t.attribute(FIELD, 'aria-controls'), await t.attribute(FIELD, 'role')], ['listbox', null, null, null], 'the attributes while closed');
      await t.focus(FIELD);
      await type(t, '@a');
      t.equal(await t.attribute(FIELD, 'aria-controls'), 'message-list', 'aria-controls while open');
    },
  },
  {
    name: 'Trigger Menu names the highlighted option with aria-activedescendant once an arrow key moves it, until the next edit',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, '@a');
      t.equal([await highlighted(t), await t.attribute(FIELD, 'aria-activedescendant')], ['Alice Smith', null], 'the highlight and aria-activedescendant after @a');
      await t.keyAtFocus('ArrowDown');
      t.equal(await t.attribute(FIELD, 'aria-activedescendant'), 'message-option-carol', 'aria-activedescendant after ArrowDown');
      await type(t, 'r');
      t.equal(await t.attribute(FIELD, 'aria-activedescendant'), null, 'aria-activedescendant after typing r');
    },
  },
  {
    name: 'Trigger Menu two menus on a page have their own IDs, and each field controls only its own list',
    async run(t) {
      await open(t, 'message twice');
      await t.focus('second');
      await type(t, '@a');
      await t.keyAtFocus('ArrowDown');
      const ids = await t.evaluate(`[...document.querySelectorAll('[id]')].map((el) => el.id)`);
      t.equal([new Set(ids).size, await t.attribute('second', 'aria-controls'), await t.attribute(FIELD, 'aria-controls'), await shown(t, 'second')], [ids.length, 'second-list', null, true], 'unique IDs and the fields\' aria-controls');
      t.equal((await t.elements()).filter((element) => element.role === 'listbox' && element.name === 'Second').length, 1, 'a listbox named Second');
    },
  },
  {
    name: 'Trigger Menu exposes a listbox named Message whose options are named by their text, the highlighted one selected, with no findings closed, open, highlighted and with nothing found',
    async run(t) {
      await open(t, 'message empty');
      t.equal(await t.findings(), [], 'tree --ax findings while closed');
      await t.focus(FIELD);
      await type(t, '@jos');
      const tree = (await t.elements()).filter((element) => ['listbox', 'option'].includes(element.role)).map((element) => [element.role, element.name, element.states?.selected ?? false]);
      t.equal(tree, [['listbox', 'Message', false], ['option', 'José García', true]], 'the listbox and its option after @jos');
      t.equal(await t.attribute('message-option-jose', 'aria-label'), null, 'the option has no aria-label');
      t.equal(await t.findings(), [], 'tree --ax findings while open');
      await t.keyAtFocus('Backspace');
      await t.keyAtFocus('Backspace');
      await t.keyAtFocus('ArrowDown');
      t.equal(await t.findings(), [], 'tree --ax findings with a highlight moved');
      await type(t, 'zz');
      t.equal(await t.findings(), [], 'tree --ax findings with nothing found');
    },
  },
  {
    name: 'Trigger Menu groups its suggestions in groups named by their labels',
    async run(t) {
      await open(t, 'message grouped');
      await t.focus(FIELD);
      await type(t, '@');
      const groups = await t.evaluate(`[...document.querySelectorAll('#message-list [role="group"]')].map((el) => document.getElementById(el.getAttribute('aria-labelledby')).textContent)`);
      t.equal([groups, await optionNames(t)], [['Team', 'Guests'], ['Alice Smith', 'Bob Jones', 'Carol White']], 'the groups and options');
    },
  },
  {
    name: 'Trigger Menu in a textarea at the bottom of the window opens its list above the line of the trigger, inside the window',
    async run(t) {
      await open(t, 'message bottom');
      await t.focus(FIELD);
      await type(t, 'hi @');
      const list = await rect(t, 'message-content');
      const field = await rect(t, FIELD);
      const height = await t.evaluate('innerHeight');
      t.equal([await shown(t), list.top >= 0, list.bottom <= height + 0.5, list.bottom <= field.top + 12], [true, true, true, true], `the list at ${list.top} to ${list.bottom}, the field from ${field.top}, the window ${height} high`);
    },
  },
  {
    name: 'Trigger Menu in a textarea opens its list below the line of the trigger, and in a narrow window keeps it inside the window near the end of a line',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, '@');
      const list = await rect(t, 'message-content');
      const field = await rect(t, FIELD);
      const size = await t.evaluate(`parseFloat(getComputedStyle(document.getElementById('message')).fontSize)`);
      t.equal(list.top >= field.top + 8 + size, true, `the list from ${list.top}, below the first line of the field from ${field.top} with ${size} px text`);
      await t.keyAtFocus('Escape');
      await scriptClick(t, 'back');
      await t.carrierCall('Emulation.setDeviceMetricsOverride', { width: 375, height: 700, deviceScaleFactor: 1, mobile: false });
      try {
        await t.wait(50);
        await open(t);
        await t.focus(FIELD);
        await type(t, 'aaaa bbbb cccc dddd eeee ffff gg @');
        const narrow = await rect(t, 'message-content');
        const width = await t.evaluate('innerWidth');
        t.equal([await shown(t), narrow.left >= 0, narrow.right <= width + 0.5], [true, true, true], `the list from ${narrow.left} to ${narrow.right} in a window ${width} wide`);
      } finally {
        await t.carrierCall('Emulation.clearDeviceMetricsOverride', {});
        await t.wait(50);
      }
    },
  },
  {
    name: 'Trigger Menu keeps its list beside the trigger as the page scrolls',
    async run(t) {
      await open(t, 'message tall');
      await t.focus(FIELD);
      await type(t, '@');
      const before = [await rect(t, 'message-content'), await rect(t, FIELD)];
      await t.evaluate('window.scrollBy(0, 60)');
      await t.wait(32);
      const after = [await rect(t, 'message-content'), await rect(t, FIELD)];
      t.equal([Math.abs(after[1].top - before[1].top) > 30, Math.abs((after[0].top - after[1].top) - (before[0].top - before[1].top)) < 1], [true, true], `the field from ${before[1].top} to ${after[1].top} and the list from ${before[0].top} to ${after[0].top}`);
    },
  },
  {
    name: 'Trigger Menu Tab with nothing highlighted is left to the page, and Escape on an open list is prevented, as Home and End close it',
    async run(t) {
      await open(t, 'message noauto');
      await t.focus(FIELD);
      await type(t, '@');
      t.equal([await shown(t), await highlighted(t)], [true, ''], 'the list open with nothing highlighted');
      await t.keyAtFocus('Tab');
      t.equal([await t.value(FIELD), (await t.focusedId()) !== FIELD], ['@', true], 'the text and focus after Tab');
      await scriptClick(t, 'back');
      await open(t);
      await t.evaluate(`window.addEventListener('keydown', (event) => { window.__prevented = event.defaultPrevented; })`);
      await t.focus(FIELD);
      await type(t, '@al');
      await t.keyAtFocus('Escape');
      t.equal([await shown(t), await t.evaluate('window.__prevented')], [false, true], 'the list and whether Escape was prevented');
      await type(t, ' @b');
      await t.keyAtFocus('End');
      t.equal(await shown(t), false, 'the list after End');
      await t.keyAtFocus('Backspace');
      await type(t, 'b');
      await t.keyAtFocus('Home');
      t.equal(await shown(t), false, 'the list after Home');
    },
  },
  {
    name: 'Trigger Menu closes its list when focus moves to a field beside it whose ID starts with the menu\'s, an option\'s prefix included',
    async run(t) {
      await open(t);
      for (const other of ['message-subject', 'message-option-note']) {
        await t.focus(FIELD);
        await t.select(FIELD, 0, 999);
        await t.keyAtFocus('Backspace');
        await type(t, '@a');
        t.equal(await shown(t), true, `the list open before focus moves to ${other}`);
        await t.focus(other);
        t.equal(await shown(t), false, `the list after focus moves to ${other}`);
      }
    },
  },
  {
    name: 'Trigger Menu reports a choice to onSelect before the text it inserts reaches onChange, as upstream does',
    async run(t) {
      await open(t);
      await t.focus(FIELD);
      await type(t, '@al');
      await t.evaluate(`(() => { window.__order = []; const watch = (id, name) => new MutationObserver(() => window.__order.push(name + ':' + document.querySelector('[data-testid="' + id + '"]').textContent)).observe(document.querySelector('[data-testid="' + id + '"]'), { childList: true, characterData: true, subtree: true }); watch('last-action', 'select'); watch('value', 'change'); })()`);
      await t.keyAtFocus('Enter');
      t.equal(await t.evaluate('window.__order'), ['select:select:alice:', 'change:@Alice Smith '], 'the callbacks the caller heard, in order');
    },
  },
  {
    name: 'Trigger Menu moves its list with the trigger when the textarea is resized or scrolls inside itself',
    async run(t) {
      const geometry = () => t.evaluate(`(() => { const f = document.getElementById('message'); const at = f.value.lastIndexOf('@'); const r = f.createValueRange(at, at).getBoundingClientRect(); const a = document.getElementById('message-anchor').getBoundingClientRect(); return { caret: [r.x, r.y], anchor: [a.x, a.y] }; })()`);
      const near = (g) => Math.abs(g.caret[0] - g.anchor[0]) < 2 && Math.abs(g.caret[1] - g.anchor[1]) < 2;
      await open(t);
      await t.evaluate(`document.getElementById('message').style.width = '220px'`);
      await t.focus(FIELD);
      await t.insertText('word '.repeat(30) + '@');
      const first = await geometry(t);
      await t.evaluate(`document.getElementById('message').style.width = '140px'`);
      await t.wait(60);
      const resized = await geometry(t);
      await t.evaluate(`document.getElementById('message').scrollTop = 0`);
      await t.wait(60);
      const scrolled = await geometry(t);
      t.equal([await shown(t), near(first), near(resized), near(scrolled), resized.caret[1] !== first.caret[1]], [true, true, true, true, true], `the trigger and the anchor ${JSON.stringify({ first, resized, scrolled })}`);
    },
  },
  ...['unavailable', 'provisional'].map((which) => ({
    name: `Trigger Menu in a textarea whose caret geometry is ${which} opens its list below the field, lined up with its start`,
    async run(t) {
      await open(t);
      if (which === 'unavailable') await t.evaluate(`void Object.defineProperty(document.getElementById('message'), 'createValueRange', { value: undefined })`);
      else await t.evaluate(`void Object.defineProperty(document.fonts, 'status', { get() { return 'loading'; } })`);
      await t.focus(FIELD);
      await type(t, 'hi @');
      const field = await t.boxOf('message-field');
      const list = await t.boxOf('message-content');
      t.equal([await shown(t), Math.abs(list.x - field.x) < 1, Math.abs(list.y - (field.y + field.height + 4)) < 1], [true, true, true], `the list ${JSON.stringify(list)} and the field ${JSON.stringify(field)}`);
    },
  })),
  {
    name: 'Trigger Menu parts take the IDs its README names: the field, its root, label, field box, list content, list, empty message, options, groups and group labels',
    async run(t) {
      await open(t, 'message grouped');
      await t.focus(FIELD);
      await type(t, '@');
      const ids = ['message', 'message-root', 'message-label', 'message-field', 'message-anchor', 'message-content', 'message-list', 'message-empty', 'message-option-alice', 'message-group-team', 'message-grouplabel-guests'];
      t.equal(await t.evaluate(`${JSON.stringify(ids)}.filter((id) => !document.getElementById(id))`), [], 'IDs that resolve to no element');
    },
  },
  {
    name: 'Trigger Menu has no layout finding at the largest text size, closed and open, apart from its open list lying over the page',
    async run(t) {
      await open(t);
      t.equal(await t.largestText('the closed trigger menu'), [], 'largest text size findings, closed');
      await t.focus(FIELD);
      await type(t, '@');
      const overList = (line) => /^\s*overlap /.test(line) && /message-(content|list|option|empty)/.test(line);
      t.equal((await t.largestText('the open trigger menu')).filter((line) => !overList(line)), [], 'largest text size findings, open, apart from the open list lying over the page');
    },
  },
  {
    name: 'WebKit: Trigger Menu typing @ opens the list, typing filters it, ArrowDown moves the highlight, and Enter inserts the person with focus kept in the field',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt(pageOf('message'));
      await w.focus(page, FIELD);
      await page.keyboard.type('hi @');
      await page.waitForTimeout(150);
      const listed = () => page.evaluate(() => (document.getElementById('message-content').matches(':popover-open') ? [...document.querySelectorAll('#message-list [role="option"]')].map((el) => el.textContent) : null));
      w.equal((await listed())?.length, 6, 'the people after hi @');
      await page.keyboard.type('a');
      await page.waitForTimeout(150);
      w.equal(await listed(), ['Alice Smith', 'Carol White', 'Dan Brown', 'José García'], 'the people for a');
      await w.key(page, 'ArrowDown');
      await w.key(page, 'Enter');
      w.equal([await page.evaluate(() => document.getElementById('message').value), await w.focusedId(page), await listed()], ['hi @Carol White ', FIELD, null], 'the text, focus and list after ArrowDown and Enter');
    },
  },
  {
    name: 'Trigger Menu findTriggerMatch and mapDismissed answer as upstream\'s over every text, rule set and edit in the recorded corpus',
    async run(t) {
      await t.tap('page-corpus');
      t.equal(await t.text('trigger-helpers'), '83|@#/', 'the look-behind of @ and [[ with an 80-letter query, and full-width triggers normalized');
      t.equal(await t.text('trigger-insertions'), '@|@|@|@| @|@|null|null|null', 'triggerInsertion across word, anywhere, start, line and missing rules');
      const mismatches = [];
      for (const chunk of chunks(CORPUS.findTriggerMatch.rows, 50)) {
        await feed(t, 'match-corpus', chunk.map(([text, rules, offset]) => [escapeLine(text), rulesLine(rules), offset].join('\t')).join('\n'));
        const got = await answers(t, 'match-corpus');
        t.equal(got.length, chunk.length, 'the number of match answers');
        chunk.forEach((row, i) => { if (got[i] !== matchText(row[3])) mismatches.push([row, got[i]]); });
      }
      for (const chunk of chunks(CORPUS.mapDismissed.rows, 50)) {
        await feed(t, 'dismiss-corpus', chunk.map((row) => row.slice(0, 6).join('\t')).join('\n'));
        const got = await answers(t, 'dismiss-corpus');
        chunk.forEach((row, i) => { const want = row[6] ? `${row[6][0]}-${row[6][1]}` : 'none'; if (got[i] !== want) mismatches.push([row, got[i]]); });
      }
      t.equal(mismatches.slice(0, 6), [], `rows that differ from upstream's, ${mismatches.length} of ${CORPUS.findTriggerMatch.rows.length + CORPUS.mapDismissed.rows.length}`);
    },
  },
  {
    name: 'Trigger Menu opening, query, highlight, insertion, dismissal and closing follow upstream\'s trigger menu over every event sequence in the recorded corpus',
    async run(t) {
      await t.tap('page-corpus');
      const mismatches = [];
      for (const chunk of chunks(CORPUS.triggerMenu.cases)) {
        await feed(t, 'sequence-corpus', chunk.map(([rules, config, events]) => [rulesLine(rules), config.join(','), events.map(escapeLine).join('~')].join('\t')).join('\n'));
        const got = await answers(t, 'sequence-corpus');
        t.equal(got.length, chunk.length, 'the number of sequence answers');
        chunk.forEach((row, i) => {
          const want = row[3].map(stepText);
          const have = got[i].split('~~');
          const at = want.findIndex((step, k) => have[k] !== step);
          if (at !== -1) mismatches.push({ rules: row[0], config: row[1], events: row[2].slice(0, at + 1), have: have[at], want: want[at] });
        });
      }
      t.equal(mismatches.slice(0, 4), [], `sequences whose steps differ from upstream's, ${mismatches.length} of ${CORPUS.triggerMenu.cases.length}`);
    },
  },
];
