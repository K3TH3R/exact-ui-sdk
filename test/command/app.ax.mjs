import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./command-corpus.json', import.meta.url), 'utf8'));
const CHUNK = 20;
const chunks = (rows) => Array.from({ length: Math.ceil(rows.length / CHUNK) }, (_, i) => rows.slice(i * CHUNK, i * CHUNK + CHUNK));
const pageOf = (config) => `page-${config.replaceAll(' ', '_').replaceAll('=', '-').replaceAll(',', '-')}`;
const INPUT = 'search';
const open = (t, config = 'commands') => t.tap(pageOf(config));
const optionNames = (t, id = INPUT) => t.evaluate(`[...document.querySelectorAll('#${id}-list [role="option"]')].map((el) => el.firstElementChild.textContent)`);
const highlighted = (t, id = INPUT) => t.evaluate(`(() => { const id = document.getElementById('${id}').getAttribute('aria-activedescendant'); const el = id && document.getElementById(id); return el ? el.firstElementChild.textContent : null; })()`);
const selectedNames = (t, id = INPUT) => t.evaluate(`[...document.querySelectorAll('#${id}-list [role="option"][aria-selected="true"]')].map((el) => el.firstElementChild.textContent)`);
const groupNames = (t) => t.evaluate(`[...document.querySelectorAll('#search-list [role="group"]')].map((el) => document.getElementById(el.getAttribute('aria-labelledby')).textContent)`);
const fill = async (t, value) => {
  await t.focus(INPUT);
  await t.select(INPUT, 0, 999);
  await t.keyAtFocus('Backspace');
  if (value !== '') await t.type(INPUT, value);
};
const option = (value, id = INPUT) => `${id}-option-${value}`;
const focused = async (t, testId, what) => t.equal(await t.focusedId(), testId, what);
const feed = (t, id, text) => t.evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="${id}"]'), ${JSON.stringify(text)})`);
const answers = (t, prefix) => t.evaluate(`[...document.querySelectorAll('[data-testid^="${prefix}-"]')].map((el) => el.textContent)`);
const itemLine = (items) => items.map((item) => item.join('^')).join('|');
const commandLine = ([items, config, events]) => [itemLine(items), config, events.join('~')].join('\t');
const stepText = ([highlight, query, pages, shown, calls]) => `${highlight}#${query}#${pages}#${shown}#${calls.join(',')}`;
const pushedLater = (calls, before) => {
  const page = calls.findIndex((call) => call.startsWith('p:'));
  const query = calls.findIndex((call, k) => k > page && call.startsWith('q:'));
  if (page === -1 || query === -1 || !calls.slice(page + 1, query).some((call) => call.startsWith('v:'))) return calls;
  const early = calls.slice(page + 1, query).filter((call) => call.startsWith('v:'));
  const late = calls.slice(query + 1).filter((call) => call.startsWith('v:'));
  const last = late.at(-1) ?? early.at(-1);
  const rest = calls.slice(query + 1).filter((call) => !call.startsWith('v:'));
  return [...calls.slice(0, page + 1), ...calls.slice(page + 1, query).filter((call) => !call.startsWith('v:')), calls[query], ...(last === `v:${before}` ? [] : [last]), ...rest];
};
const expected = (steps) => steps.map((step, k) => stepText([...step.slice(0, 4), [...(k === 0 ? step[4] : pushedLater(step[4], steps[k - 1][0])), ...(step[5] ? [`!${step[5]}`] : [])]]));
const matchText = ([, , , score, ranges, segments]) => `${score}#${ranges.map(([start, end]) => `${start}-${end}`).join(',')}#${segments.map(([text, match]) => `${match ? '+' : '-'}${text}`).join('|')}`;

