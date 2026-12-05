import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./autocomplete-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 25;
const corpusChunks = () => Array.from({ length: Math.ceil(CORPUS.cases.length / CHUNK) }, (_, i) => CORPUS.cases.slice(i * CHUNK, i * CHUNK + CHUNK));

const pageOf = (config) => `page-${config.replaceAll(' ', '_').replaceAll('=', '-').replaceAll(',', '-')}`;
const open = (t, config) => t.tap(pageOf(config));
const INPUT = 'fruit';
const text = (t) => t.evaluate(`document.getElementById('fruit').value`);
const selection = (t) => t.evaluate(`(() => { const el = document.getElementById('fruit'); return [el.selectionStart, el.selectionEnd]; })()`);
const shown = (t) => t.evaluate(`document.getElementById('fruit-content').matches(':popover-open')`);
const highlighted = (t) => t.evaluate(`(() => { const id = document.getElementById('fruit').getAttribute('aria-activedescendant'); const el = id && document.getElementById(id); return el ? el.textContent : null; })()`);
const optionNames = (t) => t.evaluate(`[...document.querySelectorAll('#fruit-list [role="option"]')].map((el) => el.textContent)`);
const option = (value) => `fruit-option-${value}`;
const focused = async (t, testId, what) => t.equal(await t.focusedId(), testId, what);
const fill = (t, value) => t.type(INPUT, value);
const scriptClick = (t, testId) => t.evaluate(`document.querySelector('[data-testid="${testId}"]').click()`);
const expectOpen = async (t, open, what) => {
  t.equal(await shown(t), open, `the suggestions shown ${what}`);
  t.equal(await t.attribute(INPUT, 'aria-expanded'), String(open), `aria-expanded ${what}`);
};
const REVERSED = ['Mango', 'Lemon', 'Grape', 'Cherry', 'Blueberry', 'Blackberry', 'Banana', 'Avocado', 'Apricot', 'Apple'];

