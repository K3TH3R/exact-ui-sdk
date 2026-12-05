import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./combobox-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 25;
const corpusChunks = () => Array.from({ length: Math.ceil(CORPUS.cases.length / CHUNK) }, (_, i) => CORPUS.cases.slice(i * CHUNK, i * CHUNK + CHUNK));

const pageOf = (config) => `page-${config.replaceAll(' ', '_').replaceAll('=', '-').replaceAll(',', '-')}`;
const open = (t, config) => t.tap(pageOf(config));
const INPUT = 'country';
const text = (t) => t.evaluate(`document.getElementById('country').value`);
const caret = (t) => t.evaluate(`(() => { const el = document.getElementById('country'); return [el.selectionStart, el.selectionEnd]; })()`);
const shown = (t, id = 'country') => t.evaluate(`document.getElementById('${id}-content').matches(':popover-open')`);
const expanded = (t) => t.attribute(INPUT, 'aria-expanded');
const highlighted = (t) => t.evaluate(`(() => { const id = document.getElementById('country').getAttribute('aria-activedescendant'); const el = id && document.getElementById(id); return el ? el.firstElementChild.textContent : null; })()`);
const optionNames = (t) => t.evaluate(`[...document.querySelectorAll('#country-list [role="option"]')].map((el) => el.firstElementChild.textContent)`);
const selectedNames = (t) => t.evaluate(`[...document.querySelectorAll('#country-list [role="option"][aria-selected="true"]')].map((el) => el.firstElementChild.textContent)`);
const option = (value) => `country-option-${value}`;
const chips = (t) => t.evaluate(`[...document.querySelectorAll('#country-chips [role="group"]')].map((el) => el.getAttribute('aria-label'))`);
const focused = async (t, testId, what) => t.equal(await t.focusedId(), testId, what);
const fill = async (t, value) => {
  if (value === '') {
    await t.focus(INPUT);
    await t.select(INPUT, 0, 999);
    await t.keyAtFocus('Backspace');
  } else await t.type(INPUT, value);
};
const scriptClick = (t, testId) => t.evaluate(`document.querySelector('[data-testid="${testId}"]').click()`);
const pressOutside = async (t) => {
  const box = await t.boxOf('countries-page');
  await t.mouseClickAt(box.x + box.width - 4, box.y + box.height - 2);
};
const expectOpen = async (t, open, what) => {
  t.equal(await shown(t), open, `the list shown ${what}`);
  t.equal(await expanded(t), String(open), `aria-expanded ${what}`);
};
const highlight = async (t, label) => {
  for (let presses = 0; presses < 12 && (await highlighted(t)) !== label; presses += 1) await t.keyAtFocus('ArrowDown');
  t.equal(await highlighted(t), label, `the highlight after moving to ${label}`);
};