export default [
  {
    name: 'Command input is a combobox named Search commands that controls its always-expanded listbox, named by the field rather than by the text typed',
    async run(t) {
      await open(t);
      const input = await t.ax(INPUT);
      t.equal([input.role, input.name, input.states.expanded], ['combobox', 'Search commands', true], 'the input in the accessibility tree');
      t.equal(await t.attribute(INPUT, 'aria-controls'), 'search-list', 'aria-controls names the listbox');
      t.equal(await t.evaluate(`document.getElementById('search-list').checkVisibility()`), true, 'the listbox shown');
      await fill(t, 'cal');
      t.equal((await t.elements()).filter((element) => element.role === 'listbox' && element.name === 'Search commands').length, 1, 'one listbox named Search commands after typing cal');
    },
  },
  {
    name: 'Command highlights its first command from the start, without reporting it, as the selected option aria-activedescendant names',
    async run(t) {
      await open(t);
      t.equal(await highlighted(t), 'Calendar', 'the highlight at first');
      t.equal(await selectedNames(t), ['Calendar'], 'the selected options at first');
      t.equal(await t.statusText('Last highlight'), '', 'no highlight reported at first');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      t.equal(await t.attribute(INPUT, 'aria-activedescendant'), 'search-option-emoji', 'aria-activedescendant after ArrowDown');
      t.equal([await selectedNames(t), await t.attribute(option('calendar'), 'aria-selected')], [['Search Emoji'], 'false'], 'Search Emoji selected and Calendar not');
      await focused(t, INPUT, 'focus while the highlight moves');
    },
  },
  {
    name: 'Command typing keeps the commands that match, ignoring case, matches keywords, finds letters in order across words, and hides groups without a match',
    async run(t) {
      await open(t);
      await fill(t, 'CAL');
      t.equal(await optionNames(t), ['Calendar', 'Calculator'], 'the commands for CAL');
      await fill(t, 'smiley');
      t.equal(await optionNames(t), ['Search Emoji'], 'the commands for smiley, a keyword of Search Emoji');
      await fill(t, 'sem');
      t.equal(await optionNames(t), ['Search Emoji'], 'the commands for sem');
      await fill(t, 'bill');
      t.equal(await groupNames(t), ['Settings'], 'the groups for bill');
      await fill(t, 'cale');
      t.equal(await optionNames(t), ['Calendar'], 'the commands for cale');
      await t.keyAtFocus('Backspace');
      await t.keyAtFocus('Backspace');
      t.equal(await optionNames(t), ['Calendar', 'Calculator', 'Change theme…'], 'the commands for ca after deleting two letters');
    },
  },
  {
    name: 'Command highlights the best match as the text changes, reports it, and Enter runs it',
    async run(t) {
      await open(t);
      await fill(t, 'prof');
      t.equal([await highlighted(t), await t.statusText('Last highlight'), await t.statusText('Query')], ['Profile', 'profile', 'prof'], 'the highlight, the reported highlight and the reported query');
      await t.keyAtFocus('Enter');
      t.equal(await t.statusText('Last action'), 'action:profile', 'the last action after Enter');
    },
  },
  {
    name: 'Command ranks data commands by score: Settings before Suggestions for se, without the separator',
    async run(t) {
      await open(t);
      await fill(t, 'se');
      t.equal([await groupNames(t), await optionNames(t), await highlighted(t)], [['Settings', 'Suggestions'], ['Settings', 'Search Emoji'], 'Settings'], 'the groups, commands and highlight for se');
      t.equal(await t.evaluate(`document.querySelectorAll('#search-list > [role="none"]').length`), 0, 'no separator once ranking moved a group');
      await fill(t, '');
      t.equal([await groupNames(t), await t.evaluate(`document.querySelectorAll('#search-list > [role="none"]').length`)], [['Suggestions', 'Settings'], 1], 'the groups and separators in their order with no text');
    },
  },
  {
    name: 'Command shows its empty message while nothing matches',
    async run(t) {
      await open(t);
      t.equal(await t.text('search-empty'), '', 'the empty message while commands show');
      await fill(t, 'zzzz');
      t.equal([await t.text('search-empty'), await optionNames(t)], ['No results found.', []], 'the empty message and commands for zzzz');
      t.equal((await t.ax('search-empty'))?.role, 'status', 'the empty message is a status');
    },
  },
  {
    name: 'Command arrow keys move the highlight, skip the disabled Calculator and wrap, Command with an arrow reaches the first or last command, and Home and End stay with the caret',
    async run(t) {
      await open(t);
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Search Emoji', 'after ArrowDown');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Profile', 'after a second ArrowDown, past Calculator');
      await t.keyAtFocus('ArrowUp');
      await t.keyAtFocus('ArrowUp');
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Settings', 'after three ArrowUp, wrapping');
      await t.keyAtFocus('Meta+ArrowUp');
      t.equal(await highlighted(t), 'Calendar', 'after Command with ArrowUp');
      await t.keyAtFocus('Meta+ArrowDown');
      t.equal(await highlighted(t), 'Settings', 'after Command with ArrowDown');
      await fill(t, 'bill');
      await t.keyAtFocus('Home');
      await t.keyAtFocus('End');
      t.equal([await highlighted(t), (await t.range(INPUT)).slice(0, 2)], ['Billing', [4, 4]], 'the highlight and the caret after Home and End');
    },
  },
  {
    name: 'Command without loop stops at the ends, and PageDown and PageUp stop there too',
    async run(t) {
      await open(t, 'commands noloop');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowUp');
      t.equal(await highlighted(t), 'Calendar', 'ArrowUp from the first stays');
      await t.keyAtFocus('PageDown');
      t.equal(await highlighted(t), 'Settings', 'PageDown reaches the last');
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Settings', 'ArrowDown from the last stays');
      await t.keyAtFocus('PageUp');
      t.equal(await highlighted(t), 'Calendar', 'PageUp reaches the first');
    },
  },
  {
    name: 'Command a click runs a command with focus kept in the field, and a disabled command does not run',
    async run(t) {
      await open(t);
      await t.focus(INPUT);
      await t.mouseClickOn(option('billing'));
      t.equal(await t.statusText('Last action'), 'action:billing', 'the last action after a click on Billing');
      await focused(t, INPUT, 'focus after the click');
      await t.mouseClickOn(option('calculator'));
      t.equal([await t.attribute(option('calculator'), 'aria-disabled'), await t.statusText('Last action')], ['true', 'action:billing'], 'Calculator disabled and the last action after a click on it');
    },
  },
  {
    name: 'Command the pointer over a command highlights it, and over the disabled one does not',
    async run(t) {
      await open(t);
      await t.hover(option('profile'));
      t.equal(await highlighted(t), 'Profile', 'the highlight with the pointer over Profile');
      await t.hover(option('calculator'));
      t.equal(await highlighted(t), 'Profile', 'the highlight with the pointer over Calculator');
    },
  },
  {
    name: 'Command without autoHighlight highlights nothing until an arrow key',
    async run(t) {
      await open(t, 'commands noauto');
      t.equal(await highlighted(t), null, 'the highlight at first');
      await fill(t, 'set');
      t.equal([await highlighted(t), await selectedNames(t)], [null, []], 'the highlight after typing set');
      await t.keyAtFocus('ArrowDown');
      t.equal(await selectedNames(t), ['Settings'], 'the highlight after ArrowDown');
    },
  },
  {
    name: 'Command keeps a highlight its new commands still hold, and highlights the first when they drop it',
    async run(t) {
      await open(t, 'commands value=billing');
      t.equal(await highlighted(t), 'Billing', 'the highlight at first with billing as the default value');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Change theme…', 'the highlight after ArrowDown');
      await t.keyAtFocus('ArrowUp');
      await t.evaluate(`document.querySelector('[data-testid="keep-billing"]').click()`);
      t.equal([await optionNames(t), await highlighted(t)], [['Gamma', 'Billing'], 'Billing'], 'the commands and highlight once Gamma joins Billing');
      await t.evaluate(`document.querySelector('[data-testid="drop-billing"]').click()`);
      t.equal([await optionNames(t), await highlighted(t)], [['Gamma'], 'Gamma'], 'the commands and highlight once Billing leaves');
    },
  },
  {
    name: 'Command a command with a page opens it with the text emptied, and Backspace in the empty field goes back with the text, reporting pages, text and highlight',
    async run(t) {
      await open(t);
      await fill(t, 'them');
      await t.keyAtFocus('Enter');
      t.equal([await optionNames(t), await t.value(INPUT), await highlighted(t)], [['Light', 'Dark', 'System'], '', 'Light'], 'the commands, text and highlight on the theme page');
      t.equal([await t.statusText('Pages'), await t.statusText('Query'), await t.statusText('Last highlight'), await t.statusText('Last action')], ['theme', '', 'light', ''], 'what the caller heard on opening the page');
      await t.keyAtFocus('ArrowDown');
      await t.keyAtFocus('ArrowDown');
      t.equal(await t.statusText('Last highlight'), 'system', 'the reported highlight after two ArrowDown');
      await t.keyAtFocus('Backspace');
      t.equal([await t.value(INPUT), await highlighted(t), await t.statusText('Pages'), await t.statusText('Query'), await t.statusText('Last highlight')], ['them', 'Change theme…', '', 'them', 'theme'], 'the text, the highlight and what the caller heard after Backspace');
      t.equal(await groupNames(t), ['Settings'], 'the first page\'s groups for them');
      await t.keyAtFocus('Escape');
      t.equal([await t.value(INPUT), (await optionNames(t)).length], ['', 7], 'Escape empties the text and shows every first-page command');
    },
  },
  {
    name: 'Command Escape empties the text, then goes back a page, then leaves the key to the page',
    async run(t) {
      await open(t);
      await fill(t, 'them');
      await t.keyAtFocus('Enter');
      await t.type(INPUT, 'da');
      t.equal(await optionNames(t), ['Dark'], 'the commands for da on the theme page');
      await t.keyAtFocus('Escape');
      t.equal([await t.value(INPUT), await optionNames(t)], ['', ['Light', 'Dark', 'System']], 'the text and commands after the first Escape');
      await t.keyAtFocus('Escape');
      t.equal([await t.value(INPUT), await highlighted(t), await t.statusText('Pages')], ['them', 'Change theme…', ''], 'the second Escape goes back with the text');
      await t.keyAtFocus('Escape');
      await t.keyAtFocus('Escape');
      t.equal([await t.value(INPUT), (await optionNames(t)).length], ['', 7], 'the third Escape empties the text, and the fourth leaves it');
    },
  },
  {
    name: 'Command a shortcut runs its command and its option says so with aria-keyshortcuts, while the search hides it and from another page',
    async run(t) {
      await open(t);
      t.equal([await t.attribute(option('billing'), 'aria-keyshortcuts'), await t.attribute(option('settings'), 'aria-keyshortcuts')], ['Control+B', 'Meta+S Control+S'], 'aria-keyshortcuts on Billing and Settings');
      t.equal([await t.attribute('search-shortcut-billing', 'aria-hidden'), (await t.elements()).filter((element) => element.role === 'button' && /Billing|Profile|Settings/.test(element.name ?? '')).length], ['true', 0], 'the shortcut buttons hidden from the accessibility tree');
      await t.focus(INPUT);
      await t.keyAtFocus('Control+b');
      t.equal(await t.statusText('Last action'), 'action:billing', 'the last action after Control+B');
      await fill(t, 'cal');
      await t.keyAtFocus('Control+s');
      t.equal([await t.statusText('Last action'), await optionNames(t)], ['action:settings', ['Calendar', 'Calculator']], 'Control+S runs Settings while the search hides it');
      await fill(t, 'them');
      await t.keyAtFocus('Enter');
      await t.keyAtFocus('Control+p');
      t.equal(await t.statusText('Last action'), 'action:profile', 'Control+P runs Profile from the theme page');
    },
  },
  {
    name: 'Command right to left: ArrowDown moves the highlight, while ArrowLeft and ArrowRight move the caret',
    async run(t) {
      await open(t, 'commands dir=rtl');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      t.equal(await highlighted(t), 'Search Emoji', 'the highlight after ArrowDown');
      await fill(t, 'bil');
      await t.keyAtFocus('ArrowRight');
      await t.keyAtFocus('ArrowLeft');
      t.equal(await highlighted(t), 'Billing', 'the highlight after ArrowRight and ArrowLeft');
      await focused(t, INPUT, 'focus after the arrows');
    },
  },
  {
    name: 'Command filter contains keeps commands that contain the text in source order, startsWith those that start with it, and none keeps them all',
    async run(t) {
      await open(t, 'commands filter=contains');
      await fill(t, 'ing');
      t.equal(await optionNames(t), ['Billing', 'Settings'], 'contains ing');
      await t.tap('back');
      await open(t, 'commands filter=startsWith');
      await fill(t, 'se');
      t.equal(await optionNames(t), ['Search Emoji', 'Settings'], 'startsWith se');
      await t.tap('back');
      await open(t, 'commands filter=none');
      await fill(t, 'zz');
      t.equal((await optionNames(t)).length, 7, 'none keeps every command');
    },
  },
  {
    name: 'Command exposes the input, its groups and options, the highlighted one selected and the disabled one disabled, with no findings at first, highlighted, filtered and with nothing found',
    async run(t) {
      await open(t);
      t.equal(await t.findings(), [], 'tree --ax findings at first');
      const tree = (await t.elements()).filter((element) => ['listbox', 'group', 'option'].includes(element.role)).map((element) => [element.role, element.name, element.states?.selected ?? false, element.states?.disabled ?? false]);
      t.equal(tree, [['listbox', 'Search commands', false, false], ['group', 'Suggestions', false, false], ['option', 'Calendar', true, false], ['option', 'Search Emoji', false, false], ['option', 'Calculator', false, true], ['group', 'Settings', false, false], ['option', 'Profile', false, false], ['option', 'Billing', false, false], ['option', 'Change theme…', false, false], ['option', 'Settings', false, false]], 'the listbox, groups and options');
      await t.focus(INPUT);
      await t.keyAtFocus('ArrowDown');
      t.equal(await t.findings(), [], 'tree --ax findings with Search Emoji highlighted');
      await fill(t, 'set');
      t.equal(await t.findings(), [], 'tree --ax findings filtered');
      await fill(t, 'zzzz');
      t.equal(await t.findings(), [], 'tree --ax findings with nothing found');
    },
  },
  {
    name: 'Command palette opens in a dialog from its trigger and from Control+K, focuses the search, keeps open on an Escape that empties the text, closes on the next, and closes when a command runs',
    async run(t) {
      await t.tap('page-palette');
      await t.focus('palette-trigger');
      await t.keyAtFocus('Control+k');
      t.equal([await t.evaluate(`document.getElementById('palette').open`), await t.focusedId()], [true, 'palette-search'], 'the dialog open with the search focused after Control+K');
      await t.type('palette-search', 'bil');
      await t.keyAtFocus('Escape');
      t.equal([await t.evaluate(`document.getElementById('palette').open`), await t.value('palette-search')], [true, ''], 'the first Escape empties the text and keeps the dialog');
      await t.keyAtFocus('Escape');
      t.equal([await t.evaluate(`document.getElementById('palette').open`), await t.focusedId()], [false, 'palette-trigger'], 'the second Escape closes the dialog with focus on its trigger');
      await t.tap('palette-trigger');
      await t.type('palette-search', 'prof');
      await t.keyAtFocus('Control+b');
      t.equal([await t.evaluate(`document.getElementById('palette').open`), await t.statusText('Last action')], [false, 'action:billing'], 'Control+B runs Billing inside the dialog and its action closes it');
      await t.tap('palette-trigger');
      await t.type('palette-search', 'prof');
      await t.keyAtFocus('Enter');
      t.equal([await t.evaluate(`document.getElementById('palette').open`), await t.statusText('Last action')], [false, 'action:profile'], 'Enter runs Profile and closes the dialog');
    },
  },
  {
    name: 'Command kitchen-sink cards, rendered under one for, each highlight a command or show none and take typed text, and the palette opens with Control+K and closes on Escape',
    async run(t) {
      await t.tap('page-kitchen-sink');
      const cards = await t.evaluate(`[...document.querySelectorAll('[data-testid^="card-"]')].map((el) => el.dataset.testid.slice(5))`);
      t.equal(cards.length, 17, 'the number of cards');
      for (const id of cards) {
        await t.focus(id);
        await t.keyAtFocus('ArrowDown');
        const state = await t.evaluate(`(() => { const el = document.getElementById(${JSON.stringify(id)}); const active = el.getAttribute('aria-activedescendant'); const list = document.getElementById(el.getAttribute('aria-controls')); return { found: !!active && !!document.getElementById(active), empty: !list.querySelector('[role="option"]') }; })()`);
        t.equal(state.found || state.empty, true, `${id} highlights a command or shows none`);
        await t.evaluate(`document.getElementById(${JSON.stringify(id)}).setSelectionRange(999, 999)`);
        await t.rawType('a');
        t.equal((await t.value(id)).endsWith('a'), true, `${id} takes typed text`);
        await t.keyAtFocus('Backspace');
      }
      await t.focus('kitchen-palette-trigger');
      await t.keyAtFocus('Control+k');
      t.equal([await t.evaluate(`document.getElementById('kitchen-palette').open`), await t.focusedId()], [true, 'kitchen-palette-search'], 'the palette open with its search focused');
      await t.keyAtFocus('Escape');
      t.equal(await t.evaluate(`document.getElementById('kitchen-palette').open`), false, 'the palette closed after Escape');
    },
  },
  {
    name: 'Command filters and runs over 9,000 plain commands, beside a grouped command on another page, and 4,500 with keywords and groups for a letter and two letters in the middle of a word',
    async run(t) {
      for (const config of ['commands long=9000 child', 'commands rich=4500']) {
        await open(t, config);
        await t.focus(INPUT);
        await t.rawType('t');
        await t.rawType('e');
        t.equal([await t.value(INPUT), await t.text('query'), await highlighted(t)], ['te', 'te', 'Item 1'], `${config}: the text, the reported query and the highlight after typing te`);
        await t.keyAtFocus('ArrowDown');
        await t.keyAtFocus('Enter');
        t.equal(await t.text('last-action'), 'action:item-2', `${config}: the last action after ArrowDown and Enter`);
        await t.evaluate(`document.querySelector('[data-testid="back"]').click()`);
      }
    },
  },
  {
    name: 'Command a touch moving over a command does not highlight it, while a mouse does',
    async run(t) {
      await open(t);
      const move = (value, type) => t.evaluate(`document.getElementById('search-option-${value}').dispatchEvent(new PointerEvent('pointermove', { pointerType: '${type}', bubbles: true, clientX: 10, clientY: 10 }))`);
      await move('profile', 'touch');
      await t.wait(16);
      t.equal(await highlighted(t), 'Calendar', 'the highlight after a touch moves over Profile');
      await move('profile', 'mouse');
      await t.wait(16);
      t.equal(await highlighted(t), 'Profile', 'the highlight after a mouse moves over Profile');
    },
  },
  {
    name: 'Command parts take the IDs its README names: the field, its root, list, empty message, options, groups, group labels and shortcut buttons',
    async run(t) {
      await open(t);
      const ids = ['search', 'search-root', 'search-list', 'search-empty', 'search-option-calendar', 'search-option-theme', 'search-group-suggestions', 'search-grouplabel-settings', 'search-shortcut-billing'];
      t.equal(await t.evaluate(`${JSON.stringify(ids)}.filter((id) => !document.getElementById(id))`), [], 'IDs that resolve to no element');
    },
  },
  {
    name: 'Command has no layout finding at the largest text size, with groups, filtered, and in its palette dialog',
    async run(t) {
      await open(t);
      t.equal(await t.largestText('the command list'), [], 'largest text size findings with every command');
      await fill(t, 'se');
      t.equal(await t.largestText('the filtered command list'), [], 'largest text size findings filtered');
      await t.evaluate(`document.querySelector('[data-testid="back"]').click()`);
      await t.tap('page-palette');
      await t.tap('palette-trigger');
      t.equal(await t.largestText('the command palette'), [], 'largest text size findings in the palette');
    },
  },
  {
    name: 'WebKit: Command typing ranks and highlights the best match, ArrowDown moves the highlight, a click runs a command with focus kept in the field, and Control+B runs Billing',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt(pageOf('commands'));
      await w.focus(page, INPUT);
      await page.keyboard.type('se');
      await page.waitForTimeout(150);
      const shown = () => page.evaluate(() => [...document.querySelectorAll('#search-list [role="option"]')].map((el) => el.firstElementChild.textContent));
      const active = () => page.evaluate(() => { const el = document.getElementById(document.getElementById('search').getAttribute('aria-activedescendant')); return el ? el.firstElementChild.textContent : null; });
      w.equal([await shown(), await active()], [['Settings', 'Search Emoji'], 'Settings'], 'the commands and highlight for se');
      await w.key(page, 'ArrowDown');
      w.equal(await active(), 'Search Emoji', 'the highlight after ArrowDown');
      await w.click(page, option('emoji'));
      w.equal([await page.evaluate(() => document.querySelector('[data-testid="last-action"]').textContent), await w.focusedId(page)], ['action:emoji', INPUT], 'the last action and focus after a click on Search Emoji');
      await w.key(page, 'Control+b');
      w.equal(await page.evaluate(() => document.querySelector('[data-testid="last-action"]').textContent), 'action:billing', 'the last action after Control+B');
    },
  },
  {
    name: 'Command helpers fuzzyScore, matchRanges and matchSegments answer upstream\'s examples',
    async run(t) {
      await t.tap('page-helpers');
      const scores = (await t.text('scores-set')).split(' ').map(Number);
      t.equal([scores.every((score) => score > 0), scores.join(' '), [...scores].sort((a, b) => b - a).join(' ')], [true, scores.join(' '), scores.join(' ')], 'the scores for set fall from the whole text to scattered letters');
      const [push, grep, phrase, none, backwards, accented] = (await t.text('scores-letters')).split(' ').map(Number);
      t.equal([push > grep, phrase > 0, none, backwards, accented > 0.9], [true, true, 0, 0, true], 'Git push beats Grep for gp, git ps matches git push, xyz and rac miss Calendar and ÉCL matches Éclair');
      t.equal(await t.text('segments-fuzzy'), '[G]it [p]ush', 'the segments of Git push for gp');
      t.equal(await t.text('ranges-examples'), '4-6 0-1,4-5 0-3,6-7  0-2 3-5  ', 'the ranges of upstream\'s examples: pu, gp and gits in Git push, xyz in Calendar, ap starting Apple, past its leading space and not starting Pineapple, and blank text in Apple');
      t.equal(await t.text('segments-examples'), 'Crème [brûlé]e Apple', 'the segments of Crème brûlée from 6 to 11, and of Apple with no ranges');
      t.equal(await t.text('agree-examples'), 'true=true true=true', 'fuzzyScore and matchRanges agree for gp in Git push and set in Settings');
    },
  },
  {
    name: 'Command fuzzyScore, matchRanges and matchSegments answer as upstream\'s over every text and query in the recorded corpus',
    async run(t) {
      await t.tap('page-corpus');
      const mismatches = [];
      for (const chunk of chunks(CORPUS.match.rows)) {
        await feed(t, 'match-corpus', chunk.map((row) => row.slice(0, 3).join('\t')).join('\n'));
        const got = await answers(t, 'match-corpus');
        t.equal(got.length, chunk.length, 'the number of answers');
        chunk.forEach((row, i) => { if (got[i] !== matchText(row)) mismatches.push([row.slice(0, 3), got[i], matchText(row)]); });
      }
      t.equal(mismatches.slice(0, 6), [], `rows that differ from upstream's, ${mismatches.length} of ${CORPUS.match.rows.length}`);
    },
  },
  {
    name: 'Command filtering, ranking, groups, separators, highlight, pages, text and reported changes follow upstream\'s command over every event sequence in the recorded corpus',
    async run(t) {
      await t.tap('page-corpus');
      const mismatches = [];
      for (const chunk of chunks(CORPUS.command.cases)) {
        await feed(t, 'command-corpus', chunk.map(commandLine).join('\n'));
        const got = await answers(t, 'command-corpus');
        t.equal(got.length, chunk.length, 'the number of answers');
        chunk.forEach((row, i) => {
          const want = expected(row[3]);
          const have = got[i].split('~~');
          const at = want.findIndex((step, k) => have[k] !== step);
          if (at !== -1) mismatches.push({ config: row[1], events: row[2].slice(0, at), at, have: have[at], want: want[at] });
        });
      }
      t.equal(mismatches.slice(0, 4), [], `sequences whose steps differ from upstream's, ${mismatches.length} of ${CORPUS.command.cases.length}`);
    },
  },
];
