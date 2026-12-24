import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./listbox-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 20;
const corpusChunks = () => Array.from({ length: Math.ceil(CORPUS.cases.length / CHUNK) }, (_, i) => CORPUS.cases.slice(i * CHUNK, i * CHUNK + CHUNK));
const ALL = ['Basil', 'Cheese', 'Garlic', 'Mushroom', 'Onion', 'Pepper', 'Tomato'];

const pageOf = (config) => `page-${config.replaceAll(' ', '_').replaceAll('=', '-').replaceAll(',', '-')}`;
const option = (value) => `toppings-option-${value}`;
const open = (t, config) => t.tap(pageOf(config));
const selected = async (t) => (await t.elements()).filter((element) => element.role === 'option' && element.states?.selected === true).map((element) => element.name);
const expectSelected = async (t, names, what) => t.equal(await selected(t), names, what);
const tabIn = async (t) => {
  await t.focus('toppings-before');
  await t.keyAtFocus('Tab');
};
const focused = async (t, testId, what) => t.equal(await t.focusedId(), testId, what);
const pointsAt = (t) => t.evaluate(`(() => { const id = document.querySelector('[data-testid="toppings"]').getAttribute('aria-activedescendant'); const item = id && document.getElementById(id); return item ? item.textContent.replace('✓', '').trim() : null; })()`);
const scriptClick = (t, testId) => t.evaluate(`document.querySelector('[data-testid="${testId}"]').click()`);
const inListView = (t, testId) => t.evaluate(`(() => { const el = document.querySelector('[data-testid="${testId}"]'); const list = el.closest('[role="listbox"]'); const a = el.getBoundingClientRect(); const b = list.getBoundingClientRect(); return a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5; })()`);

const mounted = (t) => t.evaluate(`[...document.querySelectorAll('[data-testid="toppings"] [role="option"]')].map((el) => el.dataset.testid.replace('toppings-option-', ''))`);
const shown = async (t, testId, what) => {
  t.equal(await t.evaluate(`Boolean(document.querySelector('[data-testid="${testId}"]'))`), true, `${what}: ${testId} in the page`);
  t.equal(await t.evaluate(`(() => { const el = document.querySelector('[data-testid="${testId}"]'); const list = document.querySelector('[data-testid="toppings-list"]'); const a = el.getBoundingClientRect(); const b = list.getBoundingClientRect(); return a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5; })()`), true, `${what}: ${testId} inside the list's port`);
};
const bounded = async (t, what) => {
  const rows = await mounted(t);
  if (rows.length < 8 || rows.length > 40) throw new Error(`${what}: ${rows.length} options in the page, expected between 8 and 40 of 10000`);
  return rows;
};
const moved = async (t, key, value, at, what) => {
  await t.keyAtFocus(key);
  await focused(t, option(value), `focus after ${what}`);
  t.equal(await t.statusText('Highlighted'), `${value}@${at}`, `the highlight reported after ${what}`);
  await shown(t, option(value), `after ${what}`);
  await bounded(t, `after ${what}`);
};
const virtualPage = (config) => `page-${config.replaceAll(' ', '_').replaceAll('=', '-')}`;