export default [
  {
    name: 'Combobox named Country is a combobox labelled by its visible label, collapsed with nothing active, and controls its listbox, named Country too, while open',
    async run(t) {
      await open(t, 'countries');
      const input = await t.ax(INPUT);
      t.equal([input.role, input.name, input.states.expanded], ['combobox', 'Country', false], 'the input in the accessibility tree');
      t.equal(await t.attribute(INPUT, 'aria-labelledby'), 'country-label', 'the input labelled by the label');
      t.equal(await t.attribute(INPUT, 'aria-activedescendant'), null, 'nothing active while closed');
      await fill(t, 'a');
      await expectOpen(t, true, 'after typing a');
      t.equal(await t.attribute(INPUT, 'aria-controls'), await t.evaluate(`document.querySelector('[role="listbox"]').id`), 'aria-controls names the listbox');
      t.equal((await t.elements()).filter((element) => element.role === 'listbox' && element.name === 'Country').length, 1, 'the listbox named Country');
    },
  },
  {
    name: 'Combobox typing opens the list with the options that match, ignoring case, and matches keywords as well as labels',
    async run(t) {
      await open(t, 'countries');
      await fill(t, 'bra');
      await expectOpen(t, true, 'after typing bra');
      t.equal(await optionNames(t), ['Brazil'], 'the options for bra');
      await fill(t, 'FRA');
      t.equal(await optionNames(t), ['France'], 'the options for FRA');
      await fill(t, 'deutsch');
      t.equal(await optionNames(t), ['Germany'], 'the options for deutsch, a keyword of Germany');
      await fill(t, 'an');
      t.equal(await optionNames(t), ['Canada', 'France', 'Germany'], 'the options for an');
    },
  },
  {
    name: 'Combobox ArrowDown on the closed list opens it on its first option with every option shown, and ArrowUp opens it on its last',
    async run(t) {
      await open(t, 'countries');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      await expectOpen(t, true, 'after ArrowDown');
      t.equal((await optionNames(t)).length, 10, 'the options shown');
      t.equal(await highlighted(t), 'Argentina', 'the highlight after ArrowDown');
      await t.keyAtFocus('Escape');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Germany', 'the highlight after ArrowUp');
    },
  },
  {
    name: 'Combobox page keys stop at the ends while the arrows wrap, Command with an arrow reaches the last or first option, and Control+N moves nothing',
    async run(t) {
      await open(t, 'countries');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Germany', 'the highlight after ArrowUp opens the list');
      await t.keyAtFocus('PageDown');
      t.equal(await highlighted(t), 'Germany', 'the highlight after PageDown at the end');
      await t.keyAtFocus('PageUp');
      await t.keyAtFocus('PageUp');
      t.equal(await highlighted(t), 'Argentina', 'the highlight after two PageUp, stopping at the start');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Germany', 'the highlight after ArrowUp wraps');
      await t.keyAtFocus('Meta+ArrowUp');
      t.equal(await highlighted(t), 'Argentina', 'the highlight after Command with ArrowUp');
      await t.keyAtFocus('Meta+ArrowDown');
      t.equal(await highlighted(t), 'Germany', 'the highlight after Command with ArrowDown');
      await t.keyAtFocus('Control+n');
      t.equal(await highlighted(t), 'Germany', 'the highlight after Control+N, which moves nothing off Apple platforms');
    },
  },
  {
    name: 'Combobox choosing with the keyboard puts the label in the input with the caret after it',
    async run(t) {
      await open(t, 'countries');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowUp');
      await t.keyAtFocus('Enter');
      t.equal(await text(t), 'Germany', 'the text after ArrowUp and Enter');
      await t.rawType('!');
      t.equal(await text(t), 'Germany!', 'the text after typing !');
    },
  },
  {
    name: 'Combobox arrow keys move the highlight, named by aria-activedescendant, while focus stays in the input, passing over the disabled option',
    async run(t) {
      await open(t, 'countries');
      await fill(t, 'a');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Argentina', 'the highlight after ArrowDown');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Australia', 'the highlight after a second ArrowDown');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Argentina', 'the highlight after ArrowUp');
      await focused(t, INPUT, 'focus while the highlight moves');
      await scriptClick(t, 'back');
      await open(t, 'countries');
      await fill(t, 'e');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Argentina', 'the first match for e');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Chile', 'two steps on, past Belgium');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'France', 'the step past the disabled Denmark');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Chile', 'the step back over Denmark');
      await fill(t, 'can');
      await t.keyAtFocus('ArrowDown');
      t.equal(await t.attribute(INPUT, 'aria-activedescendant'), await t.evaluate(`document.querySelector('[data-testid="${option('ca')}"]').id`), 'aria-activedescendant names the highlighted option by its id');
    },
  },
  {
    name: 'Combobox the pointer moving over an option highlights it, and over a disabled one leaves the highlight where it was',
    async run(t) {
      await open(t, 'countries');
      await fill(t, 'e');
      await t.hover(option('cl'));
      t.equal(await highlighted(t), 'Chile', 'the highlight after the pointer moved over Chile');
      await t.hover(option('dk'));
      t.equal(await highlighted(t), 'Chile', 'the highlight after the pointer moved over the disabled Denmark');
    },
  },
  {
    name: 'Combobox with autoHighlight highlights the first enabled match from the first keystroke, so Enter chooses it, and passes over a disabled match',
    async run(t) {
      await open(t, 'countries auto=typing');
      await t.focus(INPUT);
      await t.rawType('g');
      t.equal(await highlighted(t), 'Argentina', 'the highlight after typing g');
      await t.rawType('er');
      t.equal(await highlighted(t), 'Germany', 'the highlight after typing er');
      await t.keyAtFocus('Enter');
      t.equal(await text(t), 'Germany', 'the text after Enter');
      await scriptClick(t, 'back');
      await open(t, 'countries auto=typing');
      await t.focus(INPUT);
      await t.rawType('den');
      t.equal(await optionNames(t), ['Denmark'], 'the options for den');
      t.equal(await highlighted(t), null, 'the highlight with only the disabled Denmark matching');
    },
  },
  {
    name: 'Combobox Enter chooses the highlighted option, puts its label in the input, closes the list and reports the value, with focus in the input',
    async run(t) {
      await open(t, 'countries');
      await fill(t, 'aus');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Australia', 'the highlight for aus');
      await t.keyAtFocus('Enter');
      await expectOpen(t, false, 'after Enter');
      t.equal(await text(t), 'Australia', 'the text after Enter');
      await focused(t, INPUT, 'focus after Enter');
      t.equal(await t.lastAction(), 'value:au', 'the reported value');
    },
  },
  {
    name: 'Combobox a press on an option chooses it, keeps focus in the input and closes the list, and a press on a disabled option does nothing',
    async run(t) {
      await open(t, 'countries');
      await fill(t, 'ch');
      await t.tap(option('cl'));
      t.equal(await text(t), 'Chile', 'the text after a press on Chile');
      await focused(t, INPUT, 'focus after the press');
      await expectOpen(t, false, 'after the press');
      await scriptClick(t, 'back');
      await open(t, 'countries');
      await fill(t, 'den');
      await t.tap(option('dk'));
      t.equal(await text(t), 'den', 'the text after a press on the disabled Denmark');
      await t.keyAtFocus('Escape');
      t.equal(await t.lastAction(), '', 'the reported value');
    },
  },
  {
    name: 'Combobox opened again after a choice shows every option, with the chosen one selected and its check out of its name',
    async run(t) {
      await open(t, 'countries');
      await fill(t, 'fra');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      await expectOpen(t, false, 'after choosing France');
      await t.keyAtFocus('ArrowDown');
      t.equal((await optionNames(t)).length, 10, 'the options shown');
      t.equal(await selectedNames(t), ['France'], 'the selected option');
      const france = (await t.elements()).find((element) => element.testId === option('fr'));
      t.equal([france.role, france.name, france.states.selected], ['option', 'France', true], 'France in the accessibility tree');
    },
  },
  {
    name: 'Combobox whose caller refuses a choice closes the list and keeps the value and its label in the input',
    async run(t) {
      await open(t, 'countries value=fr cancel=br');
      await fill(t, 'bra');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      await expectOpen(t, false, 'after Enter');
      t.equal(await text(t), 'France', 'the text after a refused choice');
      t.equal(await t.lastAction(), '', 'the reported value');
      t.equal(await t.statusText('Asks'), '1', 'the changes asked for');
      await fill(t, 'ger');
      await t.tap(option('de'));
      t.equal(await text(t), 'Germany', 'the text after an accepted choice');
    },
  },
  {
    name: 'Combobox text that matches nothing shows the empty message and no options',
    async run(t) {
      await open(t, 'countries');
      await fill(t, 'zzz');
      t.equal(await t.evaluate(`document.getElementById('country-empty').textContent`), 'No countries found', 'the empty message');
      t.equal(await t.evaluate(`document.getElementById('country-empty').checkVisibility()`), true, 'the empty message shown');
      t.equal(await optionNames(t), [], 'the options');
      t.equal((await t.ax('country-empty')).role, 'status', 'the empty message as a status');
      await fill(t, 'a');
      t.equal(await t.evaluate(`document.getElementById('country-empty').textContent`), '', 'the empty message once options match');
    },
  },
  {
    name: 'Combobox Escape closes the list and keeps focus; after the text was deleted it brings the value and its label back, and after Clear it keeps the value cleared',
    async run(t) {
      await open(t, 'countries');
      await fill(t, 'a');
      await expectOpen(t, true, 'after typing a');
      await t.keyAtFocus('Escape');
      await expectOpen(t, false, 'after Escape');
      await focused(t, INPUT, 'focus after Escape');
      t.equal(await text(t), '', 'the text after Escape with nothing chosen');
      await scriptClick(t, 'back');
      await open(t, 'countries value=fr');
      await fill(t, '');
      await expectOpen(t, true, 'after deleting the text');
      t.equal(await t.lastAction(), 'value:', 'the value after deleting the text');
      await t.keyAtFocus('Escape');
      await expectOpen(t, false, 'after Escape');
      t.equal(await text(t), 'France', 'the text after Escape');
      t.equal(await t.lastAction(), 'value:fr', 'the value after Escape');
      await fill(t, 'ch');
      await t.tap(option('cl'));
      await fill(t, '');
      await t.keyAtFocus('Escape');
      t.equal(await t.lastAction(), 'value:cl', 'the value Escape brings back, the one deleted last');
      t.equal(await text(t), 'Chile', 'the text Escape brings back');
      await t.tap('country-clear');
      t.equal(await t.lastAction(), 'value:', 'the value after Clear');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Escape');
      t.equal(await t.lastAction(), 'value:', 'the value after Clear and Escape');
      t.equal(await text(t), '', 'the text after Clear and Escape');
    },
  },
  {
    name: 'Combobox Tab closes the list and moves on, and after the text was deleted it keeps the value empty',
    async run(t) {
      await open(t, 'countries');
      await fill(t, 'a');
      await t.keyAtFocus('Tab');
      await expectOpen(t, false, 'after Tab');
      t.equal((await t.focusedId()) !== INPUT, true, 'focus after Tab');
      await scriptClick(t, 'back');
      await open(t, 'countries value=fr');
      await fill(t, '');
      await expectOpen(t, true, 'after deleting the text');
      await t.keyAtFocus('Tab');
      await expectOpen(t, false, 'after Tab');
      t.equal(await text(t), '', 'the text after Tab');
      t.equal(await t.lastAction(), 'value:', 'the value after Tab');
      await focused(t, 'after', 'focus after Tab, on After past the trigger and Clear');
    },
  },
  {
    name: 'Combobox a press outside closes the list, and focus moved elsewhere by a script closes it too',
    async run(t) {
      await open(t, 'countries');
      await fill(t, 'a');
      await expectOpen(t, true, 'after typing a');
      await pressOutside(t);
      await expectOpen(t, false, 'after a press outside');
      await fill(t, 'a');
      await expectOpen(t, true, 'after typing a again');
      await t.evaluate(`document.querySelector('[data-testid="after"]').focus()`);
      await expectOpen(t, false, 'after a script moved focus to After');
      t.equal(await t.statusText('Open'), 'closed', 'what onOpenChange heard last');
    },
  },
  {
    name: 'Combobox the trigger, out of the tab order, opens and closes the list and keeps focus in the input, and Enter and ArrowDown on it open the list, ArrowDown on its first option',
    async run(t) {
      await open(t, 'countries');
      const trigger = await t.ax('country-trigger');
      t.equal([trigger.role, trigger.name, trigger.states.expanded], ['button', 'Show countries', false], 'the trigger in the accessibility tree');
      t.equal(await t.attribute('country-trigger', 'tabindex'), '-1', 'the trigger out of the tab order');
      await t.tap('country-trigger');
      await expectOpen(t, true, 'after a press on the trigger');
      t.equal(await highlighted(t), null, 'the highlight after a press on the trigger');
      await t.tap('country-trigger');
      await expectOpen(t, false, 'after a second press on the trigger');
      await focused(t, INPUT, 'focus after the presses');
      await t.focus('country-trigger');
      await t.keyAtFocus('Enter');
      await expectOpen(t, true, 'after Enter on the trigger');
      await focused(t, INPUT, 'focus after Enter on the trigger');
      await t.keyAtFocus('Escape');
      await t.focus('country-trigger');
      await t.keyAtFocus('ArrowDown');
      await expectOpen(t, true, 'after ArrowDown on the trigger');
      t.equal(await highlighted(t), 'Argentina', 'the highlight after ArrowDown on the trigger');
    },
  },
  {
    name: 'Combobox Clear empties the input and the value and keeps focus in the input, empties typed text with nothing chosen, and a refused clear keeps the value and its label',
    async run(t) {
      await open(t, 'countries');
      t.equal(await t.exposed('country-clear'), false, 'Clear while there is nothing to clear');
      await fill(t, 'bel');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      t.equal(await text(t), 'Belgium', 'the text after choosing Belgium');
      await t.press('button', 'Clear');
      t.equal(await text(t), '', 'the text after Clear');
      t.equal(await t.lastAction(), 'value:', 'the value after Clear');
      await focused(t, INPUT, 'focus after Clear');
      t.equal(await t.exposed('country-clear'), false, 'Clear once it cleared everything');
      await fill(t, 'xy');
      await t.press('button', 'Clear');
      t.equal(await text(t), '', 'the text after Clear with nothing chosen');
      await scriptClick(t, 'back');
      await open(t, 'countries value=fr refuse');
      await t.press('button', 'Clear');
      t.equal(await text(t), 'France', 'the text after a refused Clear');
      t.equal(await t.statusText('Asks'), '1', 'the changes asked for');
    },
  },
  {
    name: 'Combobox with a value shows its label, a value set by its caller shows its label too, and typing inside the label keeps the caret where it is',
    async run(t) {
      await open(t, 'countries value=fr');
      t.equal(await text(t), 'France', 'the text with the value fr');
      await t.focus(INPUT);
      await t.select(INPUT, 1, 1);
      await t.rawType('xy');
      t.equal(await text(t), 'Fxyrance', 'the text after typing xy at 1');
      t.equal(await caret(t), [3, 3], 'the caret after typing xy at 1');
      await t.keyAtFocus('Escape');
      t.equal(await text(t), 'France', 'the text after Escape');
      await scriptClick(t, 'back');
      await open(t, 'countries');
      await scriptClick(t, 'set-france');
      t.equal(await text(t), 'France', 'the text after the caller set fr');
      await scriptClick(t, 'set-italy');
      t.equal(await text(t), 'Italy', 'the text after the caller set it with new countries that hold it');
    },
  },
  {
    name: 'Combobox multiple: choosing adds a chip named by its label with a Remove button, empties the input and keeps the list open with the option selected',
    async run(t) {
      await open(t, 'countries multiple');
      await fill(t, 'bra');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      t.equal(await chips(t), ['Brazil'], 'the chips after choosing Brazil');
      t.equal(await t.named('button', 'Remove Brazil', { exact: true }), ['country-remove-br'], 'the Remove Brazil button');
      t.equal(await text(t), '', 'the text after choosing');
      await expectOpen(t, true, 'after choosing');
      t.equal(await selectedNames(t), ['Brazil'], 'the selected options');
      t.equal(await t.lastAction(), 'value:br', 'the reported value');
    },
  },
  {
    name: 'Combobox multiple whose caller refuses a choice adds no chip and keeps the list open, and empties the text as for any choice',
    async run(t) {
      await open(t, 'countries multiple cancel=br');
      await fill(t, 'bra');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      t.equal(await chips(t), [], 'the chips after a refused choice');
      t.equal(await t.statusText('Asks'), '1', 'the changes asked for');
      t.equal(await text(t), '', 'the text after a refused choice');
      t.equal(await t.statusText('Query'), '', 'the text onQueryChange heard last');
      await expectOpen(t, true, 'after a refused choice');
      t.equal(await highlighted(t), 'Brazil', 'the highlight after a refused choice');
    },
  },
  {
    name: 'Combobox multiple: Backspace in the empty input removes the last chip, and a chip\'s Remove button removes its value',
    async run(t) {
      await open(t, 'countries multiple');
      await fill(t, 'bra');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      await t.rawType('can');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      t.equal(await t.lastAction(), 'value:br,ca', 'the value after choosing Brazil and Canada');
      await t.keyAtFocus('Backspace');
      t.equal(await t.lastAction(), 'value:br', 'the value after Backspace');
      t.equal(await t.named('button', 'Remove Canada'), [], 'the Remove Canada button after Backspace');
      await t.keyAtFocus('Escape');
      await t.press('button', 'Remove Brazil');
      t.equal(await t.named('button', 'Remove Brazil'), [], 'the Remove Brazil button after its press');
      t.equal(await t.lastAction(), 'value:', 'the value after the press');
      await focused(t, INPUT, 'focus after the press');
    },
  },
  {
    name: 'Combobox multiple: the chips are a toolbar named Country, each a group named by its label; ArrowLeft from the empty input reaches the last chip, the arrows move between them, Backspace removes one and focuses its neighbour, and Escape returns to the input',
    async run(t) {
      await open(t, 'countries multiple value=br,ca,fr');
      const toolbar = await t.ax('country-chips');
      t.equal([toolbar.role, toolbar.name], ['toolbar', 'Country'], 'the chips in the accessibility tree');
      const canada = await t.ax('country-chip-ca');
      t.equal([canada.role, canada.name], ['group', 'Canada'], 'the Canada chip in the accessibility tree');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowLeft');
      await focused(t, 'country-chip-fr', 'focus after ArrowLeft from the input');
      await expectOpen(t, false, 'while a chip has focus');
      await t.keyAtFocus('ArrowLeft');
      await focused(t, 'country-chip-ca', 'focus after a second ArrowLeft');
      await t.keyAtFocus('Backspace');
      t.equal(await t.lastAction(), 'value:br,fr', 'the value after Backspace on Canada');
      await focused(t, 'country-chip-br', 'focus after Backspace on Canada');
      await t.keyAtFocus('ArrowRight');
      await focused(t, 'country-chip-fr', 'focus after ArrowRight');
      await t.keyAtFocus('ArrowRight');
      await focused(t, INPUT, 'focus after ArrowRight past the last chip');
      await t.keyAtFocus('ArrowLeft');
      await t.keyAtFocus('Escape');
      await focused(t, INPUT, 'focus after Escape on a chip');
    },
  },
  {
    name: 'Combobox right to left: ArrowRight from the empty input reaches the last chip',
    async run(t) {
      await open(t, 'countries dir=rtl multiple value=br,ca');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowRight');
      await focused(t, 'country-chip-ca', 'focus after ArrowRight from the input');
    },
  },
  {
    name: 'Combobox multiple with maxSelected disables the other options once reached, and a press on one changes nothing, while the arrows still reach them',
    async run(t) {
      await open(t, 'countries multiple max=2');
      for (const [typed, value] of [['bra', 'br'], ['can', 'ca']]) {
        await fill(t, typed);
        await t.keyAtFocus('ArrowDown');
        await t.keyAtFocus('Enter');
        t.equal(await t.lastAction(), value === 'br' ? 'value:br' : 'value:br,ca', `the value after choosing ${typed}`);
      }
      await t.keyAtFocus('Escape');
      await t.keyAtFocus('ArrowDown');
      t.equal(await t.attribute(option('fr'), 'aria-disabled'), 'true', 'France disabled at the limit');
      t.equal(await t.attribute(option('br'), 'aria-disabled'), 'false', 'Brazil, chosen, still enabled');
      await t.tap(option('fr'));
      t.equal(await t.lastAction(), 'value:br,ca', 'the value after a press on France');
      await highlight(t, 'France');
      await t.keyAtFocus('Enter');
      t.equal(await t.lastAction(), 'value:br,ca', 'the value after Enter on France');
    },
  },
  {
    name: 'Combobox groups: options sit in groups named by their labels, and a group with no match hides while filtering',
    async run(t) {
      await open(t, 'countries grouped');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      const groups = async () => (await t.elements()).filter((element) => element.role === 'group' && element.testId?.startsWith('country-group-')).map((element) => element.name);
      t.equal(await groups(), ['Americas', 'Europe'], 'the groups');
      await fill(t, 'bra');
      t.equal(await groups(), ['Americas'], 'the groups for bra');
      t.equal(await t.evaluate(`[...document.querySelectorAll('[role="group"]')].map((group) => [document.getElementById(group.getAttribute('aria-labelledby')).textContent, [...group.querySelectorAll('[role="option"]')].map((el) => el.firstElementChild.textContent)])`), [['Americas', ['Brazil']]], 'the options in each group for bra');
    },
  },
  {
    name: 'Combobox disabled cannot be focused or opened, and read-only keeps its value, opens nothing and ignores Clear',
    async run(t) {
      await open(t, 'countries disabled');
      t.equal(await t.evaluate(`document.getElementById('country').disabled`), true, 'the input disabled');
      t.equal(await t.evaluate(`document.getElementById('country-trigger').disabled`), true, 'the trigger disabled');
      await t.tap('before');
      await t.keyAtFocus('Tab');
      t.equal((await t.focusedId()) !== INPUT, true, 'focus after Tab from Before');
      await t.evaluate(`document.getElementById('country-trigger').click()`);
      t.equal(await shown(t), false, 'the list after a script click on the trigger');
      await scriptClick(t, 'back');
      await open(t, 'countries readonly value=fr');
      t.equal(await t.attribute(INPUT, 'readonly'), '', 'the input read-only');
      t.equal(await t.exposed('country-clear'), false, 'Clear on a read-only combobox');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      t.equal(await shown(t), false, 'the list after ArrowDown');
      await t.tap('country-trigger');
      t.equal(await shown(t), false, 'the list after a press on the trigger');
      t.equal(await text(t), 'France', 'the text');
      t.equal(await t.lastAction(), '', 'the reported value');
    },
  },
  {
    name: 'Combobox a press on its label focuses the input and leaves the list closed, a press on the input then opens it, and a press on the label keeps it open',
    async run(t) {
      await open(t, 'countries');
      await t.pressText('Country');
      await focused(t, INPUT, 'focus after a press on the label');
      t.equal(await shown(t), false, 'the list after a press on the label');
      await t.tap(INPUT);
      t.equal(await shown(t), true, 'the list after a press on the input');
      await focused(t, INPUT, 'focus after a press on the input');
      await t.pressText('Country');
      t.equal(await shown(t), true, 'the list after a press on the label while it is open');
      await focused(t, INPUT, 'focus after a press on the label while the list is open');
      t.equal(await highlighted(t), null, 'the highlight after a press on the input');
    },
  },
  {
    name: 'Combobox options that change while the list is open: a reorder shows the new order, the keys follow it and the highlight and value stay on their items',
    async run(t) {
      await open(t, 'countries value=fr');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      await highlight(t, 'Australia');
      await scriptClick(t, 'reverse');
      t.equal(await optionNames(t), ['Germany', 'France', 'Denmark', 'Chile', 'Canada', 'Brazil', 'Belgium', 'Austria', 'Australia', 'Argentina'], 'the order after the reverse');
      await expectOpen(t, true, 'after the reverse');
      t.equal(await highlighted(t), 'Australia', 'the highlight after the reverse');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Argentina', 'the highlight after ArrowDown');
      await t.keyAtFocus('ArrowUp');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Austria', 'the highlight after two ArrowUp');
      await focused(t, INPUT, 'focus after the reverse');
      await highlight(t, 'Brazil');
      t.equal(await selectedNames(t), ['France'], 'the selected option after the reverse');
      t.equal(await text(t), 'France', 'the text after the reverse');
      await t.keyAtFocus('Escape');
      await t.keyAtFocus('ArrowDown');
      t.equal(await optionNames(t), ['Germany', 'France', 'Denmark', 'Chile', 'Canada', 'Brazil', 'Belgium', 'Austria', 'Australia', 'Argentina'], 'the order after closing and opening again');
      await highlight(t, 'Chile');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Canada', 'the highlight after Chile');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Brazil', 'the highlight after Canada');
    },
  },
  {
    name: 'Combobox options replaced while the list is open keep the highlight on an option that stays, clear it when its option leaves, and new options can be reached and chosen',
    async run(t) {
      await open(t, 'countries value=fr');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      await highlight(t, 'Brazil');
      await scriptClick(t, 'replace');
      t.equal(await optionNames(t), ['Spain', 'France', 'Italy', 'Brazil'], 'the options after the replace');
      t.equal(await highlighted(t), 'Brazil', 'the highlight after the replace');
      t.equal(await selectedNames(t), ['France'], 'the selected option after the replace');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Italy', 'the highlight after ArrowUp');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'France', 'the highlight after a second ArrowUp');
      t.equal(await text(t), 'France', 'the text after the replace');
      await scriptClick(t, 'back');
      await open(t, 'countries value=fr');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      await highlight(t, 'Australia');
      await scriptClick(t, 'replace');
      await expectOpen(t, true, 'after the replace removed Australia');
      await focused(t, INPUT, 'focus after the replace');
      t.equal(await t.attribute(INPUT, 'aria-activedescendant'), null, 'aria-activedescendant after the highlighted option left');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Spain', 'the highlight after ArrowDown');
      await highlight(t, 'Italy');
      await t.keyAtFocus('Enter');
      await expectOpen(t, false, 'after Enter');
      t.equal(await text(t), 'Italy', 'the text after choosing Italy');
      t.equal(await t.lastAction(), 'value:it', 'the reported value');
      await scriptClick(t, 'back');
      await open(t, 'countries value=fr');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      await highlight(t, 'Australia');
      await scriptClick(t, 'replace');
      await t.keyAtFocus('Escape');
      await expectOpen(t, false, 'after Escape');
      t.equal(await text(t), 'France', 'the text after Escape');
    },
  },
  {
    name: 'Combobox a reorder of filtered options keeps the matches in the new order and the text, single or multiple, and the highlight stays on its option',
    async run(t) {
      await open(t, 'countries');
      await fill(t, 'an');
      t.equal(await optionNames(t), ['Canada', 'France', 'Germany'], 'the options for an');
      await highlight(t, 'Canada');
      await scriptClick(t, 'reverse');
      t.equal(await optionNames(t), ['Germany', 'France', 'Canada'], 'the options after the reverse');
      t.equal(await text(t), 'an', 'the text after the reverse');
      t.equal(await highlighted(t), 'Canada', 'the highlight after the reverse');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'France', 'the highlight after ArrowUp');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Canada', 'the highlight after ArrowDown');
      await scriptClick(t, 'back');
      await open(t, 'countries multiple keep-query');
      await fill(t, 'an');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      t.equal(await t.lastAction(), 'value:ca', 'the value after choosing Canada with keepQuery');
      t.equal(await text(t), 'an', 'the text kept after choosing');
      await scriptClick(t, 'reverse');
      t.equal(await text(t), 'an', 'the text a multiple combobox keeps after its options change');
      t.equal(await optionNames(t), ['Germany', 'France', 'Canada'], 'the options after the reverse');
    },
  },
  {
    name: 'Combobox with no options at first shows the options that arrive while open',
    async run(t) {
      await open(t, 'countries late');
      await t.tap('country-trigger');
      await expectOpen(t, true, 'after a press on the trigger');
      t.equal(await optionNames(t), [], 'the options before any arrive');
      await scriptClick(t, 'reverse');
      t.equal(await optionNames(t), ['Germany', 'France', 'Denmark', 'Chile', 'Canada', 'Brazil', 'Belgium', 'Austria', 'Australia', 'Argentina'], 'the options that arrived');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Germany', 'the highlight after ArrowDown');
    },
  },
  {
    name: 'Combobox autoHighlight always highlights the selected option, or the first, as the list opens and the arrows move from it, and selected highlights only the selected option',
    async run(t) {
      for (const [config, expected, next] of [['countries auto=always value=fr', 'France', 'Germany'], ['countries auto=always', 'Argentina', 'Australia'], ['countries auto=selected value=fr', 'France', 'Germany'], ['countries auto=selected', null, 'Argentina']]) {
        await open(t, config);
        await t.tap('country-trigger');
        t.equal(await highlighted(t), expected, `the highlight as ${config} opens`);
        await t.keyAtFocus('ArrowDown');
        t.equal(await highlighted(t), next, `the highlight after ArrowDown on ${config}`);
        await scriptClick(t, 'back');
      }
    },
  },
  {
    name: 'Combobox with autoHighlight: options that arrive while open take the highlight it placed and keep one the keys moved, and turning it on after typing highlights the best match',
    async run(t) {
      const typed = async (config, keys) => {
        await open(t, config);
        await t.focus(INPUT);
        await t.rawType(keys);
      };
      await typed('countries set=apple auto=typing', 'b');
      t.equal(await highlighted(t), null, 'the highlight for b among Apple');
      await scriptClick(t, 'set-banana');
      t.equal(await highlighted(t), 'Banana', 'the highlight once Banana and Blueberry arrive');
      await scriptClick(t, 'back');
      await typed('countries set=banana auto=typing', 'b');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Blueberry', 'the highlight after ArrowDown');
      await scriptClick(t, 'set-boysenberry');
      t.equal(await highlighted(t), 'Blueberry', 'the highlight after Boysenberry is appended');
      await scriptClick(t, 'back');
      await typed('countries set=apricot auto=typing', 'ap');
      t.equal(await highlighted(t), 'Apple', 'the highlight for ap');
      await scriptClick(t, 'set-apex');
      t.equal(await highlighted(t), 'Apex', 'the highlight once Apex comes first');
      await scriptClick(t, 'back');
      await typed('countries set=banana auto=typing', 'b');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Banana', 'the highlight moved back to the first match');
      await scriptClick(t, 'set-bacon');
      t.equal(await highlighted(t), 'Banana', 'the highlight once Bacon comes first');
      await scriptClick(t, 'back');
      await typed('countries set=all', 'b');
      t.equal(await highlighted(t), null, 'the highlight for b without autoHighlight');
      await scriptClick(t, 'auto-on');
      t.equal(await highlighted(t), 'Banana', 'the highlight once autoHighlight is turned on');
    },
  },
  {
    name: 'Combobox PageDown and PageUp move the highlight ten options',
    async run(t) {
      await open(t, 'countries long=300');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Item 1', 'the highlight after ArrowDown opens the list');
      await t.keyAtFocus('PageDown');
      t.equal(await highlighted(t), 'Item 11', 'the highlight after PageDown');
      await t.keyAtFocus('PageDown');
      t.equal(await highlighted(t), 'Item 21', 'the highlight after a second PageDown');
      await t.keyAtFocus('PageUp');
      t.equal(await highlighted(t), 'Item 11', 'the highlight after PageUp');
    },
  },
  {
    name: 'Combobox the pointer moving over an option highlights it with a mouse and not with a touch',
    async run(t) {
      await open(t, 'countries');
      await fill(t, 'a');
      await t.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      const from = await t.boxOf(option('ar'));
      const to = await t.boxOf(option('br'));
      await t.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x + 10, y: from.y + 5 }] });
      await t.carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: to.x + 10, y: to.y + 5 }] });
      await t.carrierCall('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await t.wait(32);
      t.equal(await highlighted(t), null, 'the highlight after a touch moved from Argentina to Brazil');
      await t.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      await t.hover(option('br'));
      t.equal(await highlighted(t), 'Brazil', 'the highlight after a mouse moved over Brazil');
    },
  },
  {
    name: 'Combobox Tab closes the list itself, even when focus moves on to an element whose ID counts as part of the combobox',
    async run(t) {
      await open(t, 'countries help');
      await fill(t, 'a');
      await expectOpen(t, true, 'after typing a');
      await t.keyAtFocus('Tab');
      await focused(t, 'country-help', 'focus after Tab');
      await expectOpen(t, false, 'after Tab');
      t.equal(await t.statusText('Open'), 'closed', 'what onOpenChange heard last');
    },
  },
  {
    name: 'Combobox whose caller filters on a server tells it each text the combobox puts in the input: the empty text after a multiple choice, the chosen label, and the text closing restores',
    async run(t) {
      await open(t, 'countries server multiple');
      await fill(t, 'bra');
      t.equal(await t.statusText('Query'), 'bra', 'the text onQueryChange heard after typing');
      t.equal(await optionNames(t), ['Brazil'], 'the options the caller served for bra');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      t.equal(await text(t), '', 'the text after choosing Brazil');
      t.equal(await t.statusText('Query'), '', 'the text onQueryChange heard after the choice');
      t.equal((await optionNames(t)).length, 10, 'the options the caller served after the choice');
      await t.rawType('ch');
      await t.keyAtFocus('Tab');
      t.equal(await t.statusText('Query'), '', 'the text onQueryChange heard after Tab closed the list');
      await scriptClick(t, 'back');
      await open(t, 'countries server');
      await fill(t, 'bra');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      t.equal(await text(t), 'Brazil', 'the text after choosing Brazil');
      t.equal(await t.statusText('Query'), 'Brazil', 'the text onQueryChange heard after the choice');
      await fill(t, 'ger');
      t.equal(await optionNames(t), ['Germany'], 'the options the caller served for ger');
      await t.keyAtFocus('Escape');
      t.equal(await text(t), 'Brazil', 'the text after Escape');
      t.equal(await t.statusText('Query'), 'Brazil', 'the text onQueryChange heard after Escape restored the label');
      await t.press('button', 'Clear');
      t.equal(await t.statusText('Query'), '', 'the text onQueryChange heard after Clear');
    },
  },
  {
    name: 'Combobox multiple keeps its text empty after an accepted choice that its caller stores in another order, and after the caller changes the value later',
    async run(t) {
      await open(t, 'countries multiple sorted value=fr');
      await fill(t, 'bra');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      t.equal(await t.lastAction(), 'value:br,fr', 'the value the caller stored');
      t.equal(await text(t), '', 'the text after the choice');
      t.equal((await optionNames(t)).length, 10, 'the options after the choice');
      await scriptClick(t, 'back');
      await open(t, 'countries multiple value=fr');
      await fill(t, 'ger');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      t.equal(await t.lastAction(), 'value:fr,de', 'the value after choosing Germany');
      t.equal(await text(t), '', 'the text after the choice');
      await scriptClick(t, 'add-australia');
      t.equal(await chips(t), ['France', 'Germany', 'Australia'], 'the chips after the caller added Australia');
      t.equal(await text(t), '', 'the text after the caller changed the value');
      t.equal((await optionNames(t)).length, 10, 'the options after the caller changed the value');
    },
  },
  {
    name: 'Combobox calls onChange, onQueryChange and onOpenChange in upstream\'s order for typing, choosing, Escape, Clear and a multiple choice',
    async run(t) {
      const trace = () => t.evaluate('window.trace.splice(0)');
      const hook = () => t.evaluate(`(() => { window.trace = []; if (window.traced) return; window.traced = true; const prev = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function (...args) { if (this.id.startsWith('mark-')) window.trace.push(this.id.slice(5)); return prev.apply(this, args); }; })()`);
      await open(t, 'countries value=fr');
      await hook();
      await fill(t, 'bra');
      t.equal(await trace(), ['q', 'o'], 'the calls as typing opens the list');
      await t.keyAtFocus('Escape');
      t.equal(await trace(), ['o', 'q'], 'the calls as Escape closes the list and puts the label back');
      await fill(t, '');
      t.equal(await trace(), ['q', 'v', 'o'], 'the calls as deleting the text empties the value and opens the list');
      await t.keyAtFocus('Escape');
      t.equal(await trace(), ['o', 'v', 'q'], 'the calls as Escape closes the list, brings the value back and puts its label back');
      await fill(t, 'bra');
      await trace();
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      t.equal(await trace(), ['v', 'q', 'o'], 'the calls as Enter chooses Brazil and closes the list');
      await t.press('button', 'Clear');
      t.equal(await trace(), ['v', 'q'], 'the calls as Clear empties the value and the text');
      await scriptClick(t, 'back');
      await open(t, 'countries multiple');
      await hook();
      await fill(t, 'bra');
      await trace();
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      t.equal(await trace(), ['v', 'q'], 'the calls as a multiple choice adds Brazil and empties the text');
    },
  },
  {
    name: 'Combobox leaves Escape to an input method that is composing text, and the list stays open',
    async run(t) {
      await open(t, 'countries');
      await fill(t, 'bra');
      await t.compose('x');
      await t.evaluate(`window.escapes = []; document.addEventListener('keydown', (e) => window.escapes.push([e.key, e.isComposing, e.defaultPrevented]))`);
      await t.carrierCall('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await t.carrierCall('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await t.wait(32);
      t.equal(await t.evaluate('window.escapes'), [['Escape', true, false]], 'the Escape the page heard while composing, left unprevented');
      await expectOpen(t, true, 'after Escape while composing');
    },
  },
  {
    name: 'Combobox the arrow keys scroll the list to keep the highlighted option in view',
    async run(t) {
      await open(t, 'countries long=300');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      for (let i = 0; i < 25; i += 1) await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Item 26', 'the highlight after 26 steps');
      const inView = await t.evaluate(`(() => { const el = document.getElementById('country-option-item-26'); const list = document.getElementById('country-list'); const a = el.getBoundingClientRect(); const b = list.getBoundingClientRect(); return list.scrollTop > 0 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5; })()`);
      t.equal(inView, true, 'the highlighted option inside the scrolled list');
      await t.keyAtFocus('ArrowUp');
      await t.keyAtFocus('ArrowUp');
      for (let i = 0; i < 3; i += 1) await t.keyAtFocus('PageUp');
      t.equal(await highlighted(t), 'Item 1', 'the highlight after three PageUp, stopping at the first');
      t.equal(await t.evaluate(`document.getElementById('country-list').scrollTop`), 0, 'the list scrolled back to its top');
    },
  },
  {
    name: 'Combobox exposes the input, its expanded state and its options in the accessibility tree, the chosen one selected and the disabled one disabled, with no findings closed, open, filtered, with nothing found, with chips and with groups',
    async run(t) {
      await open(t, 'countries value=fr');
      t.equal(await t.findings(), [], 'tree --ax findings while closed');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      const elements = await t.elements();
      const input = elements.find((element) => element.testId === INPUT);
      t.equal([input.role, input.name, input.states.expanded, input.value ?? (await text(t))], ['combobox', 'Country', true, 'France'], 'the combobox');
      t.equal(elements.filter((element) => element.role === 'option').map((element) => [element.name, ...['selected', 'disabled'].filter((state) => element.states?.[state] === true)].join(' ')), ['Argentina', 'Australia', 'Austria', 'Belgium', 'Brazil', 'Canada', 'Chile', 'Denmark disabled', 'France selected', 'Germany'], 'the options');
      t.equal(await t.findings(), [], 'tree --ax findings while open');
      await fill(t, 'a');
      await t.keyAtFocus('ArrowDown');
      t.equal(await t.findings(), [], 'tree --ax findings filtered with an option highlighted');
      await fill(t, 'zzz');
      t.equal(await t.findings(), [], 'tree --ax findings with nothing found');
      await scriptClick(t, 'back');
      for (const config of ['countries multiple value=br', 'countries grouped']) {
        await open(t, config);
        await t.focus(INPUT);
        await t.keyAtFocus('ArrowDown');
        t.equal(await shown(t), true, `the list on ${config}`);
        t.equal(await t.findings(), [], `tree --ax findings on ${config}`);
        await scriptClick(t, 'back');
      }
    },
  },
  {
    name: 'Combobox has no layout finding at the largest text size, closed with a value, open, apart from its list lying over the page, and with chips',
    async run(t) {
      await open(t, 'countries value=fr');
      t.equal(await t.largestText('the closed combobox'), [], 'largest text size findings, closed');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      const overList = (line) => /^\s*overlap /.test(line) && /country-(content|list|option|empty|group)/.test(line);
      t.equal((await t.largestText('the open combobox')).filter((line) => !overList(line)), [], 'largest text size findings, open, apart from the open list lying over the page');
      await scriptClick(t, 'back');
      await open(t, 'countries multiple value=br,ca,fr');
      t.equal(await t.largestText('the combobox with chips'), [], 'largest text size findings with chips');
    },
  },
  {
    name: 'Combobox kitchen-sink cards, rendered under one for, each open on ArrowDown and close on Escape, unless disabled or read-only, with no errors',
    async run(t) {
      await t.tap('page-kitchen-sink');
      const ids = await t.evaluate(`[...document.querySelectorAll('[data-testid^="card-"]')].map((el) => el.dataset.testid.slice(5))`);
      t.equal(ids.length, 25, 'the cards');
      for (const id of ids) {
        const input = `ks-${id}`;
        const locked = await t.evaluate(`(() => { const el = document.getElementById('${input}'); return el.disabled || el.readOnly; })()`);
        await t.focus(input);
        if (await t.evaluate(`document.activeElement?.id !== '${input}'`)) {
          t.equal(locked, true, `${id}: only a disabled input refuses focus`);
          continue;
        }
        await t.keyAtFocus('ArrowDown');
        t.equal(await t.evaluate(`document.getElementById('${input}-content').matches(':popover-open')`), !locked, `${id}: the list after ArrowDown`);
        await t.keyAtFocus('Escape');
        t.equal(await t.evaluate(`document.getElementById('${input}-content').matches(':popover-open')`), false, `${id}: the list after Escape`);
      }
      t.equal(await t.pageErrors(), [], 'console errors and page errors');
    },
  },
  {
    name: 'Combobox filtering, highlight, open state, shown text and reported values follow upstream\'s combobox over every event sequence in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-corpus');
      const mismatches = [];
      for (const chunk of corpusChunks()) {
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="combobox-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 4).join(';')).join('\n'))})`);
        const answers = await evaluate(`[...document.querySelectorAll('[data-testid^="combobox-corpus-"]')].map((el) => el.textContent)`);
        equal(answers.length, chunk.length, `the number of answers for the corpus from ${JSON.stringify(chunk[0].slice(0, 4).join(';'))}`);
        chunk.forEach((row, i) => { if (answers[i] !== row[4]) mismatches.push(`${row.slice(0, 4).join(';')}\n    gave     ${answers[i]}\n    expected ${row[4]}`); });
      }
      equal(mismatches.slice(0, 8), [], `sequences whose steps differ from upstream's, ${mismatches.length} of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'WebKit: Combobox typing filters, a click on an option chooses it and keeps focus in the input, and Escape after deleting the text brings the value back',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt(pageOf('countries value=fr'));
      await w.focus(page, INPUT);
      await page.keyboard.press('ControlOrMeta+a');
      await w.key(page, 'Backspace');
      w.equal(await page.evaluate(() => document.getElementById('country-content').matches(':popover-open')), true, 'the list after deleting the text');
      await w.key(page, 'Escape');
      w.equal(await page.evaluate(() => document.getElementById('country').value), 'France', 'the text after Escape');
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type('ch');
      await page.waitForTimeout(150);
      w.equal(await page.evaluate(() => [...document.querySelectorAll('#country-list [role="option"]')].map((el) => el.firstElementChild.textContent)), ['Chile', 'Germany'], 'the options for ch, Germany by its keyword deutschland');
      await w.click(page, option('cl'));
      w.equal(await page.evaluate(() => document.getElementById('country').value), 'Chile', 'the text after a click on Chile');
      w.equal(await w.focusedId(page), INPUT, 'focus after the click');
      w.equal(await page.evaluate(() => document.getElementById('country-content').matches(':popover-open')), false, 'the list after the click');
    },
  },
  {
    name: 'WebKit: Combobox multiple taps on options toggle chips and keep the list open, with focus kept in the input',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt(pageOf('countries multiple'), { touch: true });
      await w.tapOn(page, 'country-trigger');
      w.equal(await page.evaluate(() => document.getElementById('country-content').matches(':popover-open')), true, 'the list after a tap on the trigger');
      await w.tapOn(page, option('br'));
      await w.tapOn(page, option('fr'));
      w.equal(await page.evaluate(() => [...document.querySelectorAll('#country-chips [role="group"]')].map((el) => el.getAttribute('aria-label'))), ['Brazil', 'France'], 'the chips after taps on Brazil and France');
      w.equal(await page.evaluate(() => document.getElementById('country-content').matches(':popover-open')), true, 'the list after the taps');
      w.equal(await w.focusedId(page), INPUT, 'focus after the taps');
    },
  },
];
