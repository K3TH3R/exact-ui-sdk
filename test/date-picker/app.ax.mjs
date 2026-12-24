import { readFileSync } from 'node:fs';

const EXACT = { exact: true };
const CORPUS = JSON.parse(readFileSync(new URL('./date-picker-corpus.json', import.meta.url), 'utf8'));
const day = (date) => `dp-calendar-day-${date}`;
const open = async (s, config) => {
  await s.forceInput('picker-config', config);
  await s.tap('page-picker-custom');
};
const enter = async (s, id, text) => {
  await s.type(id, text);
  await s.key(id, 'Enter');
};
const popup = (s) => s.evaluate(`(() => { const q = (id) => document.querySelector('[data-testid="' + id + '"]'); return { shown: q('dp-content')?.matches(':popover-open') ?? null, expanded: q('dp-trigger')?.getAttribute('aria-expanded') ?? null, focus: document.activeElement?.dataset?.testid ?? null }; })()`);
const logs = async (s) => [await s.text('picker-value-log'), await s.text('picker-month-log'), await s.text('picker-open-log')];
const selected = (s) => s.evaluate(`[...document.querySelectorAll('[data-testid="dp-content"] [role="gridcell"][aria-selected="true"]')].map((el) => el.dataset.testid.slice('dp-calendar-day-'.length))`);

const inPopup = /^(dp-content|dp-calendar-|dp-preset-)/;
const overPage = (line) => { const found = /^\s+overlap\s+(\S+).*?: overlaps (.+?) by /.exec(line); return Boolean(found) && inPopup.test(found[1]) !== inPopup.test(found[2]); };