export default [
  {
    name: 'Listbox has no layout finding at the largest text size, single with a selection, multiple with a selection, grouped or horizontal',
    async run(t) {
      for (const config of ['toppings value=cheese', 'toppings multiple value=basil,onion', 'toppings grouped value=garlic', 'toppings orientation=horizontal']) {
        await open(t, config);
        t.equal(await t.largestText(`the ${config} page`), [], `largest text size findings on the ${config} page`);
        await t.tap('toppings-back');
      }
    },
  },
  {
    name: 'Listbox named Toppings exposes its options in order, the selected one selected and the disabled one disabled, with no findings, single, multiple, grouped, horizontal and disabled',
    async run(t) {
      await open(t, 'toppings value=cheese');
      const tree = (await t.elements()).filter((element) => ['listbox', 'option', 'group'].includes(element.role)).map((element) => [element.role, element.name, ...['selected', 'disabled'].filter((state) => element.states?.[state] === true)].join(' '));
      t.equal(tree, ['listbox Toppings', 'option Basil', 'option Cheese selected', 'option Garlic', 'option Mushroom', 'option Olive disabled', 'option Onion', 'option Pepper', 'option Tomato'], 'the listbox and its options in the accessibility tree');
      t.equal(await t.findings(), [], 'tree --ax findings with a selection');
      await t.tap('toppings-back');
      for (const config of ['toppings', 'toppings multiple value=basil,onion', 'toppings grouped value=garlic', 'toppings orientation=horizontal', 'toppings disabled']) {
        await open(t, config);
        t.equal(await t.findings(), [], `tree --ax findings on the ${config} page`);
        t.equal((await t.elements()).filter((element) => element.role === 'listbox' && element.name === 'Toppings').length, 1, `the listbox named Toppings on the ${config} page`);
        await t.tap('toppings-back');
      }
    },
  },
  {
    name: 'Listbox with groups exposes each group named by its label, holding its label text and exactly its own options',
    async run(t) {
      await open(t, 'toppings grouped multiple value=onion');
      const elements = await t.elements();
      const shown = elements.filter((element) => ['listbox', 'option', 'group'].includes(element.role)).map((element) => [element.role, element.name, ...(element.states?.selected === true ? ['selected'] : [])].join(' '));
      t.equal(shown, ['listbox Toppings', 'group Herbs', 'option Basil', 'option Garlic', 'group Vegetables', 'option Mushroom', 'option Onion selected', 'option Pepper'], 'the grouped tree');
      const label = await t.evaluate(`[...document.querySelectorAll('[role="group"]')].map((group) => [group.getAttribute('aria-labelledby'), group.firstElementChild?.textContent])`);
      t.equal(label, [['toppings-grouplabel-herbs', 'Herbs'], ['toppings-grouplabel-vegetables', 'Vegetables']], 'each group named by its own label, its first child');
      t.equal(await t.evaluate(`[...document.querySelectorAll('[data-testid="toppings"] [role="group"]')].map((group) => [document.getElementById(group.getAttribute('aria-labelledby'))?.textContent, [...group.querySelectorAll('[role="option"]')].map((option) => option.textContent.replace('✓', '').trim())])`), [['Herbs', ['Basil', 'Garlic']], ['Vegetables', ['Mushroom', 'Onion', 'Pepper']]], 'the options inside each group');
      t.equal(await t.evaluate(`[...document.querySelectorAll('[data-testid="toppings"] [role="option"]')].filter((option) => !option.closest('[role="group"]')).length`), 0, 'options outside every group');
      t.equal(await t.evaluate(`[...document.querySelectorAll('[data-testid="toppings"] [role="group"], [data-testid="toppings"] [role="none"]')].map((el) => el.getAttribute('role') + (el.getAttribute('role') === 'none' ? ' ' + el.getAttribute('aria-hidden') : ''))`), ['group', 'none true', 'group'], 'the separator between the groups, with the none role and out of the accessibility tree');
      t.equal(await t.findings(), [], 'tree --ax findings with groups');
    },
  },
  {
    name: 'Listbox root is a listbox that is no tab stop of its own, with its orientation, and its options say selected true or false and leave the check out of their names',
    async run(t) {
      await open(t, 'toppings value=basil');
      t.equal([await t.attribute('toppings', 'role'), await t.attribute('toppings', 'tabindex'), await t.attribute('toppings', 'aria-orientation')], ['listbox', '-1', 'vertical'], 'role, tabindex and aria-orientation of the list');
      t.equal([await t.attribute(option('basil'), 'aria-selected'), await t.attribute(option('cheese'), 'aria-selected')], ['true', 'false'], 'aria-selected of Basil and Cheese');
      t.equal(await t.one('option', 'Basil', { exact: true }), option('basil'), 'the option named exactly Basil, with its check showing');
      t.equal(await t.attribute('toppings-check-basil', 'aria-hidden'), 'true', 'the check hidden from the accessibility tree');
      t.equal(await t.attribute(option('olive'), 'aria-disabled'), 'true', 'aria-disabled on Olive');
      await t.tap('toppings-back');
      await open(t, 'toppings orientation=horizontal');
      t.equal(await t.attribute('toppings', 'aria-orientation'), 'horizontal', 'aria-orientation of a horizontal list');
    },
  },
  {
    name: 'Listbox gives its one tab stop to the selected option, the first enabled one with nothing selected, and none in a disabled list',
    async run(t) {
      const stops = () => t.evaluate(`[...document.querySelectorAll('[data-testid="toppings"] [role="option"]')].map((el) => el.getAttribute('tabindex'))`);
      await open(t, 'toppings value=cheese');
      t.equal(await stops(), ['-1', '0', '-1', '-1', '-1', '-1', '-1', '-1'], 'the tabindex of each option with Cheese selected');
      await t.tap('toppings-back');
      await open(t, 'toppings');
      t.equal(await stops(), ['0', '-1', '-1', '-1', '-1', '-1', '-1', '-1'], 'the tabindex of each option with nothing selected');
      await t.tap('toppings-back');
      await open(t, 'toppings value=olive');
      t.equal(await stops(), ['0', '-1', '-1', '-1', '-1', '-1', '-1', '-1'], 'the tabindex of each option with the disabled Olive selected');
      await t.tap('toppings-back');
      await open(t, 'toppings disabled value=cheese');
      t.equal(await stops(), ['-1', '-1', '-1', '-1', '-1', '-1', '-1', '-1'], 'the tabindex of each option of a disabled list');
      t.equal([await t.attribute('toppings', 'aria-disabled'), await t.attribute('toppings', 'tabindex')], ['true', '-1'], 'aria-disabled and tabindex of a disabled list');
    },
  },
  {
    name: 'Listbox Tab from Before lands on the first option when nothing is selected',
    async run(t) {
      await open(t, 'toppings');
      await tabIn(t);
      await focused(t, option('basil'), 'focus after Tab from Before');
    },
  },
  {
    name: 'Listbox Tab from Before lands on the selected option',
    async run(t) {
      await open(t, 'toppings value=onion');
      await tabIn(t);
      await focused(t, option('onion'), 'focus after Tab from Before');
    },
  },
  {
    name: 'Listbox Tab from Before lands on the first selected option in list order with multiple',
    async run(t) {
      await open(t, 'toppings multiple value=pepper,garlic');
      await tabIn(t);
      await focused(t, option('garlic'), 'focus after Tab from Before');
    },
  },
  {
    name: 'Listbox is one tab stop: Tab leaves it from any option',
    async run(t) {
      await open(t, 'toppings');
      await tabIn(t);
      await t.keyAtFocus('ArrowDown');
      await focused(t, option('cheese'), 'focus after ArrowDown');
      await t.keyAtFocus('Tab');
      await focused(t, 'toppings-after', 'focus after Tab from Cheese');
    },
  },
  {
    name: 'Listbox Shift+Tab back into the list returns to the option focused last',
    async run(t) {
      await open(t, 'toppings activation=manual');
      await tabIn(t);
      await t.keyAtFocus('End');
      await focused(t, option('tomato'), 'focus after End');
      await t.keyAtFocus('Tab');
      await t.keyAtFocus('Shift+Tab');
      await focused(t, option('tomato'), 'focus after Tab and Shift+Tab');
    },
  },
  {
    name: 'Listbox press focuses the option',
    async run(t) {
      await open(t, 'toppings');
      await t.tap(option('garlic'));
      await focused(t, option('garlic'), 'focus after a press on Garlic');
    },
  },
  {
    name: 'Listbox arrow keys skip a disabled option',
    async run(t) {
      await open(t, 'toppings value=mushroom activation=manual');
      await t.focus(option('mushroom'));
      await t.keyAtFocus('ArrowDown');
      await focused(t, option('onion'), 'focus after ArrowDown from Mushroom');
      t.equal(await t.attribute(option('olive'), 'aria-disabled'), 'true', 'aria-disabled on Olive');
      await t.keyAtFocus('ArrowUp');
      await focused(t, option('mushroom'), 'focus after ArrowUp from Onion');
    },
  },
  {
    name: 'Listbox ignores a press on a disabled option',
    async run(t) {
      await open(t, 'toppings value=mushroom');
      await t.mouseClickOn(option('olive'));
      await expectSelected(t, ['Mushroom'], 'the selection after a press on Olive');
      t.equal(await t.statusText('Asks'), '0', 'the changes the list reported');
    },
  },
  {
    name: 'Listbox arrow keys from a pressed disabled option move to the enabled options around it, with no findings while it has focus',
    async run(t) {
      await open(t, 'toppings activation=manual');
      await t.mouseClickOn(option('olive'));
      await focused(t, option('olive'), 'focus after a press on Olive');
      t.equal(await t.findings(), [], 'tree --ax findings with focus on Olive');
      await t.keyAtFocus('ArrowDown');
      await focused(t, option('onion'), 'focus after ArrowDown from Olive');
      await t.mouseClickOn(option('olive'));
      await t.keyAtFocus('ArrowUp');
      await focused(t, option('mushroom'), 'focus after ArrowUp from Olive');
    },
  },
  {
    name: 'Listbox Tab lands on the first enabled option when the selected one is disabled',
    async run(t) {
      await open(t, 'toppings value=olive');
      await tabIn(t);
      await focused(t, option('basil'), 'focus after Tab from Before');
      await expectSelected(t, ['Olive'], 'the selection');
    },
  },
  {
    name: 'Listbox single: arrow keys move focus and the selection follows, reporting each value',
    async run(t) {
      await open(t, 'toppings');
      await tabIn(t);
      await t.keyAtFocus('ArrowDown');
      await focused(t, option('cheese'), 'focus after ArrowDown');
      await expectSelected(t, ['Cheese'], 'the selection after ArrowDown');
      await t.keyAtFocus('ArrowUp');
      await expectSelected(t, ['Basil'], 'the selection after ArrowUp');
      t.equal(await t.lastAction(), 'value:basil', 'the last action');
    },
  },
  {
    name: 'Listbox single: Home and End move to the first and last option and select them',
    async run(t) {
      await open(t, 'toppings');
      await tabIn(t);
      await t.keyAtFocus('End');
      await focused(t, option('tomato'), 'focus after End');
      await expectSelected(t, ['Tomato'], 'the selection after End');
      await t.keyAtFocus('Home');
      await focused(t, option('basil'), 'focus after Home');
      await expectSelected(t, ['Basil'], 'the selection after Home');
    },
  },
  {
    name: 'Listbox arrow keys wrap from the last option to the first',
    async run(t) {
      await open(t, 'toppings value=tomato');
      await t.focus(option('tomato'));
      await t.keyAtFocus('ArrowDown');
      await focused(t, option('basil'), 'focus after ArrowDown from Tomato');
    },
  },
  {
    name: 'Listbox with loop off stops arrow keys at the ends',
    async run(t) {
      await open(t, 'toppings value=tomato loop=false');
      await t.focus(option('tomato'));
      await t.keyAtFocus('ArrowDown');
      await focused(t, option('tomato'), 'focus after ArrowDown from Tomato');
    },
  },
  {
    name: 'Listbox PageDown and PageUp move ten enabled options and stop at the ends where the arrows wrap',
    async run(t) {
      await open(t, 'toppings long activation=manual');
      await tabIn(t);
      await t.keyAtFocus('PageDown');
      await focused(t, option('topping-11'), 'focus after PageDown from Topping 1');
      await t.keyAtFocus('End');
      await t.keyAtFocus('PageUp');
      await focused(t, option('topping-290'), 'focus after PageUp from Topping 300');
      await t.tap('toppings-back');
      await open(t, 'toppings value=onion');
      await t.focus(option('onion'));
      await t.keyAtFocus('PageDown');
      await focused(t, option('tomato'), 'focus after PageDown near the end of a short list');
      await expectSelected(t, ['Tomato'], 'the selection after PageDown');
      await t.keyAtFocus('PageDown');
      await focused(t, option('tomato'), 'focus after PageDown at the end');
      await t.keyAtFocus('PageUp');
      await focused(t, option('basil'), 'focus after PageUp from the end of a short list');
    },
  },
  {
    name: 'Listbox single: a press selects the option and reports it',
    async run(t) {
      await open(t, 'toppings');
      await t.tap(option('pepper'));
      await expectSelected(t, ['Pepper'], 'the selection after a press on Pepper');
      t.equal(await t.lastAction(), 'value:pepper', 'the last action');
    },
  },
  {
    name: 'Listbox single: pressing the selected option keeps it selected and reports nothing',
    async run(t) {
      await open(t, 'toppings value=pepper');
      await t.tap(option('pepper'));
      await expectSelected(t, ['Pepper'], 'the selection after a press on Pepper');
      t.equal(await t.statusText('Asks'), '0', 'the changes the list reported');
    },
  },
  {
    name: 'Listbox with deselectable unselects the selected option on a press',
    async run(t) {
      await open(t, 'toppings value=pepper deselectable');
      await t.tap(option('pepper'));
      await expectSelected(t, [], 'the selection after a press on Pepper');
      t.equal(await t.lastAction(), 'value:', 'the last action');
    },
  },
  {
    name: 'Listbox single with manual activation: arrows only move focus, and Space or Enter selects',
    async run(t) {
      await open(t, 'toppings activation=manual');
      await tabIn(t);
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('ArrowDown');
      await focused(t, option('garlic'), 'focus after two ArrowDowns');
      await expectSelected(t, [], 'the selection after two ArrowDowns');
      await t.keyAtFocus(' ');
      await expectSelected(t, ['Garlic'], 'the selection after Space');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Enter');
      await expectSelected(t, ['Mushroom'], 'the selection after ArrowDown and Enter');
    },
  },
  {
    name: 'Listbox typing moves focus to the next enabled option that starts with it, and selects it',
    async run(t) {
      await open(t, 'toppings');
      await tabIn(t);
      await t.keyAtFocus('o');
      await focused(t, option('onion'), 'focus after typing o past the disabled Olive');
      await expectSelected(t, ['Onion'], 'the selection after typing o');
    },
  },
  {
    name: 'Listbox typing several letters finds the option that starts with them',
    async run(t) {
      await open(t, 'toppings activation=manual');
      await tabIn(t);
      await t.keyAtFocus('g');
      await t.keyAtFocus('a');
      await focused(t, option('garlic'), 'focus after typing ga');
      await expectSelected(t, [], 'the selection after typing ga');
    },
  },
  {
    name: 'Listbox Escape leaves the selection alone and reaches a dialog around the list unhandled',
    async run(t) {
      await open(t, 'toppings value=cheese');
      await t.evaluate(`(() => { window.__heard = { escape: false, prevented: false }; document.addEventListener('keydown', (event) => { if (event.key !== 'Escape') return; window.__heard.escape = true; window.__heard.prevented = event.defaultPrevented; }); })()`);
      await t.focus(option('cheese'));
      await t.keyAtFocus('Escape');
      await expectSelected(t, ['Cheese'], 'the selection after Escape');
      t.equal(await t.evaluate('window.__heard'), { escape: true, prevented: false }, 'what the page heard of Escape');
      await t.tap('toppings-back');
      await open(t, 'toppings multiple value=basil,onion');
      await t.focus(option('basil'));
      await t.keyAtFocus('Escape');
      await expectSelected(t, ['Basil', 'Onion'], 'the selection of a multiple list after Escape');
    },
  },
  {
    name: 'Listbox multiple: presses and Space toggle options, reporting them in the order chosen',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.tap(option('cheese'));
      await t.tap(option('onion'));
      await expectSelected(t, ['Cheese', 'Onion'], 'the selection after presses on Cheese and Onion');
      await t.tap(option('cheese'));
      await expectSelected(t, ['Onion'], 'the selection after a second press on Cheese');
      await t.keyAtFocus('ArrowDown');
      await focused(t, option('garlic'), 'focus after ArrowDown from Cheese');
      await t.keyAtFocus(' ');
      await expectSelected(t, ['Garlic', 'Onion'], 'the selection after Space on Garlic');
      t.equal(await t.lastAction(), 'value:onion,garlic', 'the last action');
    },
  },
  {
    name: 'Listbox multiple: arrow keys move focus without changing the selection',
    async run(t) {
      await open(t, 'toppings multiple value=basil');
      await t.focus(option('basil'));
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('ArrowDown');
      await focused(t, option('garlic'), 'focus after two ArrowDowns');
      await expectSelected(t, ['Basil'], 'the selection after two ArrowDowns');
    },
  },
  {
    name: 'Listbox multiple: Shift with a press selects the range from the last option chosen',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.tap(option('cheese'));
      await t.tapWith(option('mushroom'), 'Shift');
      await expectSelected(t, ['Cheese', 'Garlic', 'Mushroom'], 'the selection after Shift and a press on Mushroom');
    },
  },
  {
    name: 'Listbox multiple: Shift with an arrow passes over a disabled option',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.tap(option('mushroom'));
      await t.keyAtFocus('Shift+ArrowDown');
      await focused(t, option('onion'), 'focus after Shift+ArrowDown from Mushroom');
      await expectSelected(t, ['Mushroom', 'Onion'], 'the selection after Shift+ArrowDown');
    },
  },
  {
    name: 'Listbox multiple: a Shift range skips disabled options',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.tap(option('mushroom'));
      await t.tapWith(option('pepper'), 'Shift');
      await expectSelected(t, ['Mushroom', 'Onion', 'Pepper'], 'the selection after Shift and a press on Pepper');
    },
  },
  {
    name: 'Listbox multiple: a second Shift press changes the range, keeping what was selected before it',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.tap(option('tomato'));
      await t.tap(option('basil'));
      await t.tapWith(option('mushroom'), 'Shift');
      await expectSelected(t, ['Basil', 'Cheese', 'Garlic', 'Mushroom', 'Tomato'], 'the selection after Shift and a press on Mushroom');
      await t.tapWith(option('cheese'), 'Shift');
      await expectSelected(t, ['Basil', 'Cheese', 'Tomato'], 'the selection after Shift and a press on Cheese');
    },
  },
  {
    name: 'Listbox multiple: Shift with an arrow key moves focus and extends the selection',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.tap(option('cheese'));
      await t.keyAtFocus('Shift+ArrowDown');
      await t.keyAtFocus('Shift+ArrowDown');
      await focused(t, option('mushroom'), 'focus after two Shift+ArrowDowns');
      await expectSelected(t, ['Cheese', 'Garlic', 'Mushroom'], 'the selection after two Shift+ArrowDowns');
      await t.keyAtFocus('Shift+ArrowUp');
      await expectSelected(t, ['Cheese', 'Garlic'], 'the selection after Shift+ArrowUp');
    },
  },
  {
    name: 'Listbox multiple: Shift with Space selects from the last option chosen to the focused one',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.tap(option('basil'));
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('Shift+ ');
      await expectSelected(t, ['Basil', 'Cheese', 'Garlic'], 'the selection after Shift+Space on Garlic');
    },
  },
  {
    name: 'Listbox multiple: Control+Shift+End selects from the focused option to the last',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.tap(option('onion'));
      await t.keyAtFocus('Control+Shift+End');
      await focused(t, option('tomato'), 'focus after Control+Shift+End');
      await expectSelected(t, ['Onion', 'Pepper', 'Tomato'], 'the selection after Control+Shift+End');
    },
  },
  {
    name: 'Listbox multiple: Control+Shift+Home selects from the focused option to the first',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.tap(option('garlic'));
      await t.keyAtFocus('Control+Shift+Home');
      await focused(t, option('basil'), 'focus after Control+Shift+Home');
      await expectSelected(t, ['Basil', 'Cheese', 'Garlic'], 'the selection after Control+Shift+Home');
    },
  },
  {
    name: 'Listbox multiple: Control+A selects every enabled option, and again unselects them',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.tap(option('basil'));
      await t.keyAtFocus('Control+a');
      await expectSelected(t, ALL, 'the selection after Control+A');
      await t.keyAtFocus('Control+a');
      await expectSelected(t, [], 'the selection after a second Control+A');
    },
  },
  {
    name: 'Listbox single ignores Control+A',
    async run(t) {
      await open(t, 'toppings value=basil');
      await t.focus(option('basil'));
      await t.keyAtFocus('Control+a');
      await expectSelected(t, ['Basil'], 'the selection after Control+A');
      t.equal(await t.statusText('Asks'), '0', 'the changes the list reported');
    },
  },
  {
    name: 'Listbox multiple: typing moves focus without selecting',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.focus(option('basil'));
      await t.keyAtFocus('p');
      await focused(t, option('pepper'), 'focus after typing p');
      await expectSelected(t, [], 'the selection after typing p');
    },
  },
  {
    name: 'Listbox multiple automatic: a press replaces the selection',
    async run(t) {
      await open(t, 'toppings multiple activation=automatic');
      await t.tap(option('cheese'));
      await t.tap(option('onion'));
      await expectSelected(t, ['Onion'], 'the selection after presses on Cheese and Onion');
    },
  },
  {
    name: 'Listbox multiple automatic: Control with a press adds an option, and removes it again',
    async run(t) {
      await open(t, 'toppings multiple activation=automatic');
      await t.tap(option('cheese'));
      await t.tapWith(option('onion'), 'Control');
      await expectSelected(t, ['Cheese', 'Onion'], 'the selection after Control and a press on Onion');
      await t.tapWith(option('cheese'), 'Control');
      await expectSelected(t, ['Onion'], 'the selection after Control and a press on Cheese');
    },
  },
  {
    name: 'Listbox multiple automatic: Shift with a press replaces the selection with a range',
    async run(t) {
      await open(t, 'toppings multiple activation=automatic');
      await t.tapWith(option('tomato'), 'Control');
      await t.tapWith(option('basil'), 'Control');
      await t.tapWith(option('garlic'), 'Shift');
      await expectSelected(t, ['Basil', 'Cheese', 'Garlic'], 'the selection after Shift and a press on Garlic');
    },
  },
  {
    name: 'Listbox multiple automatic: arrow keys select the option they move to',
    async run(t) {
      await open(t, 'toppings multiple activation=automatic');
      await t.tap(option('cheese'));
      await t.keyAtFocus('ArrowDown');
      await expectSelected(t, ['Garlic'], 'the selection after ArrowDown');
    },
  },
  {
    name: 'Listbox multiple automatic: Control with an arrow moves focus only, and with Space toggles',
    async run(t) {
      await open(t, 'toppings multiple activation=automatic');
      await t.tap(option('cheese'));
      await t.keyAtFocus('Control+ArrowDown');
      await t.keyAtFocus('Control+ArrowDown');
      await focused(t, option('mushroom'), 'focus after two Control+ArrowDowns');
      await expectSelected(t, ['Cheese'], 'the selection after two Control+ArrowDowns');
      await t.keyAtFocus('Control+ ');
      await expectSelected(t, ['Cheese', 'Mushroom'], 'the selection after Control+Space');
    },
  },
  {
    name: 'Listbox multiple automatic: Shift with an arrow key extends the selection',
    async run(t) {
      await open(t, 'toppings multiple activation=automatic');
      await t.tap(option('onion'));
      await t.keyAtFocus('Shift+ArrowDown');
      await expectSelected(t, ['Onion', 'Pepper'], 'the selection after Shift+ArrowDown');
    },
  },
  {
    name: 'Listbox multiple: a press with no pointer behind it, as a screen reader\'s, toggles whatever the activation, in the order chosen',
    async run(t) {
      for (const config of ['toppings multiple activation=automatic', 'toppings multiple']) {
        await open(t, config);
        await scriptClick(t, option('onion'));
        await scriptClick(t, option('basil'));
        t.equal(await t.lastAction(), 'value:onion,basil', `the last action after clicks on Onion and Basil, ${config}`);
        await scriptClick(t, option('onion'));
        t.equal(await t.lastAction(), 'value:basil', `the last action after a second click on Onion, ${config}`);
        await t.tap('toppings-back');
      }
    },
  },
  {
    name: 'Listbox horizontal: Left and Right move between options, and Up and Down do not',
    async run(t) {
      await open(t, 'toppings orientation=horizontal');
      t.equal(await t.attribute('toppings', 'aria-orientation'), 'horizontal', 'aria-orientation');
      await t.focus(option('basil'));
      await t.keyAtFocus('ArrowRight');
      await focused(t, option('cheese'), 'focus after ArrowRight');
      await t.keyAtFocus('ArrowDown');
      await focused(t, option('cheese'), 'focus after ArrowDown');
      await t.keyAtFocus('ArrowLeft');
      await focused(t, option('basil'), 'focus after ArrowLeft');
    },
  },
  {
    name: 'Listbox horizontal right to left: Left moves to the next option and selects it, and Right moves back',
    async run(t) {
      await open(t, 'toppings dir=rtl orientation=horizontal');
      const [basil, cheese] = await t.evaluate(`['basil', 'cheese'].map((value) => document.querySelector('[data-testid="toppings-option-' + value + '"]').getBoundingClientRect().left)`);
      t.equal(cheese < basil, true, 'Cheese laid out to the left of Basil');
      await t.focus(option('basil'));
      await t.keyAtFocus('ArrowLeft');
      await focused(t, option('cheese'), 'focus after ArrowLeft');
      await expectSelected(t, ['Cheese'], 'the selection after ArrowLeft');
      await t.keyAtFocus('ArrowRight');
      await focused(t, option('basil'), 'focus after ArrowRight');
    },
  },
  {
    name: 'Listbox vertical right to left keeps Up and Down, and Left does nothing',
    async run(t) {
      await open(t, 'toppings dir=rtl');
      await t.focus(option('basil'));
      await t.keyAtFocus('ArrowDown');
      await focused(t, option('cheese'), 'focus after ArrowDown');
      await t.keyAtFocus('ArrowLeft');
      await focused(t, option('cheese'), 'focus after ArrowLeft');
    },
  },
  {
    name: 'Listbox horizontal right to left: Shift with Left extends the range',
    async run(t) {
      await open(t, 'toppings dir=rtl orientation=horizontal multiple');
      await t.tap(option('basil'));
      await t.keyAtFocus('Shift+ArrowLeft');
      await expectSelected(t, ['Basil', 'Cheese'], 'the selection after Shift+ArrowLeft');
    },
  },
  {
    name: 'Listbox with groups: arrow keys move across groups, skipping their labels',
    async run(t) {
      await open(t, 'toppings grouped');
      await t.focus(option('garlic'));
      await t.keyAtFocus('ArrowDown');
      await focused(t, option('mushroom'), 'focus after ArrowDown from Garlic');
      await expectSelected(t, ['Mushroom'], 'the selection after ArrowDown');
    },
  },
  {
    name: 'Listbox with groups: a Shift range crosses groups',
    async run(t) {
      await open(t, 'toppings grouped multiple');
      await t.tap(option('garlic'));
      await t.tapWith(option('onion'), 'Shift');
      await expectSelected(t, ['Garlic', 'Mushroom', 'Onion'], 'the selection after Shift and a press on Onion');
    },
  },
  {
    name: 'Listbox disabled marks every option disabled, cannot be focused by Tab, keeps focus where it was on a press on an option and changes nothing on a press on any of its parts or a key',
    async run(t) {
      await open(t, 'toppings disabled value=cheese');
      t.equal(await t.attribute('toppings', 'aria-disabled'), 'true', 'aria-disabled on the list');
      await tabIn(t);
      await focused(t, 'toppings-after', 'focus after Tab from Before');
      t.equal(await t.evaluate(`[...document.querySelectorAll('[data-testid="toppings"] [role="option"]')].map((el) => el.getAttribute('aria-disabled'))`), Array(8).fill('true'), 'aria-disabled on every option of a disabled list');
      await t.focus('toppings-before');
      await t.mouseClickOn(option('basil'));
      await focused(t, 'toppings-before', 'focus after a press on Basil from Before');
      await t.mouseClickOn('toppings');
      for (const value of ['basil', 'cheese', 'garlic', 'mushroom', 'olive', 'onion', 'pepper', 'tomato']) await t.mouseClickOn(option(value));
      await expectSelected(t, ['Cheese'], 'the selection after a press on the list and on every option');
      await t.keyAtFocus('ArrowDown');
      await expectSelected(t, ['Cheese'], 'the selection after ArrowDown');
      t.equal(await t.statusText('Asks'), '0', 'the changes the list reported');
    },
  },
  {
    name: 'Listbox disabled with virtual focus takes no highlight from a mouse press on its empty space or the pointer over an option',
    async run(t) {
      await open(t, 'toppings disabled virtual-focus');
      await t.focus('toppings-before');
      const box = await t.boxOf('toppings');
      await t.mouseAt(box.x + box.width / 2, box.y + box.height - 2);
      t.equal(await t.attribute('toppings', 'aria-activedescendant'), null, 'aria-activedescendant after a mouse press on the empty space of the list');
      await t.hover(option('garlic'));
      await t.hover(option('onion'));
      t.equal([await t.attribute('toppings', 'aria-activedescendant'), await t.statusText('Asks')], [null, '0'], 'aria-activedescendant and the changes reported after the pointer moves over Garlic and Onion');
    },
  },
  {
    name: 'Listbox whose caller refuses a change keeps the selection, and takes the next change',
    async run(t) {
      await open(t, 'toppings cancel value=cheese');
      await t.tap(option('basil'));
      await expectSelected(t, ['Cheese'], 'the selection after a refused press on Basil');
      t.equal(await t.statusText('Asks'), '1', 'the changes the list reported');
    },
  },
  {
    name: 'Listbox shows the value its caller holds through a Shift range',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.tap(option('basil'));
      await t.tapWith(option('pepper'), 'Shift');
      await expectSelected(t, ['Basil', 'Cheese', 'Garlic', 'Mushroom', 'Onion', 'Pepper'], 'the selection after Shift and a press on Pepper');
    },
  },
  {
    name: 'Listbox follows its caller selecting every enabled option with listboxSelectAll, and clearing',
    async run(t) {
      await open(t, 'toppings multiple value=basil');
      await t.tap('toppings-select-all');
      await expectSelected(t, ALL, 'the selection after Select all');
      t.equal(await t.lastAction(), 'value:basil,cheese,garlic,mushroom,onion,pepper,tomato', 'the value listboxSelectAll gave');
      await t.tap('toppings-clear');
      await expectSelected(t, [], 'the selection after Clear');
      await t.tap('toppings-back');
      await open(t, 'toppings multiple value=tomato,olive,basil,extra,onion');
      await t.tap('toppings-select-all');
      t.equal(await t.lastAction(), 'value:tomato,olive,basil,extra,onion,cheese,garlic,mushroom,pepper', 'the value listboxSelectAll gave over five held values, one of them disabled and one no option has, adding the missing enabled options in list order');
    },
  },
  {
    name: 'Listbox keys pressed with no waits between them all land',
    async run(t) {
      await open(t, 'toppings multiple');
      await tabIn(t);
      await t.burst([['rawKeyDown', 'ArrowDown'], ['keyUp', 'ArrowDown'], ['keyDown', ' '], ['keyUp', ' '], ['rawKeyDown', 'Shift', 8], ['rawKeyDown', 'ArrowDown', 8], ['keyUp', 'ArrowDown', 8], ['rawKeyDown', 'ArrowDown', 8], ['keyUp', 'ArrowDown', 8], ['keyUp', 'Shift']]);
      await expectSelected(t, ['Cheese', 'Garlic', 'Mushroom'], 'the selection after the keys');
      await focused(t, option('mushroom'), 'focus after the keys');
    },
  },
  {
    name: 'Listbox multiple: a Shift press after the selection was cleared starts a new range there',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.tap(option('basil'));
      await t.keyAtFocus('Control+a');
      await t.keyAtFocus('Control+a');
      await expectSelected(t, [], 'the selection after Control+A twice');
      await t.tapWith(option('garlic'), 'Shift');
      await expectSelected(t, ['Garlic'], 'the selection after Shift and a press on Garlic');
    },
  },
  {
    name: 'Listbox multiple: Shift with an arrow never wraps past the end',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.tap(option('pepper'));
      await t.keyAtFocus('Shift+ArrowDown');
      await t.keyAtFocus('Shift+ArrowDown');
      await focused(t, option('tomato'), 'focus after two Shift+ArrowDowns');
      await expectSelected(t, ['Pepper', 'Tomato'], 'the selection after two Shift+ArrowDowns');
    },
  },
  {
    name: 'Listbox multiple: a Shift press selects no text on the page and focuses the option',
    async run(t) {
      await open(t, 'toppings multiple');
      await t.tap(option('basil'));
      await t.tapWith(option('onion'), 'Shift');
      t.equal(await t.selection(), '', 'the page\'s selected text');
      await focused(t, option('onion'), 'focus after Shift and a press on Onion');
    },
  },
  {
    name: 'Listbox arrow keys scroll the focused option into view inside a long list',
    async run(t) {
      await open(t, 'toppings long activation=manual');
      await tabIn(t);
      for (let press = 0; press < 20; press += 1) await t.keyAtFocus('ArrowDown');
      await focused(t, option('topping-21'), 'focus after 20 ArrowDowns');
      t.equal(await inListView(t, option('topping-21')), true, 'Topping 21 inside the list\'s view');
      await t.keyAtFocus('End');
      for (let press = 0; press < 30; press += 1) await t.keyAtFocus('ArrowUp');
      await focused(t, option('topping-270'), 'focus after End and 30 ArrowUps');
      t.equal(await inListView(t, option('topping-270')), true, 'Topping 270 inside the list\'s view');
    },
  },
  {
    name: 'Listbox multiple: Control+A selects all 300 options of a long list, Shift+End extends a range over them, and Control+A again clears them',
    async run(t) {
      await open(t, 'toppings long multiple');
      await t.tap(option('topping-1'));
      await t.keyAtFocus('Control+a');
      t.equal(await t.count('[data-testid="toppings"] [role="option"][aria-selected="true"]'), 300, 'the selected options after Control+A');
      await t.keyAtFocus('Control+a');
      t.equal(await t.count('[data-testid="toppings"] [role="option"][aria-selected="true"]'), 0, 'the selected options after a second Control+A');
      await t.tap(option('topping-1'));
      await t.keyAtFocus('Shift+End');
      t.equal(await t.count('[data-testid="toppings"] [role="option"][aria-selected="true"]'), 300, 'the selected options after Shift+End');
      await focused(t, option('topping-300'), 'focus after Shift+End');
      t.equal(await t.ownErrors(), [], 'console errors and page errors');
    },
  },
  {
    name: 'Listbox with spaces in its values keeps New York apart from York and Washington DC apart from Washington, selects all four, and names its options by percent-encoded IDs',
    async run(t) {
      const city = (value) => `toppings-option-${encodeURIComponent(value)}`;
      await open(t, 'toppings cities multiple');
      t.equal(await t.evaluate(`[...document.querySelectorAll('[data-testid="toppings"] [role="option"]')].map((el) => el.id)`), ['toppings-option-New%20York', 'toppings-option-York', 'toppings-option-Washington%20DC', 'toppings-option-Washington'], 'the option IDs');
      await t.tap(city('New York'));
      t.equal(await t.lastAction(), 'value:New York', 'the last action after a press on New York');
      t.equal([await t.attribute(city('New York'), 'aria-selected'), await t.attribute(city('York'), 'aria-selected')], ['true', 'false'], 'aria-selected on New York and York');
      await t.tap('toppings-select-all');
      t.equal(await t.lastAction(), 'value:New York,York,Washington DC,Washington', 'the value Select all gave');
      await t.focus(city('York'));
      await t.keyAtFocus('Control+a');
      t.equal(await t.lastAction(), 'value:', 'the last action after Control+A with all four selected');
      await t.keyAtFocus('Control+a');
      t.equal(await t.lastAction(), 'value:New York,York,Washington DC,Washington', 'the last action after a second Control+A');
      await t.keyAtFocus('Control+a');
      await t.tap(city('Washington DC'));
      t.equal([await t.attribute(city('Washington DC'), 'aria-selected'), await t.attribute(city('Washington'), 'aria-selected')], ['true', 'false'], 'aria-selected on Washington DC and Washington');
      await t.tap('toppings-back');
      await open(t, 'toppings cities virtual-focus');
      await tabIn(t);
      t.equal([await t.attribute('toppings', 'aria-activedescendant'), await pointsAt(t)], ['toppings-option-New%20York', 'New York'], 'the option the list points at after Tab');
      await t.keyAtFocus('ArrowDown');
      t.equal([await t.attribute('toppings', 'aria-activedescendant'), await t.lastAction()], ['toppings-option-York', 'value:York'], 'the option the list points at and the value after ArrowDown');
    },
  },
  {
    name: 'Listbox renders 2000 options with all of them selected, and clears and selects them all, within 5 s each',
    async run(t) {
      const timed = async (what, act, check) => {
        const start = Date.now();
        await act();
        const ms = Date.now() - start;
        t.equal(await check(), true, `${what}, after ${ms} ms`);
        t.equal(ms < 5000, true, `${what} within 5 s, took ${ms} ms`);
      };
      const selectedCount = () => t.count('[data-testid="toppings"] [role="option"][aria-selected="true"]');
      await timed('the first render of 2000 options, all selected', () => open(t, 'toppings huge multiple all'), async () => (await selectedCount()) === 2000 && (await t.count('[data-testid="toppings"] [role="option"][tabindex="0"]')) === 1);
      await t.focus(option('topping-1'));
      await timed('Control+A clearing 2000 options', () => t.keyAtFocus('Control+a'), async () => (await selectedCount()) === 0);
      await timed('Control+A selecting 2000 options', () => t.keyAtFocus('Control+a'), async () => (await selectedCount()) === 2000);
      await timed('Clear by the caller', () => t.tap('toppings-clear'), async () => (await selectedCount()) === 0);
      await timed('Select all by the caller with listboxSelectAll', () => t.tap('toppings-select-all'), async () => (await selectedCount()) === 2000);
      t.equal(await t.ownErrors(), [], 'console errors and page errors');
    },
  },
  {
    name: 'Listbox renders 1000 selected options in 250 labelled groups, each group holding its own four options',
    async run(t) {
      await open(t, 'toppings groups250 multiple all');
      t.equal([await t.count('[data-testid="toppings"] [role="option"]'), await t.count('[data-testid="toppings"] [role="option"][aria-selected="true"]'), await t.count('[data-testid="toppings"] [role="option"][tabindex="0"]')], [1000, 1000, 1], 'the options, the selected options and the tab stops');
      const groups = await t.evaluate(`[...document.querySelectorAll('[data-testid="toppings"] [role="group"]')].map((group) => [document.getElementById(group.getAttribute('aria-labelledby'))?.textContent, group.querySelectorAll('[role="option"]').length])`);
      t.equal(groups.length, 250, 'the groups');
      t.equal(groups.filter(([name, count], i) => name !== `Group ${i + 1}` || count !== 4), [], 'groups not named by their own label or not holding four options');
      t.equal(await t.ownErrors(), [], 'console errors, page errors and refused actions');
    },
  },
  {
    name: 'Listbox multiple: Control+A clears the 2000 options it shows and keeps 2000 values no option shows, and again selects the 2000',
    async run(t) {
      await open(t, 'toppings huge multiple retained');
      t.equal(await t.text('toppings-count'), '4000', 'the values before Control+A');
      await t.focus(option('topping-1'));
      await t.keyAtFocus('Control+a');
      t.equal([await t.text('toppings-count'), await t.text('toppings-asks'), await t.count('[data-testid="toppings"] [role="option"][aria-selected="true"]')], ['2000', '1', 0], 'the values, the changes reported and the selected options after Control+A');
      await t.keyAtFocus('Control+a');
      t.equal([await t.text('toppings-count'), await t.count('[data-testid="toppings"] [role="option"][aria-selected="true"]')], ['4000', 2000], 'the values and the selected options after a second Control+A');
      t.equal(await t.ownErrors(), [], 'console errors, page errors and refused actions');
    },
  },
  {
    name: 'Listbox with virtual focus points at nothing once its caller removes the highlighted option, and Enter acts on the new Tab stop',
    async run(t) {
      await open(t, 'toppings virtual-focus multiple');
      await tabIn(t);
      await t.keyAtFocus('ArrowDown');
      t.equal(await pointsAt(t), 'Cheese', 'the option the list points at after ArrowDown');
      await scriptClick(t, 'toppings-without-cheese');
      await focused(t, 'toppings', 'focus after the caller removed Cheese');
      t.equal(await t.attribute('toppings', 'aria-activedescendant'), null, 'aria-activedescendant once Cheese is gone');
      await t.keyAtFocus('Enter');
      t.equal(await t.lastAction(), 'value:basil', 'the last action after Enter');
    },
  },
  {
    name: 'Listbox with virtual focus scrolls only the list to its last option on End, leaving the scrolling page around it where it was',
    async run(t) {
      await open(t, 'toppings long nested virtual-focus activation=manual');
      const offsets = () => t.evaluate(`[document.querySelector('[data-testid="toppings-page"]').scrollTop, document.querySelector('[data-testid="toppings"]').scrollTop]`);
      await t.evaluate(`document.querySelector('[data-testid="toppings"]').focus({ preventScroll: true })`);
      t.equal([await offsets(), await pointsAt(t)], [[0, 0], 'Topping 1'], 'the page and list offsets and the highlight with focus on the list');
      await t.keyAtPage('Escape');
      t.equal(await offsets(), [0, 0], 'the page and list offsets after Escape');
      await t.keyAtPage('End');
      t.equal([await t.focusedId(), await pointsAt(t)], ['toppings', 'Topping 300'], 'focus and the highlight after End');
      const [page, list] = await offsets();
      t.equal([page, list > 0, await inListView(t, option('topping-300'))], [0, true, true], `the page offset, a scrolled list and Topping 300 inside the list's view after End (list offset ${list})`);
    },
  },
  {
    name: 'Listbox keeps one tab stop as its caller removes every option and brings them back reversed',
    async run(t) {
      await open(t, 'toppings');
      await t.tap('toppings-without-any');
      t.equal(await t.count('[data-testid="toppings"] [role="option"]'), 0, 'the options once every one left');
      await t.tap('toppings-reversed');
      t.equal(await t.evaluate(`document.querySelector('[data-testid="toppings"] [role="option"]').textContent`), 'Tomato', 'the first option once they came back reversed');
      t.equal(await t.count('[data-testid="toppings"] [role="option"][tabindex="0"]'), 1, 'the options in the tab order');
    },
  },
  {
    name: 'Listbox press on the list\'s padding gives focus to the option that holds the tab stop',
    async run(t) {
      await open(t, 'toppings value=onion');
      const box = await t.boxOf('toppings');
      await t.mouseClickAt(box.x + box.width / 2, box.y + 2);
      await focused(t, option('onion'), 'focus after a press on the list\'s top padding');
    },
  },
  {
    name: 'Listbox multiple automatic: touch taps toggle where clicks replace',
    async run(t) {
      await open(t, 'toppings multiple activation=automatic');
      await t.touchTap(option('basil'));
      await t.touchTap(option('onion'));
      await expectSelected(t, ['Basil', 'Onion'], 'the selection after taps on Basil and Onion');
      await t.touchTap(option('basil'));
      await expectSelected(t, ['Onion'], 'the selection after a second tap on Basil');
    },
  },
  {
    name: 'Listbox with virtual focus is the tab stop and keeps focus while keys move the highlight it points at, skipping a disabled option',
    async run(t) {
      await open(t, 'toppings virtual-focus value=mushroom activation=manual loop=false');
      t.equal([await t.attribute('toppings', 'tabindex'), await t.attribute(option('basil'), 'tabindex')], ['0', '-1'], 'the tabindex of the list and of Basil');
      await tabIn(t);
      await focused(t, 'toppings', 'focus after Tab from Before');
      t.equal(await pointsAt(t), 'Mushroom', 'the option the list points at');
      await t.keyAtFocus('ArrowDown');
      t.equal(await pointsAt(t), 'Onion', 'the option the list points at after ArrowDown');
      await t.keyAtFocus('End');
      t.equal(await pointsAt(t), 'Tomato', 'the option the list points at after End');
      await t.keyAtFocus('Home');
      t.equal(await pointsAt(t), 'Basil', 'the option the list points at after Home');
      await t.keyAtFocus('g');
      t.equal(await pointsAt(t), 'Garlic', 'the option the list points at after typing g');
      await focused(t, 'toppings', 'focus after the keys');
      await t.keyAtFocus('Enter');
      await expectSelected(t, ['Garlic'], 'the selection after Enter');
      await t.focus('toppings-after');
      t.equal(await t.attribute('toppings', 'aria-activedescendant'), null, 'aria-activedescendant once focus left the list');
    },
  },
  {
    name: 'Listbox with virtual focus chooses a pressed option and keeps focus on the list',
    async run(t) {
      await open(t, 'toppings virtual-focus');
      await t.tap(option('garlic'));
      await expectSelected(t, ['Garlic'], 'the selection after a press on Garlic');
      await focused(t, 'toppings', 'focus after a press on Garlic');
      t.equal(await pointsAt(t), 'Garlic', 'the option the list points at');
    },
  },
  {
    name: 'Listbox with virtual focus moves its highlight with the pointer, but not onto a disabled option',
    async run(t) {
      await open(t, 'toppings virtual-focus activation=manual value=mushroom');
      await tabIn(t);
      t.equal(await pointsAt(t), 'Mushroom', 'the option the list points at');
      await t.hover(option('olive'));
      t.equal(await pointsAt(t), 'Mushroom', 'the option the list points at with the pointer over Olive');
      await t.hover(option('pepper'));
      t.equal(await pointsAt(t), 'Pepper', 'the option the list points at with the pointer over Pepper');
      await t.keyAtFocus('Enter');
      await expectSelected(t, ['Pepper'], 'the selection after Enter');
      await focused(t, 'toppings', 'focus after Enter');
    },
  },
  {
    name: 'Listbox without virtual focus moves focus onto its options and points at none',
    async run(t) {
      await open(t, 'toppings value=basil activation=manual');
      t.equal(await t.attribute('toppings', 'tabindex'), '-1', 'the tabindex of the list');
      await t.focus(option('basil'));
      await t.keyAtFocus('ArrowDown');
      await focused(t, option('cheese'), 'focus after ArrowDown');
      t.equal(await t.attribute('toppings', 'aria-activedescendant'), null, 'aria-activedescendant');
    },
  },
  {
    name: 'Listbox kitchen-sink cards each take a press on their second option, unless disabled or refusing, and Home moves focus to their first',
    async run(t) {
      await t.tap('page-kitchen-sink');
      const cards = await t.evaluate(`[...document.querySelectorAll('[data-testid^="card-"]')].map((card) => card.dataset.testid.slice(5))`);
      t.equal(cards.length, 14, 'the cards');
      for (const card of cards) {
        const list = `ks-${card}`;
        t.equal([await t.attribute(list, 'role'), await t.attribute(list, 'aria-label')], ['listbox', 'Toppings'], `the role and name of the ${card} list`);
        const second = await t.evaluate(`document.querySelectorAll('[data-testid="${list}"] [role="option"]')[1].dataset.testid`);
        const first = await t.evaluate(`document.querySelector('[data-testid="${list}"] [role="option"]').dataset.testid`);
        const before = await t.attribute(second, 'aria-selected');
        const blocked = card === 'disabled' || card === 'cancel';
        await t.tap(second);
        if (!blocked && before === 'false') t.equal(await t.attribute(second, 'aria-selected'), 'true', `the ${card} card selects its second option`);
        if (blocked) t.equal(await t.attribute(second, 'aria-selected'), before, `the ${card} card keeps its second option as it was`);
        if (!blocked) {
          await t.keyAtFocus('Home');
          await focused(t, first, `focus in the ${card} card after Home`);
        }
      }
      t.equal(await t.count('[data-testid="ks-long-option-topping-320"]'), 1, 'Topping 320 of the long card in the page');
    },
  },
  {
    name: 'VirtualizedListbox of 10000 options mounts only the rows near its port, writes them as options, and holds one tab stop',
    async run(t) {
      await t.tap(virtualPage('virtual multiple'));
      const rows = await bounded(t, 'at first');
      t.equal(rows.slice(0, 3), ['item-1', 'item-2', 'item-3'], 'the first options in the page');
      t.equal(await t.count('[data-testid="toppings-option-item-5000"], [data-testid="toppings-option-item-10000"]'), 0, 'Item 5000 and Item 10000 out of the page at first');
      t.equal(await t.evaluate(`[...document.querySelectorAll('[data-testid="toppings"] [role="option"]')].slice(0, 3).map((el) => [el.textContent, el.getAttribute('aria-selected'), el.getAttribute('aria-disabled')])`), [['Item 1', 'false', 'false'], ['Item 2', 'false', 'true'], ['Item 3', 'false', 'false']], 'the role, selected and disabled attributes of the first options');
      t.equal((await t.elements()).filter((element) => element.role === 'listbox').map((element) => element.name), ['Toppings'], 'the listbox in the accessibility tree');
      t.equal(await t.findings(), [], 'tree --ax findings');
      t.equal(await t.evaluate(`[...document.querySelectorAll('[data-testid="toppings"] [tabindex="0"]')].map((el) => el.dataset.testid)`), [option('item-1')], 'the one tab stop');
      await tabIn(t);
      await focused(t, option('item-1'), 'focus after Tab from Before');
    },
  },
  {
    name: 'VirtualizedListbox is one Tab stop or none in every mode: Tab and Shift+Tab pass it once and never stop on its scroller, and focus reaching the scroller goes to the list or its Tab stop, keeping the highlight',
    async run(t) {
      const walk = async (config, through) => {
        await t.tap(virtualPage(config));
        t.equal([await t.attribute('toppings-list', 'tabindex'), await t.evaluate(`(() => { const el = document.querySelector('[data-testid="toppings-list"]'); return el.scrollHeight > el.clientHeight; })()`)], ['-1', true], `the scroller's tabindex on the ${config} page, which overflows`);
        await t.focus('toppings-before');
        const forward = [];
        for (let i = 0; i < through.length + 1; i += 1) { await t.keyAtFocus('Tab'); forward.push(await t.focusedId()); }
        t.equal(forward, [...through, 'toppings-after', 'toppings-clear'].slice(0, through.length + 1), `focus after each Tab from Before on the ${config} page`);
        await t.focus('toppings-after');
        const back = [];
        for (let i = 0; i < through.length + 1; i += 1) { await t.keyAtFocus('Shift+Tab'); back.push(await t.focusedId()); }
        t.equal(back, [...through, 'toppings-before'], `focus after each Shift+Tab from After on the ${config} page`);
      };
      await walk('virtual multiple', [option('item-1')]);
      await t.focus('toppings-list');
      await focused(t, option('item-1'), 'focus after the scroller took focus, as from a press on its empty space');
      await t.tap('toppings-back');
      await walk('virtual multiple virtual-focus', ['toppings']);
      await t.focus('toppings-before');
      await t.keyAtFocus('Tab');
      await t.keyAtFocus('ArrowDown');
      await t.focus('toppings-list');
      await focused(t, 'toppings', 'focus after the scroller took focus with virtual focus');
      t.equal(await t.attribute('toppings', 'aria-activedescendant'), option('item-3'), 'aria-activedescendant kept after the scroller took focus');
      await t.keyAtFocus('ArrowDown');
      t.equal(await t.statusText('Highlighted'), 'item-4@3', 'the highlight after ArrowDown from the list');
      await t.tap('toppings-back');
      await walk('virtual multiple disabled', []);
      await t.focus('toppings-list');
      t.equal([await t.lastAction(), await t.statusText('Highlighted')], ['', ''], 'no change or highlight after the scroller of a disabled list took focus');
    },
  },
  {
    name: 'VirtualizedListbox adds to the value its parent writes in a key capture during a view transition, rebuilding its index for that key',
    async run(t) {
      await t.tap(virtualPage('virtual stale'));
      await t.focus(option('a'));
      await t.keyAtFocus(' ');
      t.equal(await t.text('stale-value'), 'b,a', 'the value after Space on A, B having been written by the parent in its key capture as a view transition began');
      t.equal([await t.attribute(option('a'), 'aria-selected'), await t.attribute(option('b'), 'aria-selected')], ['true', 'true'], 'A and B selected');
    },
  },
  {
    name: 'VirtualizedListbox disabled with virtual focus takes no highlight from a mouse press on its empty space or the pointer over an option',
    async run(t) {
      await t.tap(virtualPage('virtual small disabled virtual-focus'));
      await t.focus('toppings-before');
      const port = await t.boxOf('toppings-list');
      await t.mouseAt(port.x + port.width / 2, port.y + port.height - 5);
      t.equal(await t.attribute('toppings', 'aria-activedescendant'), null, 'aria-activedescendant after a mouse press on the empty space of the list');
      await t.hover(option('garlic'));
      await t.hover(option('onion'));
      t.equal([await t.attribute('toppings', 'aria-activedescendant'), await t.statusText('Reports'), await t.statusText('Highlighted'), await t.lastAction()], [null, '0', '', ''], 'aria-activedescendant, the highlights reported and the value after the pointer moved over Garlic and Onion');
    },
  },
  {
    name: 'VirtualizedListbox shrinks in a flex column shorter than its height, as a scroller does, keeping the button after it in view, and End still reaches its last option',
    async run(t) {
      await t.tap(virtualPage('virtual short'));
      const box = (id) => t.evaluate(`(() => { const r = document.querySelector('[data-testid="${id}"]').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; })()`);
      const [form, list, button] = [await box('short-form'), await box('toppings-list'), await box('short-continue')];
      t.equal([button[1] <= form[1], list[1] <= button[0], list[1] - list[0] < 320], [true, true, true], `the list ${JSON.stringify(list)} and Continue ${JSON.stringify(button)} inside the form ${JSON.stringify(form)}`);
      await t.tap(option('item-1'));
      await t.keyAtFocus('End');
      await focused(t, option('item-30'), 'focus after End in the shrunk list');
      await shown(t, option('item-30'), 'after End in the shrunk list');
    },
  },
  {
    name: 'VirtualizedListbox moves focus with End, the arrows, PageUp, Home and PageDown to options that were not in the page, skipping disabled ones and reporting each highlight with its index',
    async run(t) {
      await t.tap(virtualPage('virtual multiple'));
      await tabIn(t);
      await moved(t, 'End', 'item-10000', 9999, 'End');
      t.equal(await t.count('[data-testid="toppings-option-item-1"]'), 0, 'Item 1 out of the page after End');
      await moved(t, 'ArrowUp', 'item-9998', 9997, 'ArrowUp past the disabled Item 9999');
      await moved(t, 'PageUp', 'item-9988', 9987, 'PageUp');
      await moved(t, 'ArrowDown', 'item-9989', 9988, 'ArrowDown');
      await moved(t, 'Home', 'item-1', 0, 'Home');
      await moved(t, 'ArrowDown', 'item-3', 2, 'ArrowDown past the disabled Item 2');
      await moved(t, 'PageDown', 'item-13', 12, 'PageDown');
      await moved(t, 'ArrowUp', 'item-12', 11, 'ArrowUp');
      await t.keyAtFocus('Home');
      await moved(t, 'ArrowUp', 'item-10000', 9999, 'ArrowUp from the first option, wrapping');
      t.equal(await t.lastAction(), '', 'no selection change from keys with manual activation');
      await t.keyAtFocus('Tab');
      await focused(t, 'toppings-after', 'focus after Tab from Item 10000');
      await t.keyAtFocus('Shift+Tab');
      await focused(t, option('item-10000'), 'focus after Shift+Tab back into the list');
    },
  },
  {
    name: 'VirtualizedListbox typeahead moves focus to an option that was not in the page, and the same letter again steps to the next',
    async run(t) {
      await t.tap(virtualPage('virtual multiple'));
      await tabIn(t);
      await moved(t, 'z', 'item-7001', 7000, 'typing z');
      await moved(t, 'z', 'item-7002', 7001, 'typing z again');
      t.equal(await t.lastAction(), '', 'no selection change from typing with manual activation');
    },
  },
  ...['12px', '24px'].map((size) => ({
    name: `VirtualizedListbox End and then typing z show the option each reaches whole with the root font at ${size}, where its options are ${size === '12px' ? 'shorter' : 'taller'} than at the default size`,
    async run(t) {
      await t.evaluate(`void (document.documentElement.style.fontSize = '${size}')`);
      await t.tap(virtualPage('virtual single'));
      await tabIn(t);
      for (const [key, value, at, what] of [['End', 'item-10000', 9999, `End at ${size}`], ['z', 'item-7001', 7000, `typing z at ${size}`]]) {
        await t.keyAtFocus(key);
        await focused(t, option(value), `focus after ${what}`);
        t.equal(await t.statusText('Highlighted'), `${value}@${at}`, `the highlight reported after ${what}`);
        await shown(t, option(value), `after ${what}`);
      }
    },
  })),
  {
    name: 'VirtualizedListbox single: End, Home and typing select options that were not in the page',
    async run(t) {
      await t.tap(virtualPage('virtual single'));
      await tabIn(t);
      await moved(t, 'End', 'item-10000', 9999, 'End');
      t.equal(await t.lastAction(), 'value:item-10000', 'the value after End');
      t.equal(await t.attribute(option('item-10000'), 'aria-selected'), 'true', 'Item 10000 selected after End');
      t.equal(await t.statusText('Last callback'), 'change', 'the callback heard last after End, onHighlight coming before onChange as upstream calls them');
      await moved(t, 'z', 'item-7001', 7000, 'typing z');
      t.equal(await t.lastAction(), 'value:item-7001', 'the value after typing z');
      await moved(t, 'Home', 'item-1', 0, 'Home');
      t.equal(await t.lastAction(), 'value:item-1', 'the value after Home');
      await t.tap(option('item-4'));
      t.equal(await t.lastAction(), 'value:item-4', 'the value after a press on Item 4');
      await focused(t, option('item-4'), 'focus after a press on Item 4');
    },
  },
  {
    name: 'VirtualizedListbox multiple: Space toggles, Shift+End selects the range over every option out of the page, Control+A clears every enabled option and selects them again, and a Shift press selects a range',
    async run(t) {
      await t.tap(virtualPage('virtual multiple'));
      await tabIn(t);
      await t.keyAtFocus(' ');
      t.equal(await t.lastAction(), 'value:item-1', 'the value after Space on Item 1');
      await t.keyAtFocus('Shift+End');
      await focused(t, option('item-10000'), 'focus after Shift+End');
      t.equal([await t.lastAction(), await t.statusText('Count')], ['value:item-1,item-3,item-4,…,item-9997,item-9998,item-10000', '9998'], 'the value after Shift+End, every enabled option in list order');
      t.equal(await t.evaluate(`[...document.querySelectorAll('[data-testid="toppings"] [role="option"]')].filter((el) => el.getAttribute('aria-selected') !== (el.getAttribute('aria-disabled') === 'true' ? 'false' : 'true')).map((el) => el.dataset.testid)`), [], 'the options in the page selected unless disabled');
      await t.keyAtFocus('Control+a');
      t.equal([await t.lastAction(), await t.statusText('Count')], ['value:', '0'], 'the value after Control+A with every enabled option selected');
      await t.keyAtFocus('Control+a');
      t.equal([await t.lastAction(), await t.statusText('Count')], ['value:item-1,item-3,item-4,…,item-9997,item-9998,item-10000', '9998'], 'the value after a second Control+A');
      await t.tap('toppings-clear');
      await t.focus(option('item-10000'));
      await t.keyAtFocus(' ');
      t.equal(await t.lastAction(), 'value:item-10000', 'the value after Space on Item 10000');
      await t.tapWith(option('item-9990'), 'Shift');
      t.equal(await t.lastAction(), 'value:item-10000,item-9990,item-9991,…,item-9996,item-9997,item-9998', 'the value after a Shift press on Item 9990');
      await t.keyAtFocus('Shift+Home');
      t.equal([await t.statusText('Count'), await t.lastAction()], ['9998', 'value:item-10000,item-1,item-3,…,item-9996,item-9997,item-9998'], 'the value after Shift+Home');
      await focused(t, option('item-1'), 'focus after Shift+Home');
    },
  },
  {
    name: 'VirtualizedListbox multiple automatic: keys replace the selection with options out of the page, and Shift+Home replaces it with a range',
    async run(t) {
      await t.tap(virtualPage('virtual multiple activation=automatic'));
      await tabIn(t);
      await moved(t, 'End', 'item-10000', 9999, 'End');
      t.equal(await t.lastAction(), 'value:item-10000', 'the value after End');
      await t.keyAtFocus('Shift+Home');
      t.equal([await t.statusText('Count'), await t.lastAction()], ['9998', 'value:item-1,item-3,item-4,…,item-9997,item-9998,item-10000'], 'the value after Shift+Home');
      await moved(t, 'ArrowDown', 'item-3', 2, 'ArrowDown');
      t.equal(await t.lastAction(), 'value:item-3', 'the value after ArrowDown');
    },
  },
  {
    name: 'VirtualizedListbox with virtual focus points at the option the keys highlight among those out of the page, keeping focus on the list',
    async run(t) {
      await t.tap(virtualPage('virtual multiple virtual-focus'));
      await tabIn(t);
      await focused(t, 'toppings', 'focus after Tab from Before');
      const points = async (value, at, what) => {
        await focused(t, 'toppings', `focus after ${what}`);
        t.equal(await t.attribute('toppings', 'aria-activedescendant'), option(value), `aria-activedescendant after ${what}`);
        t.equal(await t.statusText('Highlighted'), `${value}@${at}`, `the highlight reported after ${what}`);
        await shown(t, option(value), `after ${what}`);
        await bounded(t, `after ${what}`);
      };
      t.equal(await t.attribute('toppings', 'aria-activedescendant'), option('item-1'), 'aria-activedescendant after Tab');
      await t.keyAtFocus('End');
      await points('item-10000', 9999, 'End');
      await t.keyAtFocus(' ');
      t.equal(await t.lastAction(), 'value:item-10000', 'the value after Space');
      await t.keyAtFocus('ArrowUp');
      await points('item-9998', 9997, 'ArrowUp');
      await t.keyAtFocus('z');
      await points('item-7001', 7000, 'typing z');
      await t.keyAtFocus('Home');
      await points('item-1', 0, 'Home');
      await t.tap(option('item-5'));
      await points('item-5', 4, 'a press on Item 5');
      t.equal(await t.lastAction(), 'value:item-10000,item-5', 'the value after a press on Item 5');
    },
  },
  {
    name: 'VirtualizedListbox keeps the focused option in the page when the list scrolls away from it, and the keys go on from there',
    async run(t) {
      await t.tap(virtualPage('virtual multiple'));
      await tabIn(t);
      await t.keyAtFocus('End');
      await t.evaluate(`document.querySelector('[data-testid="toppings-list"]').scrollTop = 0`);
      await t.wait(200);
      const rows = await mounted(t);
      t.equal([rows.includes('item-1'), rows.includes('item-10000'), rows.length <= 41], [true, true, true], 'Item 1 and the focused Item 10000 in the page after the list scrolled to its start');
      await focused(t, option('item-10000'), 'focus after the list scrolled away');
      await moved(t, 'ArrowUp', 'item-9998', 9997, 'ArrowUp after the list scrolled away');
    },
  },
  {
    name: 'VirtualizedListbox writes a listbox of options with their selected and disabled states, which Chrome exposes as generic inside the row wrappers Exact writes, with no findings, and a disabled one changes nothing',
    async run(t) {
      await t.tap(virtualPage('virtual small multiple'));
      const rows = () => t.evaluate(`[...document.querySelectorAll('[data-testid="toppings"] [role="option"]')].map((el) => [el.dataset.testid.replace('toppings-option-', ''), el.getAttribute('aria-selected'), el.getAttribute('aria-disabled'), el.closest('[role="listbox"]')?.dataset.testid ?? null, el.parentElement.getAttribute('role'), el.parentElement.parentElement.getAttribute('role')])`);
      t.equal(await rows(), ['basil', 'garlic', 'mushroom', 'onion', 'pepper', 'olive'].map((value) => [value, 'false', value === 'olive' ? 'true' : 'false', 'toppings', 'presentation', 'none']), 'each option in the listbox in list order, groups left out, inside the row wrapper and list Exact writes');
      const exposed = (await t.elements()).filter((element) => element.role === 'listbox' || element.testId?.startsWith('toppings-option-')).map((element) => [element.role, element.name, element.testId ?? null, element.states?.disabled === true]);
      t.equal(exposed, [['listbox', 'Toppings', 'toppings', false], ...[['basil', 'Basil'], ['garlic', 'Garlic'], ['mushroom', 'Mushroom'], ['onion', 'Onion'], ['pepper', 'Pepper'], ['olive', 'Olive']].map(([value, label]) => ['option', label, `toppings-option-${value}`, value === 'olive'])], 'the listbox and its options as Chrome exposes them');
      t.equal(await t.findings(), [], 'tree --ax findings');
      await t.tap(option('garlic'));
      await t.tap(option('pepper'));
      t.equal((await rows()).filter((row) => row[1] === 'true').map((row) => row[0]), ['garlic', 'pepper'], 'the selected options after presses on Garlic and Pepper');
      t.equal([await t.attribute('toppings-check-garlic', 'aria-hidden'), await t.count('[data-testid^="toppings-check-"]')], ['true', 2], 'the hidden checks of the selected options');
      t.equal(await t.findings(), [], 'tree --ax findings with a selection');
      await t.tap('toppings-back');
      await t.tap(virtualPage('virtual small disabled'));
      t.equal([await t.attribute('toppings', 'aria-disabled'), await t.count('[data-testid="toppings"] [tabindex="0"]')], ['true', 0], 'aria-disabled and the tab stops of a disabled list');
      await t.tap(option('garlic'));
      t.equal([await t.lastAction(), await t.attribute(option('garlic'), 'aria-selected')], ['', 'false'], 'the value after a press on Garlic in a disabled list');
    },
  },
  {
    name: 'VirtualizedListbox has no layout finding at the largest text size',
    async run(t) {
      for (const config of ['virtual small multiple', 'virtual multiple']) {
        await t.tap(virtualPage(config));
        t.equal(await t.largestText(`the ${config} page`), [], `largest text size findings on the ${config} page`);
        await t.tap('toppings-back');
      }
    },
  },
  {
    name: 'VirtualizedListbox of 10000 options renders, moves to its last option and selects all of them within 2 s each',
    async run(t) {
      const timed = async (what, step) => { const start = Date.now(); await step(); const ms = Date.now() - start; console.log(`  ${what}: ${ms} ms`); if (ms > 2000) throw new Error(`${what} took ${ms} ms`); };
      await timed('rendering 10000 options', () => t.tap(virtualPage('virtual multiple')));
      await tabIn(t);
      await timed('End', () => t.keyAtFocus('End'));
      await timed('Control+A', () => t.keyAtFocus('Control+a'));
      t.equal(await t.statusText('Count'), '9998', 'the count after Control+A');
      await timed('ArrowUp with 9998 selected', () => t.keyAtFocus('ArrowUp'));
      await timed('Control+A again', () => t.keyAtFocus('Control+a'));
      t.equal(await t.statusText('Count'), '0', 'the count after Control+A again');
    },
  },
  {
    name: 'Listbox and VirtualizedListbox focus, highlight, tab stop and reported values follow upstream\'s listbox over every event sequence in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-corpus');
      const mismatches = [];
      for (const chunk of corpusChunks()) {
        await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="listbox-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, 4).join(';')).join('\n'))})`);
        for (const [path, prefix] of [['Listbox', 'listbox-corpus-'], ['VirtualizedListbox', 'listbox-vcorpus-']]) {
          const answers = await evaluate(`[...document.querySelectorAll('[data-testid^="${prefix}"]')].map((el) => el.textContent)`);
          equal(answers.length, chunk.length, `the number of ${path} answers for the corpus from ${JSON.stringify(chunk[0].slice(0, 4).join(';'))}`);
          chunk.forEach((row, i) => { if (answers[i] !== row[4]) mismatches.push(`${path}: ${row.slice(0, 4).join(';')}\n    gave     ${answers[i]}\n    expected ${row[4]}`); });
        }
      }
      equal(mismatches.slice(0, 6), [], `sequences whose steps differ from upstream's, ${mismatches.length} of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'WebKit: Listbox press focuses and selects the option, Shift with a press selects a range, and Control with a press adds one',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt(pageOf('toppings multiple activation=automatic'));
      await w.click(page, option('cheese'));
      w.equal(await w.focusedId(page), option('cheese'), 'focus after a click on Cheese');
      await w.click(page, option('mushroom'), { modifiers: ['Shift'] });
      const names = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="toppings"] [role="option"][aria-selected="true"]')].map((el) => el.textContent.replace('✓', '').trim()));
      w.equal(await names(), ['Cheese', 'Garlic', 'Mushroom'], 'the selection after Shift and a click on Mushroom');
      await w.click(page, option('tomato'), { modifiers: ['Control'] });
      w.equal(await names(), ['Cheese', 'Garlic', 'Mushroom', 'Tomato'], 'the selection after Control and a click on Tomato');
      w.equal(await page.evaluate(() => getSelection().toString()), '', 'the page\'s selected text');
      await w.key(page, 'ArrowUp');
      w.equal(await w.focusedId(page), option('pepper'), 'focus after ArrowUp from Tomato');
      w.equal(await names(), ['Pepper'], 'the selection after ArrowUp');
    },
  },
  {
    name: 'WebKit: Listbox multiple automatic toggles on touch taps where clicks replace',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt(pageOf('toppings multiple activation=automatic'), { touch: true });
      const names = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="toppings"] [role="option"][aria-selected="true"]')].map((el) => el.textContent.replace('✓', '').trim()));
      await w.tapOn(page, option('basil'));
      await w.tapOn(page, option('onion'));
      w.equal(await names(), ['Basil', 'Onion'], 'the selection after taps on Basil and Onion');
      await w.tapOn(page, option('basil'));
      w.equal(await names(), ['Onion'], 'the selection after a second tap on Basil');
    },
  },
  {
    name: 'WebKit: Listbox typeahead joins letters typed within 499 ms of the last and starts over at 500 ms',
    engine: 'webkit',
    async run(w) {
      for (const [wait, expected] of [[499, option('garlic')], [500, option('cheese')]]) {
        const page = await w.pageAt(pageOf('toppings activation=manual'), { clock: 'playwright' });
        await w.focus(page, option('basil'));
        const typed = await w.stamp(page, 'toppings', 'keydown');
        await w.key(page, 'g');
        const at = await typed();
        w.equal(await w.focusedId(page), option('garlic'), 'focus after typing g');
        await w.advanceTo(page, at + wait);
        await w.key(page, 'c');
        w.equal(await w.focusedId(page), expected, `focus after typing c ${wait} ms after g`);
      }
    },
  },
  {
    name: 'Listbox virtualFocus does not scroll the list when pointermove highlights an option',
    async run(t) {
      await open(t, 'toppings long nested virtual-focus activation=manual');
      await t.evaluate(`(() => { const list = document.querySelector('[data-testid="toppings"]'); list.focus({ preventScroll: true }); list.scrollTop = 10; })()`);
      await t.keyAtPage('ArrowDown');
      const beforeScroll = await t.evaluate(`(() => { const list = document.querySelector('[data-testid="toppings"]'); list.scrollTop = 10; return list.scrollTop; })()`);
      await t.evaluate(`document.querySelector('[data-testid="${option('topping-1')}"]').dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }))`);
      const after = await t.evaluate(`[document.querySelector('[data-testid="toppings"]').getAttribute('aria-activedescendant'), document.querySelector('[data-testid="toppings"]').scrollTop]`);
      t.equal(after, [option('topping-1'), beforeScroll], 'aria-activedescendant moved to Topping 1 without scrolling the list');
    },
  },
];
