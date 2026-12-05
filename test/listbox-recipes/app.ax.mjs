const highlighted = (attribute) => attribute('fruit', 'aria-activedescendant');
const shown = (evaluate, list) => evaluate(`[...document.querySelectorAll('[data-testid="${list}"] [role="option"]')].map((el) => el.textContent)`);

export default [
  {
    name: 'Listbox recipe: options carry their IDs, role and tab index once the list shows, a disabled one says so, and the input names no highlight before one moves',
    async run({ tap, attribute, focus, key, equal }) {
      await tap('page-listbox-search');
      equal(await attribute('fruit', 'aria-activedescendant'), null, 'the input before any highlight, omitted');
      await focus('fruit');
      await key('fruit', 'ArrowDown');
      equal([await attribute('fruit-option-apple', 'role'), await attribute('fruit-option-apple', 'tabindex'), await attribute('fruit-option-apple', 'id')], ['option', '-1', 'fruit-option-apple'], 'the first option');
      equal([await attribute('fruit-option-cherry', 'aria-disabled'), await attribute('fruit-option-apple', 'aria-disabled')], ['true', 'false'], 'the disabled option and an enabled one');
    },
  },
  {
    name: 'Listbox recipe: with a combobox\'s virtual focus the arrows move the highlight past a disabled option, the input names it, focus stays in the input, and Enter chooses it',
    async run({ tap, attribute, focus, key, text, focusedId, equal }) {
      await tap('page-listbox-search');
      await focus('fruit');
      await key('fruit', 'ArrowDown');
      equal(await highlighted(attribute), 'fruit-option-apple', 'the highlight after ArrowDown');
      await key('fruit', 'ArrowDown');
      await key('fruit', 'ArrowDown');
      equal(await highlighted(attribute), 'fruit-option-date', 'the highlight after two more, past the disabled cherry');
      equal(await focusedId(), 'fruit', 'focus stays in the input');
      await key('fruit', 'ArrowUp');
      equal(await highlighted(attribute), 'fruit-option-banana', 'the highlight after ArrowUp, past the disabled cherry');
      await key('fruit', 'Enter');
      equal(await text('fruit-value'), 'banana', 'the value Enter chose');
    },
  },
  {
    name: 'Listbox recipe: moving past either end wraps, or stops without loop',
    async run({ tap, attribute, focus, key, equal }) {
      await tap('page-listbox-search');
      await focus('fruit');
      await key('fruit', 'ArrowDown');
      await key('fruit', 'ArrowUp');
      equal(await highlighted(attribute), 'fruit-option-date', 'ArrowUp from the first option wraps to the last');
      await key('fruit', 'ArrowDown');
      equal(await highlighted(attribute), 'fruit-option-apple', 'ArrowDown from the last wraps to the first');
      await focus('stop');
      await key('stop', 'ArrowUp');
      await key('stop', 'ArrowDown');
      equal(await attribute('stop', 'aria-activedescendant'), 'stop-option-date', 'ArrowUp from no highlight reaches the last option, and ArrowDown stops there');
      for (let n = 0; n < 5; n += 1) await key('stop', 'ArrowDown');
      equal(await attribute('stop', 'aria-activedescendant'), 'stop-option-date', 'the highlight stops at the last option');
    },
  },
  {
    name: 'Listbox recipe: typing filters the options, the highlight leaves with its option, clearing the query shows them all, and a query that matches nothing highlights nothing, so Enter chooses nothing',
    async run({ tap, attribute, focus, key, type, text, evaluate, equal }) {
      await tap('page-listbox-search');
      await focus('fruit');
      await key('fruit', 'ArrowDown');
      equal(await highlighted(attribute), 'fruit-option-apple', 'the highlight before typing');
      await type('fruit', 'an');
      equal(await shown(evaluate, 'fruit-list'), ['Banana'], 'the options that match an');
      equal(await highlighted(attribute), null, 'no highlight once its option is filtered out');
      await key('fruit', 'ArrowDown');
      equal(await highlighted(attribute), 'fruit-option-banana', 'ArrowDown highlights the one match');
      await type('fruit', '');
      equal(await shown(evaluate, 'fruit-list'), ['Apple', 'Banana', 'Cherry', 'Date'], 'every option once the query is cleared');
      await type('fruit', 'zz');
      equal(await highlighted(attribute), null, 'no highlight for a query that matches nothing');
      await key('fruit', 'Enter');
      equal(await text('fruit-value'), '', 'Enter chose nothing');
    },
  },
  {
    name: 'Listbox recipe: a caller that scores the options itself and passes filter none shows only those that score, best first',
    async run({ tap, focus, type, evaluate, equal }) {
      await tap('page-listbox-search');
      await focus('berry');
      const shown = () => evaluate(`Array.from(document.querySelectorAll('#berry-list [role=option]'), (el) => el.textContent.trim())`);
      await type('berry', 'r');
      equal(await shown(), ['Raspberry', 'Blueberry'], 'Raspberry, which starts with r, before Blueberry, which holds it, and no Apple');
      await type('berry', 'a');
      equal(await shown(), ['Apple', 'Raspberry'], 'for a, Apple, which starts with it, before Raspberry, which holds it, and no Blueberry');
    },
  },
  {
    name: 'Listbox recipe: with real focus the keys move focus, Home and End reach the ends, typing finds an option, and focus that lands on an option another way is where the keys start',
    async run({ tap, focus, key, focusedId, equal }) {
      await tap('page-listbox-real');
      await focus('pick-option-apple');
      await key('pick-option-apple', 'ArrowDown');
      equal(await focusedId(), 'pick-option-banana', 'focus after ArrowDown');
      await key('pick-option-banana', 'End');
      equal(await focusedId(), 'pick-option-date', 'focus after End');
      await key('pick-option-date', 'Home');
      equal(await focusedId(), 'pick-option-apple', 'focus after Home');
      await key('pick-option-apple', 'd');
      equal(await focusedId(), 'pick-option-date', 'focus after typing d');
      await focus('pick-option-banana');
      await key('pick-option-banana', 'ArrowDown');
      equal(await focusedId(), 'pick-option-cherry', 'ArrowDown starts from the option focus landed on');
    },
  },
  {
    name: 'Listbox recipe: a virtualized list reports each highlight with its index, and the caller loads the next page when it reaches the last option',
    async run({ tap, focus, key, text, equal }) {
      await tap('page-listbox-pages');
      await focus('paged');
      equal(await text('paged-highlight'), '-', 'no highlight reported as the list takes focus and highlights its first option');
      await key('paged', 'ArrowDown');
      equal(await text('paged-highlight'), 'item-1@1', 'the highlight and its index after ArrowDown');
      equal(await text('paged-count'), '4|0', 'no page loaded yet');
      await key('paged', 'End');
      equal(await text('paged-highlight'), 'item-3@3', 'the highlight after End');
      equal(await text('paged-count'), '8|1', 'one page loaded once the last option was highlighted');
    },
  },
  {
    name: 'Listbox recipe pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      await tap('page-listbox-real');
      equal(await findings(), [], 'findings on the real focus page');
      equal(await largestText('the listbox real focus page'), [], 'largest text size findings on the real focus page');
    },
  },
  {
    name: 'WebKit: Listbox recipe moves real focus with the arrows and End',
    engine: 'webkit',
    async run({ pageAt, focus, key, focusedId, equal }) {
      const page = await pageAt('page-listbox-real');
      await focus(page, 'pick-option-apple');
      await key(page, 'ArrowDown');
      equal(await focusedId(page), 'pick-option-banana', 'focus after ArrowDown');
      await key(page, 'End');
      equal(await focusedId(page), 'pick-option-date', 'focus after End');
    },
  },
];