const corpusCheck = (kinds, what) => async ({ tap, evaluate, equal }) => {
  await tap('page-picker-corpus');
  const rows = CORPUS.cases.filter((row) => kinds.includes(row[0]));
  const answers = [];
  for (let at = 0; at < rows.length; at += 40) {
    const chunk = rows.slice(at, at + 40);
    await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="picker-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, -1).join(';')).join('\n'))})`);
    answers.push(...await evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`));
  }
  const mismatches = rows.map((row, i) => [row, answers[i]]).filter(([row, answer]) => answer !== row.at(-1)).map(([row, answer]) => `${row.slice(0, -1).join(';')} gave ${JSON.stringify(answer)}, expected ${JSON.stringify(row.at(-1))}`);
  equal(mismatches.slice(0, 5), [], `${what} that differ from upstream's, ${mismatches.length} of ${rows.length}`);
};

export default [
  ...['single', 'range'].map((mode) => ({
    name: `DatePicker ${mode === 'range' ? 'range ' : ''}plain picker keeps its dialog open as focus moves to a control its caller puts in it with an ID starting with <id>-preset-`,
    async run(s) {
      await open(s, `mode=${mode};extra`);
      await s.tap('dp-trigger');
      s.equal([(await popup(s)).shown, await s.evaluate(`document.getElementById('dp-content').contains(document.getElementById('dp-preset-extra'))`)], [true, true], 'the dialog open, holding the caller\'s control');
      const log = await s.text('picker-open-log');
      await s.focus('dp-preset-extra');
      await s.wait(80);
      s.equal([(await popup(s)).shown, await s.focusedId(), await s.text('picker-open-log')], [true, 'dp-preset-extra', log], 'the dialog, focus and the open changes after focus moves to the caller\'s control');
    },
  })),
  {
    name: 'DatePicker reads typed text as upstream\'s parseDate does over every text in the recorded corpus, and writes dates and its format hint as upstream does',
    run: corpusCheck(['parse', 'text', 'hint'], 'readings, dates written and hints'),
  },
  {
    name: 'DatePicker commits typed text on Enter as upstream\'s date picker does over every step in the recorded corpus, with bounds and unavailable dates',
    run: corpusCheck(['one'], 'single commits'),
  },
  {
    name: 'DateRangePicker commits each end on Enter as upstream\'s range date picker does over every step in the recorded corpus, with range rules and a start waiting',
    run: corpusCheck(['range'], 'range commits'),
  },
  {
    name: 'DatePicker reads a date typed in the format\'s order on Enter and on blur, reports it once and shows it in that format',
    async run(s) {
      await s.tap('page-picker');
      s.equal([await s.attribute('dp-input', 'aria-describedby'), await s.text('dp-hint'), (await s.ax('dp-input'))?.name, (await s.ax('dp-input'))?.description], ['dp-hint', 'MM/DD/YYYY', 'Due date', 'MM/DD/YYYY'], 'the input\'s aria-describedby, the hint, and the input\'s name and description');
      await enter(s, 'dp-input', '10/20/2026');
      s.equal([await s.lastAction(), await s.value('dp-input'), await s.text('picker-calls')], ['value: "2026-10-20" (input-commit)', '10/20/2026', '1'], 'the last action, the text and the changes after Enter');
      await s.type('dp-input', '12/3/26');
      await s.focus('picker-after');
      s.equal([await s.lastAction(), await s.value('dp-input'), await s.text('picker-value')], ['value: "2026-12-03" (input-commit)', '12/03/2026', '2026-12-03'], 'the last action, the text and the value after a blur');
      await s.focus('dp-input');
      await s.key('dp-input', 'Enter');
      await enter(s, 'dp-input', '12/3/2026');
      s.equal([await s.text('picker-calls'), await s.value('dp-input')], ['2', '12/03/2026'], 'the changes and the text after Enter on the same date and after typing it again in another form');
    },
  },
  {
    name: 'DatePicker in German reads and writes the date day first, with a German hint',
    async run(s) {
      await s.tap('page-picker-german');
      s.equal([await s.value('dp-input'), await s.text('dp-hint'), (await s.ax('dp-input'))?.name], ['16.10.2026', 'TT.MM.JJJJ', 'Fälligkeitsdatum'], 'the text, the hint and the name');
      await enter(s, 'dp-input', '3.12.2026');
      s.equal([await s.value('dp-input'), await s.text('picker-value')], ['03.12.2026', '2026-12-03'], 'the text and the value after typing 3.12.2026');
      await s.tap('dp-trigger');
      s.equal([await s.text('dp-calendar-heading'), await s.attribute('dp-trigger', 'aria-label')], ['Dezember 2026', 'Datum wählen, 03.12.2026'], 'the heading and the trigger\'s name');
    },
  },
  {
    name: 'DatePicker keeps text that isn\'t a date that can be picked as typed and marks the input invalid until it is fixed',
    async run(s) {
      await open(s, 'mode=single;value=2026-10-16;max=2026-10-31;unavailable=2026-10-24');
      const seen = [];
      for (const text of ['not a date', '32/45/2026', '11/02/2026', '10/24/2026']) {
        await enter(s, 'dp-input', text);
        seen.push([await s.value('dp-input'), await s.attribute('dp-input', 'aria-invalid'), await s.text('picker-value')]);
      }
      s.equal(seen, [['not a date', 'true', '2026-10-16'], ['32/45/2026', 'true', '2026-10-16'], ['11/02/2026', 'true', '2026-10-16'], ['10/24/2026', 'true', '2026-10-16']], 'the text, aria-invalid and the value after each');
      await enter(s, 'dp-input', '10/23/2026');
      s.equal([await s.value('dp-input'), await s.attribute('dp-input', 'aria-invalid'), await s.text('picker-value'), await s.text('picker-calls')], ['10/23/2026', 'false', '2026-10-23', '1'], 'the text, aria-invalid, the value and the changes after 10/23/2026');
    },
  },
  {
    name: 'DatePicker clears its value when its text is cleared, and Clear empties it and focuses the input',
    async run(s) {
      await s.tap('page-picker-value');
      await enter(s, 'dp-input', '');
      s.equal([await s.lastAction(), await s.value('dp-input')], ['value: null (input-commit)', ''], 'the last action and the text after clearing the text');
      await enter(s, 'dp-input', 'nope');
      await enter(s, 'dp-input', '');
      s.equal([await s.attribute('dp-input', 'aria-invalid'), await s.text('picker-calls')], ['false', '1'], 'aria-invalid and the changes after clearing text that is no date over no date');
      await s.tap('picker-back');
      await s.tap('page-picker-value');
      await s.tap('dp-clear');
      s.equal([await s.lastAction(), await s.value('dp-input'), await s.focusedId()], ['value: null (clear-press)', '', 'dp-input'], 'the last action, the text and the focus after Clear');
    },
  },
  {
    name: 'DatePicker shows a date set from elsewhere in place of text being typed',
    async run(s) {
      await s.tap('page-picker');
      await enter(s, 'dp-input', 'nope');
      s.equal(await s.attribute('dp-input', 'aria-invalid'), 'true', 'aria-invalid after nope');
      await s.tap('picker-elsewhere');
      s.equal([await s.value('dp-input'), await s.attribute('dp-input', 'aria-invalid')], ['11/05/2026', 'false'], 'the text and aria-invalid after a date from elsewhere');
    },
  },
  {
    name: 'DatePicker trigger opens a dialog with focus on the selected date, and Escape closes it with focus back on the trigger',
    async run(s) {
      await s.tap('page-picker-value');
      s.equal([await s.attribute('dp-trigger', 'aria-label'), await s.attribute('dp-trigger', 'aria-haspopup'), await s.attribute('dp-trigger', 'aria-expanded'), await s.attribute('dp-trigger', 'aria-controls')], ['Choose date, Oct 20, 2026', 'dialog', 'false', 'dp-content'], 'the trigger\'s name, aria-haspopup, aria-expanded and aria-controls');
      await s.mouseClickOn('dp-trigger');
      s.equal([await popup(s), await s.one('dialog', 'Choose date', EXACT), await s.lastAction()], [{ shown: true, expanded: 'true', focus: day('2026-10-20') }, 'dp-content', 'open: true (trigger-press)'], 'the popup, the dialog named Choose date and the last action after a click on the trigger');
      await s.keyAtPage('Escape');
      const closed = [await popup(s), await s.lastAction()];
      await s.focus('dp-input');
      await s.keyAtPage('Alt+ArrowDown');
      await s.keyAtPage('Escape');
      s.equal([closed, await popup(s)], [[{ shown: false, expanded: 'false', focus: 'dp-trigger' }, 'open: false (escape-key)'], { shown: false, expanded: 'false', focus: 'dp-trigger' }], 'the popup and the last action after Escape, and the popup after Escape once Alt+ArrowDown in the field opened it');
    },
  },
  {
    name: 'DatePicker with nothing selected focuses today as it opens, and after Escape it opens again with focus there',
    async run(s) {
      await s.tap('page-picker');
      await s.focus('dp-trigger');
      await s.key('dp-trigger', 'Enter');
      const first = await popup(s);
      await s.keyAtPage('ArrowRight');
      await s.keyAtPage('Escape');
      const closed = await popup(s);
      await s.key('dp-trigger', 'Enter');
      s.equal([first, closed, await popup(s), await s.text('picker-open-log')], [{ shown: true, expanded: 'true', focus: day('2026-10-16') }, { shown: false, expanded: 'false', focus: 'dp-trigger' }, { shown: true, expanded: 'true', focus: day('2026-10-16') }, '0:true(trigger-press) 1:false(escape-key) 2:true(trigger-press) '], 'the popup at the first opening, after Escape and at the second opening, and the changes heard');
    },
  },
  {
    name: 'DatePicker picking a day fills the input, closes the dialog and returns focus to the trigger, by key and by click',
    async run(s) {
      await s.tap('page-picker');
      await s.tap('dp-trigger');
      await s.keyAtPage('ArrowRight');
      await s.keyAtPage('Enter');
      s.equal([await popup(s), await s.value('dp-input'), await s.lastAction()], [{ shown: false, expanded: 'false', focus: 'dp-trigger' }, '10/17/2026', 'open: false (item-press)'], 'the popup, the text and the last action after Enter on October 17');
      await s.mouseClickOn('dp-trigger');
      await s.mouseClickOn(day('2026-10-22'));
      s.equal([await popup(s), await s.value('dp-input'), await logs(s)], [{ shown: false, expanded: 'false', focus: 'dp-trigger' }, '10/22/2026', ['1:2026-10-17(item-press) 4:2026-10-22(item-press) ', '', '0:true(trigger-press) 2:false(item-press) 3:true(trigger-press) 5:false(item-press) ']], 'the popup, the text and the changes heard after a click on October 22');
    },
  },
  {
    name: 'DatePicker picking the date already selected closes it and reports no change',
    async run(s) {
      await s.tap('page-picker-value');
      await s.tap('dp-trigger');
      await s.keyAtPage('Enter');
      s.equal([await popup(s), await s.text('picker-calls'), await s.lastAction()], [{ shown: false, expanded: 'false', focus: 'dp-trigger' }, '0', 'open: false (item-press)'], 'the popup, the changes and the last action after Enter on October 20');
    },
  },
  {
    name: 'DatePicker hint can show an example date in the format instead of its letters',
    async run(s) {
      await open(s, 'mode=single;example');
      s.equal([await s.text('dp-hint'), (await s.ax('dp-input'))?.description], ['Like 12/31/2026', 'Like 12/31/2026'], 'the hint and the input\'s description');
    },
  },
  {
    name: 'DatePicker picking a day of the month before reports the value and the month in one action, and the closing after them',
    async run(s) {
      await s.tap('page-picker');
      await s.tap('dp-trigger');
      await s.mouseClickOn(day('2026-09-30'));
      s.equal([await popup(s), await s.value('dp-input'), await logs(s)], [{ shown: false, expanded: 'false', focus: 'dp-trigger' }, '09/30/2026', ['1:2026-09-30(item-press) ', '1:2026-09(item-press) ', '0:true(trigger-press) 2:false(item-press) ']], 'the popup, the text and the changes heard after a press on September 30');
    },
  },
  {
    name: 'DatePicker works under a for over data, each picker on its own',
    async run(s) {
      await s.tap('page-picker-list');
      await s.tap('row-b-trigger');
      await s.mouseClickOn('row-b-calendar-day-2026-10-22');
      s.equal([await s.value('row-a-input'), await s.value('row-b-input'), await s.evaluate(`document.querySelector('[data-testid="row-a-content"]').matches(':popover-open')`), await s.focusedId()], ['', '10/22/2026', false, 'row-b-trigger'], 'the fields, the first dialog and the focus after a pick in the second');
    },
  },
  {
    name: 'DatePicker with closeOnSelect off stays open after a pick',
    async run(s) {
      await s.tap('page-picker-open');
      await s.tap('dp-trigger');
      await s.mouseClickOn(day('2026-10-22'));
      s.equal([(await popup(s)).shown, await s.value('dp-input'), await selected(s)], [true, '10/22/2026', ['2026-10-22']], 'the popup, the text and the selected day after a click on October 22');
    },
  },
  {
    name: 'DatePicker opens on Alt+ArrowDown in the input with focus on today',
    async run(s) {
      await s.tap('page-picker');
      await s.focus('dp-input');
      await s.keyAtPage('Alt+ArrowDown');
      s.equal([await popup(s), await s.lastAction()], [{ shown: true, expanded: 'true', focus: day('2026-10-16') }, 'open: true (trigger-press)'], 'the popup and the last action after Alt+ArrowDown');
      await s.keyAtPage('Escape');
      s.equal(await popup(s), { shown: false, expanded: 'false', focus: 'dp-trigger' }, 'the popup after Escape');
    },
  },
  {
    name: 'DatePicker opens on the month of a typed date, reporting the value and then the month, and the opening before the month it turns back to',
    async run(s) {
      await s.tap('page-picker');
      await enter(s, 'dp-input', '03/09/2027');
      await s.tap('dp-trigger');
      s.equal([await s.text('dp-calendar-heading'), (await popup(s)).focus], ['March 2027', day('2027-03-09')], 'the heading and the focus as it opens');
      await s.keyAtPage('Escape');
      await enter(s, 'dp-input', '');
      await s.tap('dp-trigger');
      s.equal([await s.text('dp-calendar-heading'), await logs(s)], ['October 2026', ['0:2027-03-09(input-commit) 3:(input-commit) ', '0:2027-03(input-commit) 4:2026-10(imperative) ', '1:true(trigger-press) 2:false(escape-key) 4:true(trigger-press) ']], 'the heading after clearing and opening again, and the changes heard, the opening and the month it turns back to heard in one action');
    },
  },
  {
    name: 'DatePicker closes on a press outside, which reaches what it hits',
    async run(s) {
      await s.tap('page-picker');
      await s.mouseClickOn('dp-trigger');
      await s.mouseClickAt(410, 5);
      s.equal([await popup(s), await s.lastAction()], [{ shown: false, expanded: 'false', focus: 'dp-trigger' }, 'open: false (outside-press)'], 'the popup and the last action after a press on empty space');
      await s.mouseClickOn('dp-trigger');
      await s.mouseClickOn('picker-after');
      s.equal([await popup(s), await s.lastAction()], [{ shown: false, expanded: 'false', focus: 'picker-after' }, 'open: false (outside-press)'], 'the popup and the last action after a press on After');
      await s.mouseClickOn('dp-trigger');
      await s.mouseClickOn('dp-input');
      s.equal(await popup(s), { shown: false, expanded: 'false', focus: 'dp-input' }, 'the popup after a press on the input');
    },
  },
  {
    name: 'DatePicker closes when Tab leaves it, and a second press on its trigger closes it',
    async run(s) {
      await s.tap('page-picker');
      await s.tap('dp-trigger');
      await s.keyAtPage('Tab');
      const tabbed = [await popup(s), await s.lastAction()];
      await s.mouseClickOn('dp-trigger');
      await s.mouseClickOn('dp-trigger');
      s.equal([tabbed, await popup(s), await s.lastAction()], [[{ shown: false, expanded: 'false', focus: 'dp-clear' }, 'open: false (focus-out)'], { shown: false, expanded: 'false', focus: 'dp-trigger' }, 'open: false (trigger-press)'], 'the popup after Tab past the calendar, and after two presses on the trigger');
    },
  },
  {
    name: 'DatePicker keeps the dialog open and picks nothing when a press on a day moves off it before release',
    async run(s) {
      await s.tap('page-picker');
      await s.mouseClickOn('dp-trigger');
      const from = await s.boxOf(day('2026-10-21'));
      const to = await s.boxOf('dp-calendar-heading');
      await s.mouseAt(from.x + from.width / 2, from.y + from.height / 2, { to: [to.x + 4, to.y + to.height / 2], steps: 3 });
      s.equal([(await popup(s)).shown, await s.text('picker-calls'), await s.value('dp-input')], [true, '0', ''], 'the popup, the changes and the text after a press moved off October 21');
    },
  },
  {
    name: 'DatePicker presets select their value, show which is chosen and close the dialog, and one that can\'t be picked is disabled',
    async run(s) {
      await s.tap('page-picker-presets');
      await s.mouseClickOn('dp-trigger');
      await s.mouseClickOn('dp-preset-0');
      s.equal([await popup(s), await s.value('dp-input'), await logs(s)], [{ shown: false, expanded: 'false', focus: 'dp-trigger' }, '12/25/2026', ['1:2026-12-25(preset-press) ', '1:2026-12(preset-press) ', '0:true(trigger-press) 2:false(preset-press) ']], 'the popup, the text and the changes heard after Christmas');
      await s.tap('dp-trigger');
      s.equal([await s.attribute('dp-preset-0', 'aria-pressed'), await s.attribute('dp-preset-1', 'aria-pressed'), await s.text('dp-calendar-heading')], ['true', 'false', 'December 2026'], 'aria-pressed of Christmas and Today, and the heading, as it opens again');
      await s.keyAtPage('Tab');
      s.equal(await popup(s), { shown: true, expanded: 'true', focus: 'dp-preset-0' }, 'the popup after Tab from the calendar to the first preset');
      await s.tap('picker-back');
      await open(s, 'mode=single;presets;max=2026-11-30;unavailable=2026-10-16');
      await s.tap('dp-trigger');
      s.equal([await s.attribute('dp-preset-0', 'disabled'), await s.attribute('dp-preset-1', 'disabled'), await s.attribute('dp-preset-2', 'disabled')], ['', '', null], 'disabled on Christmas past max, on Today, which is unavailable, and on No date');
    },
  },
  {
    name: 'DatePicker with presets kept open turns the calendar to a preset\'s month',
    async run(s) {
      await open(s, 'mode=single;presets;keepOpen');
      await s.tap('dp-trigger');
      await s.pressIn('dp-content', 'button', 'Christmas', EXACT);
      s.equal([(await popup(s)).shown, await s.text('dp-calendar-heading'), await selected(s)], [true, 'December 2026', ['2026-12-25']], 'the popup, the heading and the selected day after Christmas');
    },
  },
  {
    name: 'DatePicker refuses typed dates past min and max, and their days are disabled',
    async run(s) {
      await s.tap('page-picker-bounds');
      await enter(s, 'dp-input', '10/26/2026');
      const typed = await s.attribute('dp-input', 'aria-invalid');
      await s.tap('dp-trigger');
      s.equal([typed, await s.attribute(day('2026-10-26'), 'aria-disabled'), await s.attribute(day('2026-10-25'), 'aria-disabled')], ['true', 'true', 'false'], 'aria-invalid after 10/26/2026, and aria-disabled on October 26 and 25');
    },
  },
  {
    name: 'DatePicker whose caller turns down a change goes back to the date it holds, reports each change once and takes a later one',
    async run(s) {
      await open(s, 'mode=single;value=2026-10-16;refuseOnce');
      await enter(s, 'dp-input', '10/20/2026');
      const refused = [await s.value('dp-input'), await s.text('picker-calls')];
      await enter(s, 'dp-input', '10/20/2026');
      s.equal([refused, await s.value('dp-input'), await s.text('picker-calls'), await s.text('picker-value')], [['10/16/2026', '1'], '10/20/2026', '2', '2026-10-20'], 'the text and the changes after the refused change, and after typing it again');
    },
  },
  {
    name: 'DatePicker whose caller turns down a picked date keeps the dialog open with focus on the day, reports the change once, and closes on a later pick it takes, by click and by key',
    async run(s) {
      await open(s, 'mode=single;value=2026-10-16;refuseOnce');
      await s.tap('dp-trigger');
      await s.mouseClickOn(day('2026-10-22'));
      const refused = [await popup(s), await s.value('dp-input'), await s.text('picker-calls'), await selected(s)];
      await s.mouseClickOn(day('2026-10-22'));
      const accepted = [await popup(s), await s.value('dp-input'), await s.text('picker-calls'), await s.lastAction()];
      await s.tap('dp-trigger');
      await s.keyAtPage('ArrowRight');
      await s.keyAtPage('Enter');
      s.equal([refused, accepted, await popup(s), await s.value('dp-input')], [[{ shown: true, expanded: 'true', focus: day('2026-10-22') }, '10/16/2026', '1', ['2026-10-16']], [{ shown: false, expanded: 'false', focus: 'dp-trigger' }, '10/22/2026', '2', 'open: false (item-press)'], { shown: false, expanded: 'false', focus: 'dp-trigger' }, '10/23/2026'], 'the popup, the text, the changes and the selection after the refused pick, after the accepted one and after Enter on October 23');
    },
  },
  {
    name: 'DateRangePicker whose caller turns down a picked range keeps the dialog open with focus on the end, and closes on a later range it takes',
    async run(s) {
      await open(s, 'mode=range;refuseOnce');
      await s.tap('dp-trigger');
      await s.mouseClickOn(day('2026-10-12'));
      await s.mouseClickOn(day('2026-10-15'));
      const refused = [await popup(s), await s.value('dp-start'), await s.value('dp-end'), await s.text('picker-calls')];
      await s.mouseClickOn(day('2026-10-12'));
      await s.mouseClickOn(day('2026-10-15'));
      s.equal([refused, await popup(s), await s.value('dp-end'), await s.text('picker-calls')], [[{ shown: true, expanded: 'true', focus: day('2026-10-15') }, '', '', '1'], { shown: false, expanded: 'false', focus: 'dp-trigger' }, '10/15/2026', '2'], 'the popup, the fields and the changes after the refused range, and after the range taken');
    },
  },
  {
    name: 'DateRangePicker whose caller turns down a range left with one end keeps both fields\' text and the start waiting, as upstream does',
    async run(s) {
      await open(s, 'mode=range;value=2026-10-20,2026-10-23;refuseOnce');
      await enter(s, 'dp-end', '');
      const kept = [await s.value('dp-start'), await s.value('dp-end'), await s.text('picker-value'), await s.text('picker-calls')];
      await s.tap('dp-trigger');
      s.equal([kept, await selected(s)], [['10/20/2026', '', '2026-10-20 to 2026-10-23', '1'], ['2026-10-20']], 'the fields, the value and the changes after the refused change, and the day the calendar marks');
    },
  },
  {
    name: 'DateRangePicker after Escape drops a start, a press on empty space or on a control outside reports outside-press',
    async run(s) {
      const seen = [];
      for (const [x, target] of [[410, null], [null, 'picker-after']]) {
        await s.tap('page-range');
        await s.mouseClickOn('dp-trigger');
        await s.mouseClickOn(day('2026-10-12'));
        await s.keyAtPage('Escape');
        const dropped = [(await popup(s)).shown, await s.value('dp-start')];
        if (target) await s.mouseClickOn(target); else await s.mouseClickAt(x, 5);
        seen.push([dropped, await popup(s), await s.lastAction()]);
        await s.tap('picker-back');
      }
      s.equal(seen, [[[true, ''], { shown: false, expanded: 'false', focus: 'dp-trigger' }, 'open: false (outside-press)'], [[true, ''], { shown: false, expanded: 'false', focus: 'picker-after' }, 'open: false (outside-press)']], 'after Escape dropped the start, a press on empty space and a press on After');
    },
  },
  {
    name: 'DatePicker after Tab moves focus inside the dialog, a press on a control outside reports outside-press',
    async run(s) {
      await s.tap('page-picker');
      await s.mouseClickOn('dp-trigger');
      await s.keyAtPage('Shift+Tab');
      const inside = await popup(s);
      await s.mouseClickOn('picker-after');
      s.equal([inside, await popup(s), await s.lastAction()], [{ shown: true, expanded: 'true', focus: 'dp-calendar-next' }, { shown: false, expanded: 'false', focus: 'picker-after' }, 'open: false (outside-press)'], 'after Shift+Tab inside and a press on After');
    },
  },
  {
    name: 'DatePickerClear empties text that isn\'t a date over no date at once, and a range start waiting by the next commit, and focuses the field',
    async run(s) {
      await s.tap('page-picker');
      await enter(s, 'dp-input', 'zz');
      const typed = [await s.value('dp-input'), await s.attribute('dp-input', 'aria-invalid')];
      await s.mouseClickOn('dp-clear');
      const single = [await s.value('dp-input'), await s.attribute('dp-input', 'aria-invalid'), await s.focusedId(), await s.text('picker-calls')];
      await s.tap('picker-back');
      await s.tap('page-range');
      await s.mouseClickOn('dp-trigger');
      await s.mouseClickOn(day('2026-10-12'));
      await s.mouseClickOn('dp-clear');
      const range = [await s.value('dp-start'), await s.focusedId()];
      await s.tap('dp-trigger');
      s.equal([typed, single, range, await selected(s), await s.value('dp-start')], [['zz', 'true'], ['', 'false', 'dp-input', '0'], ['', 'dp-start'], [], ''], 'Clear over invalid text, over a waiting start, and the calendar and the start after it');
    },
  },
  {
    name: 'DatePicker disabled or read-only puts back text a script writes into its field, beside a Clear disabled with it',
    async run(s) {
      const seen = [];
      for (const flag of ['disabled', 'readonly']) {
        await open(s, `mode=single;value=2026-10-20;${flag}`);
        await s.mouseClickOn('suggest');
        seen.push([await s.value('dp-input'), await s.text('picker-calls'), await s.attribute('dp-clear', 'disabled')]);
        await s.tap('picker-back');
      }
      s.equal(seen, [['10/20/2026', '0', ''], ['10/20/2026', '0', '']], 'the text, the changes and Clear\'s disabled after a script\'s text on a disabled and on a read-only picker');
    },
  },
  {
    name: 'DatePicker takes text a script replaces in its field as typed, for the next commit, and so does a range\'s end beside a waiting start',
    async run(s) {
      await s.tap('page-picker-value');
      await s.mouseClickOn('suggest');
      const typed = [await s.value('dp-input'), await s.text('picker-calls')];
      await s.focus('dp-input');
      await s.enterAtPage();
      const single = [await s.lastAction(), await s.value('dp-input')];
      await s.tap('picker-back');
      await open(s, 'mode=range;value=2026-10-20,2026-10-23');
      await s.tap('dp-trigger');
      await s.mouseClickOn(day('2026-10-05'));
      await s.mouseClickOn('picker-after');
      await s.mouseClickOn('suggest');
      const waiting = [await s.value('dp-start'), await s.value('dp-end'), await s.text('picker-calls')];
      await s.focus('dp-end');
      await s.enterAtPage();
      s.equal([typed, single, waiting, await s.lastAction()], [['11/02/2026', '0'], ['value: "2026-11-02" (input-commit)', '11/02/2026'], ['10/05/2026', '11/02/2026', '0'], 'value: ["2026-10-05","2026-11-02"] (input-commit)'], 'the field and the changes after the script\'s text, and after Enter, single and range');
    },
  },
  {
    name: 'DatePicker commits text again on Enter and on blur once a bound it broke is lifted',
    async run(s) {
      const seen = [];
      for (const m of ['single', 'range']) {
        await open(s, `mode=${m};max=2026-10-15`);
        const f = m === 'range' ? 'dp-end' : 'dp-input';
        if (m === 'range') await enter(s, 'dp-start', '10/10/2026');
        await s.focus(f);
        await s.rawType('10/20/2026');
        await s.enterAtPage();
        const refused = await s.attribute(f, 'aria-invalid');
        await s.mouseClickOn('relax');
        await s.focus(f);
        await s.enterAtPage();
        seen.push([refused, await s.attribute(f, 'aria-invalid'), await s.lastAction()]);
        await s.tap('picker-back');
        await open(s, `mode=${m};max=2026-10-15`);
        if (m === 'range') await enter(s, 'dp-start', '10/10/2026');
        await s.focus(f);
        await s.rawType('10/20/2026');
        await s.enterAtPage();
        await s.mouseClickOn('relax');
        await s.focus(f);
        await s.keyAtPage('Tab');
        seen.push([await s.attribute(f, 'aria-invalid'), await s.lastAction()]);
        await s.tap('picker-back');
      }
      s.equal(seen, [['true', 'false', 'value: "2026-10-20" (input-commit)'], ['false', 'value: "2026-10-20" (input-commit)'], ['true', 'false', 'value: ["2026-10-10","2026-10-20"] (input-commit)'], ['false', 'value: ["2026-10-10","2026-10-20"] (input-commit)']], 'aria-invalid and the last action after Enter past max, and after Enter or Tab once max is lifted, single and range');
    },
  },
  {
    name: 'DatePicker preset of the value already held drops invalid text, and a range preset drops a waiting start, so the next press starts a range',
    async run(s) {
      await open(s, 'mode=single;presets;value=2026-12-25;keepOpen');
      await enter(s, 'dp-input', 'bad');
      await s.mouseClickOn('dp-trigger');
      await s.mouseClickOn('dp-preset-0');
      const single = [await s.value('dp-input'), await s.attribute('dp-input', 'aria-invalid'), await s.text('picker-calls')];
      await s.tap('picker-back');
      await open(s, 'mode=range;presets;value=2026-10-10,2026-10-16');
      await s.mouseClickOn('dp-trigger');
      await s.mouseClickOn(day('2026-10-20'));
      await s.mouseClickOn('dp-preset-0');
      const held = [await popup(s), await s.value('dp-start'), await s.value('dp-end')];
      await s.mouseClickOn('dp-trigger');
      await s.mouseClickOn(day('2026-10-23'));
      s.equal([single, held, (await popup(s)).shown, await s.value('dp-start'), await s.value('dp-end'), await s.text('picker-calls')], [['12/25/2026', 'false', '0'], [{ shown: false, expanded: 'false', focus: 'dp-trigger' }, '10/10/2026', '10/16/2026'], true, '10/23/2026', '', '0'], 'the single field after the held preset, the range after it, and after a press on October 23');
    },
  },
  {
    name: 'DatePicker preset turns the calendar to its month and reports it, and leaves a second month that shows it',
    async run(s) {
      await open(s, 'mode=single;presets;keepOpen');
      await s.mouseClickOn('dp-trigger');
      await s.mouseClickOn('dp-preset-0');
      const one = [await s.text('dp-calendar-heading'), await logs(s)];
      await s.tap('picker-back');
      await open(s, 'mode=single;presets;keepOpen;months=2');
      await s.mouseClickOn('dp-trigger');
      await s.mouseClickOn('dp-calendar-next');
      await s.mouseClickOn('dp-preset-0');
      s.equal([one, await s.text('dp-calendar-heading'), await s.text('picker-month-log')], [['December 2026', ['1:2026-12-25(preset-press) ', '1:2026-12(preset-press) ', '0:true(trigger-press) ']], 'November 2026 – December 2026', '1:2026-11(next-press) '], 'the heading and the changes after Christmas from October, and with November and December shown');
    },
  },
  {
    name: 'DatePicker preset closes by its own press after a cancelled press on the trigger, and focus a script moves from a preset to the trigger closes nothing',
    async run(s) {
      await s.tap('page-picker-presets');
      await s.mouseClickOn('dp-trigger');
      for (let i = 0; i < 6 && (await s.focusedId()) !== 'dp-trigger'; i++) await s.keyAtPage('Shift+Tab');
      const a = await s.boxOf('dp-trigger');
      const b = await s.boxOf('picker-after');
      await s.mouseAt(a.x + a.width / 2, a.y + a.height / 2, { to: [b.x + 2, b.y + 2], steps: 5 });
      for (let i = 0; i < 8 && (await s.focusedId()) !== 'dp-preset-0'; i++) await s.keyAtPage('Tab');
      await s.enterAtPage();
      const chosen = [await popup(s), await s.lastAction()];
      await s.tap('picker-back');
      await s.tap('page-picker-presets');
      await s.mouseClickOn('dp-trigger');
      await s.focus('dp-preset-0');
      await s.focus('dp-trigger');
      s.equal([chosen, (await popup(s)).shown, await s.text('picker-open-log')], [[{ shown: false, expanded: 'false', focus: 'dp-trigger' }, 'open: false (preset-press)'], true, '0:true(trigger-press) '], 'the popup and the last action after Enter on Christmas, and the popup and openings after focus moved from a preset to the trigger');
    },
  },
  {
    name: 'DatePicker preset pressed with a mouse or with Enter closes the dialog with preset-press, and Enter on Next turns the month',
    async run(s) {
      await s.tap('page-picker-presets');
      await s.mouseClickOn('dp-trigger');
      await s.mouseClickOn('dp-preset-0');
      const clicked = [await popup(s), await s.value('dp-input'), await s.lastAction()];
      await s.tap('picker-back');
      await s.tap('page-picker-presets');
      await s.tap('dp-trigger');
      await s.focus('dp-calendar-next');
      await s.enterAtPage();
      const turned = await s.text('dp-calendar-heading');
      await s.focus('dp-preset-1');
      await s.enterAtPage();
      s.equal([clicked, turned, await popup(s), await s.value('dp-input'), await s.lastAction()], [[{ shown: false, expanded: 'false', focus: 'dp-trigger' }, '12/25/2026', 'open: false (preset-press)'], 'November 2026', { shown: false, expanded: 'false', focus: 'dp-trigger' }, '10/16/2026', 'open: false (preset-press)'], 'after a mouse click on Christmas, Enter on Next, and Enter on Today');
    },
  },
  {
    name: 'DatePicker dialog opens below the field by default, beside a trigger as tall as the field',
    async run(s) {
      await s.tap('page-picker');
      await s.tap('dp-trigger');
      const [field, trigger, content] = [await s.boxOf('dp-input'), await s.boxOf('dp-trigger'), await s.boxOf('dp-content')];
      s.equal([content.y >= field.y + field.height, content.y >= trigger.y + trigger.height, trigger.height === field.height], [true, true, true], 'the dialog below the field and the trigger, which is as tall as the field');
    },
  },
  {
    name: 'DatePicker closes when focus moves out after a touch inside that didn\'t click',
    async run(s) {
      await s.tap('page-picker');
      await s.tap('dp-trigger');
      const box = await s.boxOf('dp-calendar-heading');
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 4, y: box.y + 4 }] });
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + 60, y: box.y + 40 }] });
      await s.carrierCall('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await s.carrierCall('Emulation.setTouchEmulationEnabled', { enabled: false });
      const still = (await popup(s)).shown;
      await s.focus('picker-after');
      s.equal([still, await popup(s)], [true, { shown: false, expanded: 'false', focus: 'picker-after' }], 'the dialog after a touch that moved, and after focus moved to After');
    },
  },
  {
    name: 'DateRangePicker start typed in its input waits for an end picked in the calendar',
    async run(s) {
      await s.tap('page-range');
      await enter(s, 'dp-start', '10/20/2026');
      await s.tap('dp-trigger');
      await s.mouseClickOn(day('2026-10-23'));
      s.equal([await s.value('dp-start'), await s.value('dp-end'), (await popup(s)).shown, await s.lastAction(), await s.text('picker-calls')], ['10/20/2026', '10/23/2026', false, 'open: false (item-press)', '1'], 'the inputs, the popup, the last action and the changes after a press on October 23');
    },
  },
  {
    name: 'DateRangePicker opens on Alt+ArrowDown in its end input, and shows two months when asked',
    async run(s) {
      await open(s, 'mode=range;months=2;value=2026-10-20,2026-11-03');
      await s.focus('dp-end');
      await s.keyAtPage('Alt+ArrowDown');
      s.equal([await popup(s), await s.text('dp-calendar-heading'), await s.count('[data-testid="dp-content"] [role="grid"]')], [{ shown: true, expanded: 'true', focus: day('2026-10-20') }, 'October 2026 – November 2026', 2], 'the popup, the heading and the grids after Alt+ArrowDown');
    },
  },
  {
    name: 'DatePicker disabled disables its input and trigger, and read-only opens a calendar that picks nothing',
    async run(s) {
      await s.tap('page-picker-disabled');
      s.equal([await s.attribute('dp-input', 'disabled'), await s.attribute('dp-trigger', 'disabled')], ['', ''], 'disabled on the input and the trigger');
      await s.tap('picker-back');
      await s.tap('page-picker-readonly');
      await s.tap('dp-trigger');
      await s.keyAtPage('ArrowRight');
      await s.keyAtPage('Enter');
      s.equal([await s.attribute('dp-input', 'readonly'), (await popup(s)).focus, await s.text('picker-calls'), await s.value('dp-input')], ['', day('2026-10-21'), '0', '10/20/2026'], 'readonly on the input, the focus, the changes and the text after ArrowRight and Enter');
    },
  },
  {
    name: 'UncontrolledDatePicker holds the date typed and picked',
    async run(s) {
      await s.tap('page-picker-uncontrolled');
      await enter(s, 'dp-input', '11/02/2026');
      await s.tap('dp-trigger');
      await s.mouseClickOn(day('2026-11-04'));
      s.equal([await s.value('dp-input'), await s.text('picker-value-log')], ['11/04/2026', '0:2026-11-02(input-commit) 2:2026-11-04(item-press) '], 'the text and the changes heard');
    },
  },
  {
    name: 'DatePicker opened by a touch focuses its dialog',
    async run(s) {
      await s.tap('page-picker-value');
      await s.touchTap('dp-trigger');
      s.equal(await popup(s), { shown: true, expanded: 'true', focus: 'dp-content' }, 'the popup after a tap on the trigger');
    },
  },
  {
    name: 'DateRangePicker picking a start and an end fills both inputs, shows the start while the end is picked and closes after the end',
    async run(s) {
      await s.tap('page-range');
      s.equal([(await s.ax('dp-start'))?.name, (await s.ax('dp-end'))?.name, await s.attribute('dp-trigger', 'aria-label')], ['Start date', 'End date', 'Choose dates'], 'the inputs\' and the trigger\'s names');
      await s.tap('dp-trigger');
      await s.mouseClickOn(day('2026-10-12'));
      const waiting = [await s.value('dp-start'), await s.value('dp-end'), (await popup(s)).shown, await selected(s)];
      await s.hover(day('2026-10-14'));
      const preview = await selected(s);
      await s.mouseClickOn(day('2026-10-15'));
      s.equal([waiting, preview, await popup(s), await s.value('dp-end'), await s.lastAction(), await s.attribute('dp-trigger', 'aria-label')], [['10/12/2026', '', true, ['2026-10-12']], ['2026-10-12', '2026-10-13', '2026-10-14'], { shown: false, expanded: 'false', focus: 'dp-trigger' }, '10/15/2026', 'open: false (item-press)', 'Choose dates, Oct 12, 2026 to Oct 15, 2026'], 'the inputs and the popup while the end is picked, the preview, and the popup, the end, the last action and the trigger\'s name after it');
    },
  },
  {
    name: 'DateRangePicker takes each end from its own input and reports the range once both are set',
    async run(s) {
      await s.tap('page-range');
      await enter(s, 'dp-start', '10/20/2026');
      const waiting = [await s.text('picker-calls'), await s.value('dp-start')];
      await s.tap('dp-trigger');
      const marked = await selected(s);
      await s.keyAtPage('Escape');
      await enter(s, 'dp-end', '10/23/2026');
      s.equal([waiting, marked, await s.lastAction(), await s.text('picker-calls')], [['0', '10/20/2026'], ['2026-10-20'], 'value: ["2026-10-20","2026-10-23"] (input-commit)', '1'], 'the changes and the start before the end, the day marked in the calendar, and the last action and changes after it');
    },
  },
  {
    name: 'DateRangePicker marks an end before its start, one the range rules refuse or one that isn\'t a date invalid, and leaves the start valid',
    async run(s) {
      await open(s, 'mode=range;value=2026-10-20,2026-10-23;maxDays=5');
      const seen = [];
      for (const text of ['10/10/2026', '10/30/2026', 'not a date']) {
        await enter(s, 'dp-end', text);
        seen.push([await s.attribute('dp-end', 'aria-invalid'), await s.attribute('dp-start', 'aria-invalid'), await s.text('picker-value')]);
      }
      await enter(s, 'dp-end', '10/22/2026');
      s.equal([seen, await s.text('picker-value'), await s.attribute('dp-end', 'aria-invalid')], [Array(3).fill(['true', 'false', '2026-10-20 to 2026-10-23']), '2026-10-20 to 2026-10-22', 'false'], 'the inputs\' aria-invalid and the value after each end, and after 10/22/2026');
    },
  },
  {
    name: 'DateRangePicker Escape drops a start being picked before it closes the dialog',
    async run(s) {
      await s.tap('page-range');
      await s.tap('dp-trigger');
      await s.keyAtPage('ArrowRight');
      await s.keyAtPage('Enter');
      await s.keyAtPage('Escape');
      const dropped = [(await popup(s)).shown, await s.value('dp-start'), await selected(s)];
      await s.keyAtPage('Escape');
      s.equal([dropped, await popup(s), await s.lastAction()], [[true, '', []], { shown: false, expanded: 'false', focus: 'dp-trigger' }, 'open: false (escape-key)'], 'the popup, the start and the selection after the first Escape, and the popup after the second');
    },
  },
  {
    name: 'DateRangePicker presets select a range, and one the range rules refuse is disabled',
    async run(s) {
      await s.tap('page-range-presets');
      await s.tap('dp-trigger');
      await s.mouseClickOn(day('2026-10-05'));
      await s.pressIn('dp-content', 'button', 'Last 7 days', EXACT);
      s.equal([await s.value('dp-start'), await s.value('dp-end'), await popup(s), await s.lastAction()], ['10/10/2026', '10/16/2026', { shown: false, expanded: 'false', focus: 'dp-trigger' }, 'open: false (preset-press)'], 'the inputs, the popup and the last action after Last 7 days');
      await s.tap('dp-trigger');
      s.equal([await s.attribute('dp-preset-0', 'aria-pressed'), await selected(s)], ['true', ['2026-10-10', '2026-10-11', '2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16']], 'aria-pressed of Last 7 days and the days selected as it opens again');
      await s.tap('picker-back');
      await open(s, 'mode=range;presets;maxDays=6');
      await s.tap('dp-trigger');
      s.equal([await s.attribute('dp-preset-0', 'disabled'), await s.attribute('dp-preset-1', 'disabled')], ['', null], 'disabled on Last 7 days and Next work week with at most six days');
    },
  },
  {
    name: 'UncontrolledDateRangePicker holds the range picked, and Clear on a controlled one empties both ends',
    async run(s) {
      await s.tap('page-range-uncontrolled');
      await s.tap('dp-trigger');
      await s.mouseClickOn(day('2026-10-05'));
      await s.mouseClickOn(day('2026-10-07'));
      const held = [await s.value('dp-start'), await s.value('dp-end')];
      await s.tap('picker-back');
      await s.tap('page-range-value');
      await s.tap('dp-clear');
      s.equal([held, await s.value('dp-start'), await s.value('dp-end'), await s.focusedId()], [['10/05/2026', '10/07/2026'], '', '', 'dp-start'], 'the uncontrolled range, and the inputs and focus after Clear');
    },
  },
  {
    name: 'DatePicker opened from an action focuses the selected date, reports the opening as imperative and gives focus to its trigger on Escape',
    async run(s) {
      await s.tap('page-picker-value');
      await s.tap('picker-open-code');
      const opened = [await popup(s), await s.lastAction()];
      await s.keyAtPage('Escape');
      s.equal([opened, await popup(s)], [[{ shown: true, expanded: 'true', focus: day('2026-10-20') }, 'open: true (imperative)'], { shown: false, expanded: 'false', focus: 'dp-trigger' }], 'the popup and the last action as it opens, and the popup after Escape, which gives focus to the trigger');
    },
  },
  {
    name: 'DatePicker has no layout finding at the largest text size, open and closed, single and range',
    async run(s) {
      await s.tap('page-picker-value');
      s.equal(await s.largestText('the closed date picker'), [], 'largest text size findings while closed');
      await s.tap('dp-trigger');
      s.equal([(await popup(s)).shown, (await s.largestText('the open date picker')).filter((line) => !overPage(line))], [true, []], 'the popup and the findings while open, apart from the open dialog lying over the page');
      await s.tap('picker-back');
      await s.tap('page-range-value');
      s.equal(await s.largestText('the closed range date picker'), [], 'largest text size findings of the closed range picker');
      await s.tap('dp-trigger');
      s.equal([(await popup(s)).shown, (await s.largestText('the open range date picker')).filter((line) => !overPage(line))], [true, []], 'the popup and the findings of the open range picker, apart from the open dialog lying over the page');
    },
  },
  {
    name: 'DatePicker IDs the README names resolve, a day of the month before included',
    async run(s) {
      await open(s, 'mode=single;presets');
      await s.tap('dp-trigger');
      s.equal(await s.evaluate(`['dp-input', 'dp-trigger', 'dp-content', 'dp-hint', 'dp-calendar', 'dp-calendar-day-2026-10-16', 'dp-calendar-outside-2026-09-27', 'dp-preset-0'].filter((id) => !document.getElementById(id))`), [], 'the IDs with no element');
    },
  },
  {
    name: 'DatePicker IDs are unique, and no page of the date picker app holds a fragment link without a target',
    async run(s) {
      const pages = await s.evaluate(`[...document.querySelectorAll('[data-testid^="page-"]')].map((el) => el.dataset.testid).filter((id) => !['page-root', 'page-picker-custom', 'page-picker-custom-german', 'page-picker-corpus'].includes(id))`);
      const found = [];
      for (const page of pages) {
        await s.tap(page);
        if (await s.count('[data-testid="dp-trigger"]:not([disabled])')) await s.tap('dp-trigger');
        const [dupes, links] = await s.evaluate(`(() => { const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); return [ids.filter((v, i) => ids.indexOf(v) < i), [...document.querySelectorAll('a[href^="#"]')].map((a) => a.hash).filter((h) => !document.getElementById(decodeURIComponent(h.slice(1))))]; })()`);
        if (dupes.length || links.length) found.push([page, dupes, links]);
        await s.keyAtPage('Escape');
        await s.tap('picker-back');
      }
      s.equal([pages.length > 10, found], [true, []], 'pages read, and pages with an ID used twice or a fragment link without a target');
    },
  },
  {
    name: 'DatePicker opens on a click with focus on the selected date, moves with the arrows and picks with Enter in WebKit',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt('page-picker-value');
      await w.click(page, 'dp-trigger');
      const opened = await w.focusedId(page);
      await w.key(page, 'ArrowRight');
      await w.key(page, 'Enter');
      w.equal([opened, await w.focusedId(page), await page.locator('[data-testid="dp-input"]').inputValue(), await page.locator('[data-testid="last-action"]').textContent()], [day('2026-10-20'), 'dp-trigger', '10/21/2026', 'open: false (item-press)'], 'the focus as it opened, and the focus, the text and the last action after ArrowRight and Enter');
    },
  },
  {
    name: 'DatePicker drops typed invalid text once the value changes externally and does not restore it if the value returns',
    async run(s) {
      await s.tap('page-picker-value');
      await enter(s, 'dp-input', 'not a date');
      const before = [await s.attribute('dp-input', 'aria-invalid'), await s.value('dp-input')];
      await s.tap('picker-elsewhere');
      const afterElsewhere = [await s.attribute('dp-input', 'aria-invalid'), await s.value('dp-input')];
      await s.tap('dp-trigger');
      await s.tap('dp-calendar-previous');
      await s.tap(day('2026-10-20'));
      const returned = [await s.attribute('dp-input', 'aria-invalid'), await s.value('dp-input')];
      s.equal([before, afterElsewhere, returned], [['true', 'not a date'], ['false', '11/05/2026'], ['false', '10/20/2026']], 'invalid draft before change, formatted value after external change, and formatted value after returning to 2026-10-20');
    },
  },
];