export default [
  {
    name: 'Autocomplete named Fruit is a combobox labelled by its visible label, collapsed, and its listbox is named Fruit while open',
    async run(t) {
      await open(t, 'fruits');
      const input = await t.ax(INPUT);
      t.equal([input.role, input.name, input.states.expanded], ['combobox', 'Fruit', false], 'the field in the accessibility tree');
      await fill(t, 'a');
      await expectOpen(t, true, 'after typing a');
      t.equal((await t.elements()).filter((element) => element.role === 'listbox' && element.name === 'Fruit').length, 1, 'the listbox named Fruit');
      t.equal(await t.attribute(INPUT, 'aria-controls'), 'fruit-list', 'aria-controls names the listbox');
    },
  },
  {
    name: 'Autocomplete typing opens the suggestions that match and the text stays what was typed, text that matches nothing stays with the empty message, and keywords match too',
    async run(t) {
      await open(t, 'fruits');
      await fill(t, 'bl');
      t.equal(await optionNames(t), ['Blackberry', 'Blueberry'], 'the suggestions for bl');
      t.equal(await text(t), 'bl', 'the text after typing bl');
      t.equal(await t.lastAction(), 'value:bl', 'the reported text');
      await expectOpen(t, true, 'after typing bl');
      await fill(t, 'kiwi');
      t.equal(await t.evaluate(`document.getElementById('fruit-empty').textContent`), 'No fruits found', 'the empty message');
      t.equal(await t.evaluate(`document.getElementById('fruit-empty').checkVisibility()`), true, 'the empty message shown');
      t.equal(await text(t), 'kiwi', 'the text that matches nothing');
      await fill(t, 'bilb');
      t.equal(await optionNames(t), ['Blueberry'], 'the suggestions for bilb, a keyword of Blueberry');
    },
  },
  {
    name: 'Autocomplete typing in the middle of the text keeps the caret where it was',
    async run(t) {
      await open(t, 'fruits');
      await fill(t, 'aple');
      await t.select(INPUT, 1, 1);
      await t.rawType('p');
      t.equal(await text(t), 'apple', 'the text after typing p at 1');
      t.equal(await selection(t), [2, 2], 'the caret after typing p');
    },
  },
  {
    name: 'Autocomplete arrow keys move the highlight while focus and the text stay in the field',
    async run(t) {
      await open(t, 'fruits');
      await fill(t, 'a');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Apple', 'the highlight after ArrowDown');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Apricot', 'the highlight after a second ArrowDown');
      await focused(t, INPUT, 'focus while the highlight moves');
      t.equal(await text(t), 'a', 'the text while the highlight moves');
      t.equal(await t.attribute(option('apricot'), 'aria-selected'), 'true', 'the highlighted suggestion is the selected one');
    },
  },
  {
    name: 'Autocomplete Enter fills in the highlighted suggestion and closes without submitting, and with nothing highlighted closes and submits the text as typed',
    async run(t) {
      await open(t, 'fruits');
      await fill(t, 'blu');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      t.equal(await text(t), 'Blueberry', 'the text after Enter');
      await expectOpen(t, false, 'after Enter');
      await focused(t, INPUT, 'focus after Enter');
      t.equal(await t.statusText('Submitted'), '', 'what was submitted');
      await fill(t, 'kiwi');
      await expectOpen(t, true, 'after typing kiwi');
      await t.keyAtFocus('Enter');
      await expectOpen(t, false, 'after Enter with nothing highlighted');
      t.equal(await t.statusText('Submitted'), 'fruit=kiwi', 'what was submitted');
    },
  },
  {
    name: 'Autocomplete a click on a suggestion fills it in, keeps focus in the field and closes, a click on a disabled one does nothing, and the caller holds the chosen text',
    async run(t) {
      await open(t, 'fruits');
      await fill(t, 'man');
      await t.tap(option('mango'));
      t.equal(await text(t), 'Mango', 'the text after a click on Mango');
      await focused(t, INPUT, 'focus after the click');
      await expectOpen(t, false, 'after the click');
      await fill(t, 'che');
      await t.tap(option('cherry'));
      t.equal(await text(t), 'che', 'the text after a click on the disabled Cherry');
      await fill(t, 'lem');
      await t.tap(option('lemon'));
      await t.tap('submit');
      t.equal(await t.statusText('Submitted'), 'fruit=Lemon', 'the text the caller holds');
    },
  },
  {
    name: 'Autocomplete Escape closes the suggestions and keeps the text, and takes an inline completion back out',
    async run(t) {
      await open(t, 'fruits');
      await fill(t, 'ap');
      await expectOpen(t, true, 'after typing ap');
      await t.keyAtFocus('Escape');
      await expectOpen(t, false, 'after Escape');
      t.equal(await text(t), 'ap', 'the text after Escape');
      await t.tap('back');
      await open(t, 'fruits inline');
      await t.focus(INPUT);
      await t.rawType('lem');
      t.equal(await text(t), 'lemon', 'the text after typing lem');
      await t.keyAtFocus('Escape');
      t.equal(await text(t), 'lem', 'the text after Escape');
      t.equal(await t.lastAction(), 'value:lem', 'the reported text after Escape');
    },
  },
  {
    name: 'Autocomplete inline completion fills in the first match with the rest selected after the caret, highlights it, and Backspace takes it out without completing again',
    async run(t) {
      await open(t, 'fruits inline');
      await t.focus(INPUT);
      await t.rawType('bla');
      t.equal(await text(t), 'blackberry', 'the text after typing bla');
      t.equal(await selection(t), [3, 10], 'the selection after typing bla');
      t.equal(await highlighted(t), 'Blackberry', 'the highlight after typing bla');
      await t.tap('back');
      await open(t, 'fruits inline');
      await t.focus(INPUT);
      await t.rawType('ban');
      t.equal(await text(t), 'banana', 'the text after typing ban');
      await t.keyAtFocus('Backspace');
      t.equal(await text(t), 'ban', 'the text after Backspace');
      t.equal(await t.lastAction(), 'value:ban', 'the reported text after Backspace');
      await t.tap('back');
      await open(t, 'fruits inline');
      await t.focus(INPUT);
      await t.rawType('ch');
      t.equal(await text(t), 'ch', 'the text after typing ch, the disabled Cherry never completed');
    },
  },
  {
    name: 'Autocomplete ArrowRight accepts an inline completion, so Escape keeps it, and with inline completion the arrow keys fill in the suggestion they highlight',
    async run(t) {
      await open(t, 'fruits inline');
      await t.focus(INPUT);
      await t.rawType('man');
      await t.keyAtFocus('ArrowRight');
      t.equal(await text(t), 'mango', 'the text after ArrowRight');
      t.equal(await selection(t), [5, 5], 'the caret after ArrowRight');
      await t.keyAtFocus('Escape');
      t.equal(await text(t), 'mango', 'the text after Escape');
      await t.tap('back');
      await open(t, 'fruits inline');
      await t.focus(INPUT);
      await t.rawType('bl');
      await t.keyAtFocus('ArrowDown');
      t.equal(await text(t), 'Blueberry', 'the text after ArrowDown');
      t.equal(await optionNames(t), ['Blackberry', 'Blueberry'], 'the suggestions still filtered by bl');
      t.equal(await selection(t), [2, 9], 'the selection after ArrowDown');
    },
  },
  {
    name: 'Autocomplete with openOnFocus opens every suggestion as the field takes focus, and a press on the field opens them again after Escape',
    async run(t) {
      await open(t, 'fruits open-on-focus');
      await t.focus(INPUT);
      await expectOpen(t, true, 'after focus');
      t.equal((await optionNames(t)).length, 10, 'the suggestions after focus');
      await t.keyAtFocus('Escape');
      await expectOpen(t, false, 'after Escape');
      await t.tap(INPUT);
      await expectOpen(t, true, 'after a press on the field');
    },
  },
  {
    name: 'Autocomplete with autoHighlight highlights the first match, so Enter chooses it, and without loop the arrows stop at the ends',
    async run(t) {
      await open(t, 'fruits auto noloop');
      await t.focus(INPUT);
      await t.rawType('blu');
      t.equal(await highlighted(t), 'Blueberry', 'the highlight after typing blu');
      await t.keyAtFocus('Enter');
      t.equal(await text(t), 'Blueberry', 'the text after Enter');
      t.equal(await t.statusText('Submitted'), '', 'what was submitted');
      await fill(t, 'b');
      t.equal(await highlighted(t), 'Banana', 'the highlight after typing b');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Banana', 'the highlight after ArrowUp at the start');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Blueberry', 'the highlight after ArrowDown past the end');
    },
  },
  {
    name: 'Autocomplete with submitOnSelect submits a chosen suggestion\'s text',
    async run(t) {
      await open(t, 'fruits submit-on-select');
      await fill(t, 'ban');
      await t.tap(option('banana'));
      t.equal(await t.statusText('Submitted'), 'fruit=Banana', 'what was submitted after a click on Banana');
      await fill(t, 'man');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      t.equal(await t.statusText('Submitted'), 'fruit=Mango', 'what was submitted after Enter on Mango');
    },
  },
  {
    name: 'Autocomplete Clear empties the field, keeps focus in it and hides while the field is empty, and the trigger opens the suggestions',
    async run(t) {
      await open(t, 'fruits value=Apple');
      t.equal(await text(t), 'Apple', 'the text with the value Apple');
      await t.press('button', 'Clear');
      t.equal(await text(t), '', 'the text after Clear');
      await focused(t, INPUT, 'focus after Clear');
      t.equal(await t.lastAction(), 'value:', 'the reported text after Clear');
      t.equal(await t.exposed('fruit-clear'), false, 'Clear while the field is empty');
      await t.press('button', 'Show fruits');
      await expectOpen(t, true, 'after a press on the trigger');
      t.equal((await optionNames(t)).length, 10, 'the suggestions after a press on the trigger');
      await focused(t, INPUT, 'focus after a press on the trigger');
      await t.press('button', 'Show fruits');
      await expectOpen(t, false, 'after a second press on the trigger');
    },
  },
  {
    name: 'Autocomplete a value set by its caller is what filters, a refused change keeps the caller\'s text filtering, and so does text the caller puts in place of the typed text',
    async run(t) {
      await open(t, 'fruits');
      await scriptClick(t, 'set-pea');
      t.equal(await text(t), 'Pea', 'the text after the caller set Pea');
      await t.press('button', 'Show fruits');
      t.equal(await optionNames(t), [], 'the suggestions for Pea');
      await t.tap('back');
      await open(t, 'fruits cancel');
      await t.focus(INPUT);
      await t.rawType('a');
      t.equal(await t.lastAction(), '', 'the reported text');
      t.equal((await optionNames(t)).length, 10, 'the suggestions while the caller keeps the empty text');
      await t.tap('back');
      await open(t, 'fruits swap');
      await fill(t, 'ap');
      t.equal(await text(t), 'ban', 'the text the caller put in place of ap');
      t.equal(await optionNames(t), ['Banana'], 'the suggestions for the text the caller put in place');
    },
  },
  {
    name: 'Autocomplete disabled cannot be focused or changed, and read-only opens nothing and ignores Clear',
    async run(t) {
      await open(t, 'fruits disabled');
      t.equal(await t.evaluate(`document.getElementById('fruit').disabled`), true, 'the field disabled');
      await t.tap('before');
      await t.keyAtFocus('Tab');
      t.equal((await t.focusedId()) !== INPUT, true, 'focus after Tab from Before');
      await t.tap('back');
      await open(t, 'fruits readonly value=Apple');
      t.equal(await t.exposed('fruit-clear'), false, 'Clear on a read-only field');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      t.equal(await shown(t), false, 'the suggestions after ArrowDown');
      t.equal(await text(t), 'Apple', 'the text');
    },
  },
  {
    name: 'Autocomplete groups: suggestions sit in groups named by their labels, and a group with no match hides',
    async run(t) {
      await open(t, 'fruits grouped');
      await t.press('button', 'Show fruits');
      const groups = async () => (await t.elements()).filter((element) => element.role === 'group' && element.testId?.startsWith('fruit-group-')).map((element) => element.name);
      t.equal(await groups(), ['Tree fruits', 'Berries', 'Tropical'], 'the groups');
      await fill(t, 'an');
      t.equal(await groups(), ['Tropical'], 'the groups for an');
      t.equal(await optionNames(t), ['Banana', 'Mango'], 'the suggestions for an');
      t.equal(await t.findings(), [], 'tree --ax findings with groups');
    },
  },
  {
    name: 'Autocomplete suggestions that change while open: a reorder shows the new order and the keys follow it, a replace keeps the highlight on a suggestion that stays, and the typed text stays',
    async run(t) {
      await open(t, 'fruits');
      await t.press('button', 'Show fruits');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Apricot', 'the highlight before the reverse');
      await scriptClick(t, 'reverse');
      t.equal(await optionNames(t), REVERSED, 'the order after the reverse');
      t.equal(await highlighted(t), 'Apricot', 'the highlight after the reverse');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Apple', 'the highlight after ArrowDown');
      await t.keyAtFocus('ArrowUp');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Avocado', 'the highlight after two ArrowUp');
      await focused(t, INPUT, 'focus after the reverse');
      await t.tap('back');
      await open(t, 'fruits');
      await t.press('button', 'Show fruits');
      for (const name of ['Apple', 'Apricot', 'Avocado', 'Banana']) {
        await t.keyAtFocus('ArrowDown');
        t.equal(await highlighted(t), name, `the highlight on the way to ${name}`);
      }
      await scriptClick(t, 'replace');
      t.equal(await optionNames(t), ['Peach', 'Banana', 'Kiwi', 'Grape'], 'the suggestions after the replace');
      t.equal(await highlighted(t), 'Banana', 'the highlight after the replace');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Kiwi', 'the highlight after ArrowDown');
      await t.keyAtFocus('ArrowUp');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Peach', 'the highlight after two ArrowUp');
      await t.tap('back');
      await open(t, 'fruits');
      await fill(t, 'a');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Apple', 'the highlight for a');
      await scriptClick(t, 'reverse');
      t.equal(await text(t), 'a', 'the text after the reverse');
      await scriptClick(t, 'replace');
      t.equal(await optionNames(t), ['Peach', 'Banana', 'Grape'], 'the suggestions for a after the replace');
      t.equal(await text(t), 'a', 'the text after the replace');
      await focused(t, INPUT, 'focus after the replace');
    },
  },
  {
    name: 'Autocomplete removing the highlighted suggestion keeps the list open and clears the highlight, new suggestions can be chosen, and the new order stays after closing',
    async run(t) {
      await open(t, 'fruits');
      await t.press('button', 'Show fruits');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Apple', 'the highlight before the replace');
      await scriptClick(t, 'replace');
      await expectOpen(t, true, 'after the replace');
      t.equal(await highlighted(t), null, 'the highlight after its suggestion left');
      t.equal(await t.attribute(INPUT, 'aria-activedescendant'), null, 'aria-activedescendant after its suggestion left');
      await focused(t, INPUT, 'focus after the replace');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Peach', 'the highlight after ArrowDown');
      await t.tap(option('kiwi'));
      t.equal(await text(t), 'Kiwi', 'the text after a click on Kiwi');
      await expectOpen(t, false, 'after the click');
      await t.tap('back');
      await open(t, 'fruits');
      await t.press('button', 'Show fruits');
      await scriptClick(t, 'reverse');
      await t.keyAtFocus('Escape');
      await expectOpen(t, false, 'after Escape');
      await t.press('button', 'Show fruits');
      t.equal(await optionNames(t), REVERSED, 'the order after opening again');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Mango', 'the highlight after ArrowDown');
      await t.tap('back');
      await open(t, 'fruits');
      await fill(t, 'b');
      t.equal(await optionNames(t), ['Banana', 'Blackberry', 'Blueberry'], 'the suggestions for b');
      await t.keyAtFocus('ArrowDown');
      await scriptClick(t, 'reverse');
      t.equal(await optionNames(t), ['Blueberry', 'Blackberry', 'Banana'], 'the suggestions for b after the reverse');
      t.equal(await highlighted(t), 'Banana', 'the highlight after the reverse');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Blackberry', 'the highlight after ArrowUp');
      t.equal(await text(t), 'b', 'the text after the reverse');
    },
  },
  {
    name: 'Autocomplete Enter after the caller removes the highlighted suggestion closes the suggestions and submits the text',
    async run(t) {
      await open(t, 'fruits');
      await fill(t, 'a');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Apple', 'the highlight before the replace');
      await scriptClick(t, 'replace');
      t.equal(await highlighted(t), null, 'the highlight after Apple left');
      await t.keyAtFocus('Enter');
      await expectOpen(t, false, 'after Enter');
      t.equal(await t.statusText('Submitted'), 'fruit=a', 'what was submitted');
      t.equal(await text(t), 'a', 'the text after Enter');
    },
  },
  {
    name: 'Autocomplete inline completion reports one change and shows the text the caller keeps',
    async run(t) {
      await open(t, 'fruits inline upper');
      await t.focus(INPUT);
      await t.rawType('b');
      t.equal(await text(t), 'BANANA', 'the text after typing b, which the caller uppercases');
      t.equal(await t.statusText('Asks'), '1', 'the changes reported');
      await t.tap('back');
      await open(t, 'fruits inline cancel');
      await t.focus(INPUT);
      await t.rawType('b');
      t.equal(await t.statusText('Asks'), '1', 'the changes reported to a caller that refuses them');
      t.equal(await text(t) !== 'banana', true, 'the completion kept out of the field the caller refused');
    },
  },
  {
    name: 'Autocomplete with no suggestions at first shows the suggestions that arrive while open',
    async run(t) {
      await open(t, 'fruits late');
      await t.press('button', 'Show fruits');
      await expectOpen(t, true, 'after a press on the trigger');
      t.equal(await optionNames(t), [], 'the suggestions before any arrive');
      await scriptClick(t, 'reverse');
      t.equal(await optionNames(t), REVERSED, 'the suggestions that arrived');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Mango', 'the highlight after ArrowDown');
    },
  },
  {
    name: 'Autocomplete the arrow keys scroll the list to keep the highlighted suggestion in view',
    async run(t) {
      await open(t, 'fruits long=1000');
      await t.press('button', 'Show fruits');
      for (let i = 0; i < 30; i += 1) await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Item 30', 'the highlight after 30 steps');
      t.equal(await t.evaluate(`(() => { const el = document.getElementById('fruit-option-item-30'); const list = document.getElementById('fruit-list'); const a = el.getBoundingClientRect(); const b = list.getBoundingClientRect(); return list.scrollTop > 0 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5; })()`), true, 'the highlighted suggestion inside the scrolled list');
    },
  },
  {
    name: 'Autocomplete exposes the field and its suggestions with no findings closed, open with one highlighted, with nothing found, and has no layout finding at the largest text size',
    async run(t) {
      await open(t, 'fruits');
      t.equal(await t.findings(), [], 'tree --ax findings while closed');
      t.equal((await t.ax(INPUT)).states.expanded, false, 'the field collapsed while closed');
      await fill(t, 'a');
      await t.keyAtFocus('ArrowDown');
      t.equal((await t.ax(INPUT)).states.expanded, true, 'the field expanded while open');
      const elements = await t.elements();
      t.equal(elements.filter((element) => element.role === 'option').map((element) => [element.name, ...['selected', 'disabled'].filter((state) => element.states?.[state] === true)].join(' ')), ['Apple selected', 'Apricot', 'Avocado', 'Banana', 'Blackberry', 'Grape', 'Mango'], 'the suggestions for a, the highlighted one selected');
      t.equal(await t.findings(), [], 'tree --ax findings open with a suggestion highlighted');
      await fill(t, 'kiwi');
      t.equal(await t.findings(), [], 'tree --ax findings with nothing found');
      await t.tap('back');
      await open(t, 'fruits value=Apple');
      t.equal(await t.largestText('the autocomplete'), [], 'largest text size findings');
    },
  },
  {
    name: 'Autocomplete right to left: inline completion selects the rest after the caret',
    async run(t) {
      await open(t, 'fruits inline dir=rtl');
      await t.focus(INPUT);
      await t.rawType('gr');
      t.equal(await text(t), 'grape', 'the text after typing gr');
      t.equal(await selection(t), [2, 5], 'the selection after typing gr');
    },
  },
  {
    name: 'Autocomplete kitchen-sink cards, rendered under one for, each open on ArrowDown and close on Escape, unless disabled or read-only, with no errors',
    async run(t) {
      await t.tap('page-kitchen-sink');
      const ids = await t.evaluate(`[...document.querySelectorAll('[data-testid^="card-"]')].map((el) => el.dataset.testid.slice(5))`);
      t.equal(ids.length, 27, 'the cards');
      for (const id of ids) {
        const input = `ks-${id}`;
        const locked = await t.evaluate(`(() => { const el = document.getElementById('${input}'); return el.disabled || el.readOnly; })()`);
        await t.focus(input);
        if (await t.evaluate(`document.activeElement?.id !== '${input}'`)) {
          t.equal(locked, true, `${id}: only a disabled field refuses focus`);
          continue;
        }
        if (!(await t.evaluate(`document.getElementById('${input}-content').matches(':popover-open')`))) await t.keyAtFocus('ArrowDown');
        t.equal(await t.evaluate(`document.getElementById('${input}-content').matches(':popover-open')`), !locked, `${id}: the suggestions after ArrowDown`);
        await t.keyAtFocus('Escape');
        t.equal(await t.evaluate(`document.getElementById('${input}-content').matches(':popover-open')`), false, `${id}: the suggestions after Escape`);
      }
      t.equal(await t.pageErrors(), [], 'console errors and page errors');
    },
  },
  {
    name: 'Autocomplete filtering, inline completion, highlight, open state, submitted text and reported values follow upstream\'s autocomplete over every event sequence in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-corpus');
      const mismatches = [];
      for (const chunk of corpusChunks()) {
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="autocomplete-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 4).join(';')).join('\n'))})`);
        const answers = await evaluate(`[...document.querySelectorAll('[data-testid^="autocomplete-corpus-"]')].map((el) => el.textContent)`);
        equal(answers.length, chunk.length, `the number of answers for the corpus from ${JSON.stringify(chunk[0].slice(0, 4).join(';'))}`);
        chunk.forEach((row, i) => { if (answers[i] !== row[4]) mismatches.push(`${row.slice(0, 4).join(';')}\n    gave     ${answers[i]}\n    expected ${row[4]}`); });
      }
      equal(mismatches.slice(0, 8), [], `sequences whose steps differ from upstream's, ${mismatches.length} of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'WebKit: Autocomplete inline completion selects the rest after the caret, and a click on a suggestion fills it in with focus kept in the field',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt(pageOf('fruits inline'));
      await w.focus(page, INPUT);
      await page.keyboard.type('bla');
      await page.waitForTimeout(150);
      w.equal(await page.evaluate(() => { const el = document.getElementById('fruit'); return [el.value, el.selectionStart, el.selectionEnd]; }), ['blackberry', 3, 10], 'the text and selection after typing bla');
      await w.key(page, 'Backspace');
      w.equal(await page.evaluate(() => document.getElementById('fruit').value), 'bla', 'the text after Backspace');
      await w.click(page, option('blackberry'));
      w.equal(await page.evaluate(() => document.getElementById('fruit').value), 'Blackberry', 'the text after a click on Blackberry');
      w.equal(await w.focusedId(page), INPUT, 'focus after the click');
    },
  },
];
