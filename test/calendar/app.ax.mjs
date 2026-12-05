import { readFileSync } from 'node:fs';

const EXACT = { exact: true };
const CORPUS = JSON.parse(readFileSync(new URL('./calendar-corpus.json', import.meta.url), 'utf8'));
const day = (date) => `cal-day-${date}`;
const name = (date) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))));
const open = async (s, config) => {
  await s.forceInput('calendar-config', config);
  await s.tap('page-calendar-custom');
};
const stops = (evaluate) => evaluate(`[...document.querySelectorAll('[role="gridcell"][tabindex="0"]')].map((el) => el.dataset.testid.slice('cal-day-'.length))`);
const selected = (evaluate) => evaluate(`[...document.querySelectorAll('[role="gridcell"][aria-selected="true"]')].map((el) => el.dataset.testid.slice('cal-day-'.length))`);
const focusedDate = async (focusedId) => (await focusedId())?.replace(/^cal-day-/, '') ?? null;
const headers = (evaluate, grid = 'cal-grid-0') => evaluate(`[...document.querySelectorAll('[data-testid="${grid}"] [role="columnheader"]')].map((el) => [el.textContent, el.getAttribute('aria-label')])`);

const corpusCheck = (kinds, what) => async ({ tap, evaluate, equal }) => {
  await tap('page-calendar-corpus');
  const rows = CORPUS.cases.filter((row) => kinds.includes(row[0]));
  const answers = [];
  for (let at = 0; at < rows.length; at += 25) {
    const chunk = rows.slice(at, at + 25);
    await evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="calendar-corpus"]'), ${JSON.stringify(chunk.map((row) => row.slice(0, -1).join(';')).join('\n'))})`);
    answers.push(...await evaluate(`Array.from({ length: ${chunk.length} }, (_, i) => document.querySelector('[data-testid="corpus-' + i + '"]')?.textContent ?? 'missing')`));
  }
  const mismatches = rows.map((row, i) => [row, answers[i]]).filter(([row, answer]) => answer !== row.at(-1)).map(([row, answer]) => `${row.slice(0, -1).join(';')} gave ${answer}, expected ${row.at(-1)}`);
  equal(mismatches.slice(0, 5), [], `${what} that differ from upstream's, ${mismatches.length} of ${rows.length}`);
};

export default [
  {
    name: 'Calendar month grids follow upstream\'s gridWeeks over every grid in the recorded corpus: week start, leading and trailing days, five or six weeks, and outside days hidden at inner edges',
    run: corpusCheck(['grid'], 'grids'),
  },
  {
    name: 'Calendar key moves follow upstream\'s moveDate over every move in the recorded corpus, clamped to min and max',
    run: corpusCheck(['move', 'show'], 'moves and the months shown for them'),
  },
  {
    name: 'RangeCalendar presses follow upstream\'s pressRange over every press in the recorded corpus, with fewest and most days and unavailable dates, and dates match upstream\'s matchesDate',
    run: corpusCheck(['range', 'match'], 'presses and matches'),
  },
  {
    name: 'Calendar Tab stop follows upstream\'s preferredDate and roving stop over every calendar in the recorded corpus',
    run: corpusCheck(['stop'], 'Tab stops'),
  },
  {
    name: 'Calendar shows a month as a grid named by its month, of days under weekday headers named in full',
    async run({ tap, one, text, attribute, evaluate, ax, equal }) {
      await tap('page-calendar');
      equal(await text('cal-heading'), 'October 2026', 'the heading');
      equal(await one('grid', 'October 2026', EXACT), 'cal-grid-0', 'the grid named October 2026');
      equal(await headers(evaluate), [['Sun', 'Sunday'], ['Mon', 'Monday'], ['Tue', 'Tuesday'], ['Wed', 'Wednesday'], ['Thu', 'Thursday'], ['Fri', 'Friday'], ['Sat', 'Saturday']], 'each column header\'s text and name');
      equal(await evaluate(`document.querySelectorAll('[data-testid="cal-grid-0"] [role="row"]').length`), 6, 'the rows: the weekday headers and five weeks');
      equal([await text(day('2026-10-16')), await attribute(day('2026-10-16'), 'aria-label'), (await ax(day('2026-10-16')))?.name], ['16', 'Oct 16, 2026', 'Oct 16, 2026'], 'the text, label and accessible name of October 16');
      equal([await attribute(day('2026-10-16'), 'aria-current'), await attribute(day('2026-10-17'), 'aria-current')], ['date', null], 'aria-current on today and on the day after');
      equal([await text(day('2026-09-27')), await attribute(day('2026-09-27'), 'tabindex'), await attribute(day('2026-09-27'), 'aria-selected')], ['27', '-1', null], 'the outside day September 27: shown, out of the Tab order, with no aria-selected');
    },
  },
  {
    name: 'Calendar puts its Tab stop on the selected date, else today, else the first date that can be picked',
    async run(s) {
      await s.tap('page-calendar-value');
      s.equal(await stops(s.evaluate), ['2026-10-20'], 'the Tab stop with October 20 selected');
      await s.focus('cal-next');
      await s.keyAtPage('Tab');
      s.equal(await s.focusedId(), day('2026-10-20'), 'the focus after Tab from Next');
      await s.tap('calendar-back');
      await s.tap('page-calendar');
      s.equal(await stops(s.evaluate), ['2026-10-16'], 'the Tab stop with nothing selected: today');
      await s.tap('calendar-back');
      await open(s, 'mode=single;month=2026-11;min=2026-11-03');
      s.equal(await stops(s.evaluate), ['2026-11-03'], 'the Tab stop in November with min November 3');
    },
  },
  {
    name: 'Calendar Tab leaves the grid after one stop, and Shift+Tab comes back to it',
    async run({ tap, focus, keyAtPage, focusedId, equal }) {
      await tap('page-calendar');
      await focus(day('2026-10-16'));
      await keyAtPage('Tab');
      equal(await focusedId(), 'calendar-jump', 'the focus after Tab from today');
      await keyAtPage('Shift+Tab');
      equal(await focusedId(), day('2026-10-16'), 'the focus after Shift+Tab');
    },
  },
  {
    name: 'Calendar arrow keys move focus by day and week, and the Tab stop follows',
    async run({ tap, focus, keyAtPage, focusedId, evaluate, equal }) {
      await tap('page-calendar');
      await focus(day('2026-10-16'));
      const seen = [];
      for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
        await keyAtPage(key);
        seen.push(await focusedDate(focusedId));
      }
      equal(seen, ['2026-10-17', '2026-10-24', '2026-10-23', '2026-10-16'], 'the focus after ArrowRight, ArrowDown, ArrowLeft and ArrowUp');
      equal(await stops(evaluate), ['2026-10-16'], 'the Tab stop');
    },
  },
  {
    name: 'Calendar moving past the month\'s edge shows the next month and focuses the day there',
    async run({ tap, focus, keyAtPage, focusedId, text, evaluate, equal }) {
      await tap('page-calendar-oct31');
      await focus(day('2026-10-31'));
      await keyAtPage('ArrowRight');
      equal([await focusedDate(focusedId), await text('cal-heading'), await text('last-action'), await stops(evaluate)], ['2026-11-01', 'November 2026', 'month: "2026-11" (list-navigation)', ['2026-11-01']], 'the focus, heading, last action and Tab stop after ArrowRight from October 31');
      await keyAtPage('ArrowUp');
      equal([await focusedDate(focusedId), await text('cal-heading')], ['2026-10-25', 'October 2026'], 'the focus and heading after ArrowUp');
    },
  },
  {
    name: 'Calendar Page Up and Page Down move by month, and with Shift by year',
    async run({ tap, focus, keyAtPage, focusedId, text, equal }) {
      await tap('page-calendar');
      await focus(day('2026-10-16'));
      const seen = [];
      for (const key of ['PageDown', 'Shift+PageDown', 'PageUp', 'Shift+PageUp']) {
        await keyAtPage(key);
        seen.push(`${await focusedDate(focusedId)} ${await text('cal-heading')}`);
      }
      equal(seen, ['2026-11-16 November 2026', '2027-11-16 November 2027', '2027-10-16 October 2027', '2026-10-16 October 2026'], 'the focus and heading after each key');
    },
  },
  {
    name: 'Calendar keeps the day of the month when moving by month, or takes the month\'s last day',
    async run(s) {
      await open(s, 'mode=single;value=2027-01-31;month=2027-01');
      await s.focus(day('2027-01-31'));
      await s.keyAtPage('PageDown');
      s.equal(await focusedDate(s.focusedId), '2027-02-28', 'the focus after Page Down from January 31');
      await s.keyAtPage('Shift+PageUp');
      s.equal(await focusedDate(s.focusedId), '2026-02-28', 'the focus after Shift+Page Up');
    },
  },
  {
    name: 'Calendar Home and End go to the first and last day of the week',
    async run({ tap, focus, keyAtPage, focusedId, equal }) {
      await tap('page-calendar');
      await focus(day('2026-10-14'));
      await keyAtPage('Home');
      const home = await focusedDate(focusedId);
      await keyAtPage('End');
      equal([home, await focusedDate(focusedId)], ['2026-10-11', '2026-10-17'], 'the focus after Home, then End');
    },
  },
  {
    name: 'Calendar starts its weeks on the day its caller gives and writes its names in the app\'s language',
    async run({ tap, text, evaluate, equal }) {
      await tap('page-calendar-german');
      equal(await text('cal-heading'), 'Oktober 2026', 'the heading in German');
      equal((await headers(evaluate)).map(([label, full]) => `${label} ${full}`), ['Mo Montag', 'Di Dienstag', 'Mi Mittwoch', 'Do Donnerstag', 'Fr Freitag', 'Sa Samstag', 'So Sonntag'], 'the column headers, Monday first');
      equal(await evaluate(`document.querySelector('[data-testid="cal-grid-0"] [role="gridcell"]').dataset.testid`), day('2026-09-28'), 'the first day the grid shows');
      equal(await evaluate(`document.querySelector('[data-testid="${day('2026-10-16')}"]').getAttribute('aria-label')`), '16.10.2026', 'October 16\'s label in German');
    },
  },
  {
    name: 'Calendar press on a day selects it and focuses it',
    async run({ tap, focusedId, text, evaluate, equal }) {
      await tap('page-calendar');
      await tap(day('2026-10-20'));
      equal([await text('last-action'), await selected(evaluate), await focusedDate(focusedId)], ['value: "2026-10-20" (item-press)', ['2026-10-20'], '2026-10-20'], 'the last action, the selected days and the focus');
    },
  },
  {
    name: 'Calendar Enter on a focused day selects it',
    async run({ tap, focus, keyAtPage, text, equal }) {
      await tap('page-calendar');
      await focus(day('2026-10-16'));
      await keyAtPage('ArrowRight');
      await keyAtPage('Enter');
      equal(await text('last-action'), 'value: "2026-10-17" (item-press)', 'the last action');
    },
  },
  {
    name: 'Calendar Space on a focused day selects it',
    async run({ tap, focus, keyAtPage, text, equal }) {
      await tap('page-calendar');
      await focus(day('2026-10-16'));
      await keyAtPage('ArrowRight');
      await keyAtPage('Space');
      equal(await text('last-action'), 'value: "2026-10-17" (item-press)', 'the last action');
    },
  },
  {
    name: 'Calendar Previous and Next show the month before and after, the heading announces it, and the Tab stop stays in the grid',
    async run({ tap, text, attribute, evaluate, equal }) {
      await tap('page-calendar');
      equal(await attribute('cal-heading', 'aria-live'), 'polite', 'aria-live on the heading');
      await tap('cal-next');
      equal([await text('cal-heading'), await text('last-action'), await stops(evaluate)], ['November 2026', 'month: "2026-11" (next-press)', ['2026-11-01']], 'the heading, last action and Tab stop after Next');
      await tap('cal-previous');
      await tap('cal-previous');
      equal([await text('cal-heading'), await text('last-action'), await stops(evaluate)], ['September 2026', 'month: "2026-09" (previous-press)', ['2026-09-01']], 'the heading, last action and Tab stop after Previous twice');
      await tap('cal-next');
      equal(await stops(evaluate), ['2026-10-16'], 'the Tab stop back in October: today');
    },
  },
  {
    name: 'Calendar min and max stop keys there and turn off Previous and Next at their months',
    async run(s) {
      await open(s, 'mode=single;min=2026-10-10;max=2026-10-20;value=2026-10-12');
      s.equal([await s.attribute('cal-previous', 'aria-disabled'), await s.attribute('cal-next', 'aria-disabled'), await s.attribute(day('2026-10-09'), 'aria-disabled'), await s.attribute(day('2026-10-09'), 'tabindex')], ['true', 'true', 'true', null], 'aria-disabled on Previous, Next and October 9, and October 9\'s tabindex');
      await s.focus(day('2026-10-12'));
      await s.keyAtPage('ArrowUp');
      const up = await focusedDate(s.focusedId);
      await s.keyAtPage('PageDown');
      s.equal([up, await focusedDate(s.focusedId)], ['2026-10-10', '2026-10-20'], 'the focus after ArrowUp, then Page Down');
      await s.mouseClickOn(day('2026-10-21'));
      s.equal([await s.text('last-action'), await focusedDate(s.focusedId)], ['', '2026-10-20'], 'the last action and focus after a press on October 21');
      await s.tap('cal-next');
      s.equal([await s.text('last-action'), await s.text('cal-heading')], ['', 'October 2026'], 'the last action and heading after a press on Next');
    },
  },
  {
    name: 'Calendar press on a day before min or after max leaves focus where it was',
    async run(s) {
      await open(s, 'mode=single;min=2026-10-10;max=2026-10-25');
      await s.focus(day('2026-10-16'));
      await s.mouseClickOn(day('2026-10-05'));
      await s.mouseClickOn(day('2026-10-28'));
      s.equal([await focusedDate(s.focusedId), await stops(s.evaluate), await s.text('last-action')], ['2026-10-16', ['2026-10-16'], ''], 'the focus, the Tab stop and the last action');
    },
  },
  {
    name: 'Calendar unavailable dates can be focused but not selected',
    async run(s) {
      await s.tap('page-calendar-weekends');
      s.equal([await s.attribute(day('2026-10-17'), 'aria-disabled'), await s.attribute(day('2026-10-16'), 'aria-disabled')], ['true', 'false'], 'aria-disabled on Saturday October 17 and Friday October 16');
      await s.focus(day('2026-10-16'));
      await s.keyAtPage('ArrowRight');
      s.equal(await focusedDate(s.focusedId), '2026-10-17', 'the focus after ArrowRight onto Saturday');
      await s.keyAtPage('Enter');
      await s.tap(day('2026-10-18'));
      s.equal([await s.text('last-action'), await focusedDate(s.focusedId)], ['', '2026-10-18'], 'the last action after Enter on Saturday and a press on Sunday, and the focus the press moved');
    },
  },
  {
    name: 'Calendar deselectable clears the selected date when it is pressed again',
    async run(s) {
      await open(s, 'mode=single;deselectable;value=2026-10-16');
      await s.tap(day('2026-10-16'));
      s.equal([await s.text('last-action'), await selected(s.evaluate)], ['value: null (item-press)', []], 'the last action and the selection after a press on the selected date');
      await s.tap(day('2026-10-16'));
      s.equal(await s.text('last-action'), 'value: "2026-10-16" (item-press)', 'the last action after a second press');
    },
  },
  {
    name: 'Calendar press on the selected date again reports nothing unless it is deselectable',
    async run(s) {
      await s.tap('page-calendar-value');
      await s.tap(day('2026-10-20'));
      await s.focus(day('2026-10-20'));
      await s.keyAtPage('Enter');
      s.equal(await s.text('last-action'), '', 'the last action after a press and Enter on the selected date');
    },
  },
  {
    name: 'MultipleCalendar presses toggle dates and keep them sorted',
    async run(s) {
      await s.tap('page-calendar-multiple');
      await s.tap(day('2026-10-20'));
      await s.tap(day('2026-10-02'));
      s.equal([await s.text('last-action'), await selected(s.evaluate)], ['value: ["2026-10-02","2026-10-20"] (item-press)', ['2026-10-02', '2026-10-20']], 'the last action and the selection after two presses');
      await s.tap(day('2026-10-20'));
      s.equal(await s.text('last-action'), 'value: ["2026-10-02"] (item-press)', 'the last action after pressing October 20 again');
    },
  },
  {
    name: 'RangeCalendar two presses pick a range, previewed in between',
    async run(s) {
      await s.tap('page-calendar-range');
      await s.tap(day('2026-10-16'));
      await s.hover(day('2026-10-19'));
      s.equal([await selected(s.evaluate), await s.text('last-action')], [['2026-10-16', '2026-10-17', '2026-10-18', '2026-10-19'], ''], 'the days the preview selects and the last action while hovering October 19');
      await s.tap(day('2026-10-19'));
      s.equal([await s.text('last-action'), await selected(s.evaluate)], ['value: ["2026-10-16","2026-10-19"] (item-press)', ['2026-10-16', '2026-10-17', '2026-10-18', '2026-10-19']], 'the last action and the selection');
    },
  },
  {
    name: 'RangeCalendar ends a range before its start, which then becomes its end, and previews that way',
    async run(s) {
      await s.tap('page-calendar-range');
      await s.tap(day('2026-10-20'));
      await s.hover(day('2026-10-17'));
      s.equal(await selected(s.evaluate), ['2026-10-17', '2026-10-18', '2026-10-19', '2026-10-20'], 'the preview while hovering October 17');
      await s.tap(day('2026-10-17'));
      s.equal(await s.text('last-action'), 'value: ["2026-10-17","2026-10-20"] (item-press)', 'the last action');
    },
  },
  {
    name: 'RangeCalendar keys preview the end and Escape drops the start',
    async run(s) {
      await open(s, 'mode=range;value=2026-10-05,2026-10-07');
      await s.focus(day('2026-10-05'));
      await s.keyAtPage('ArrowDown');
      await s.keyAtPage('Enter');
      await s.keyAtPage('ArrowRight');
      await s.keyAtPage('ArrowRight');
      s.equal(await selected(s.evaluate), ['2026-10-12', '2026-10-13', '2026-10-14'], 'the preview after Enter on October 12 and two ArrowRight');
      await s.keyAtPage('Escape');
      s.equal(await selected(s.evaluate), ['2026-10-05', '2026-10-06', '2026-10-07'], 'the selection after Escape');
      await s.keyAtPage('Enter');
      await s.keyAtPage('ArrowDown');
      await s.keyAtPage('Enter');
      s.equal(await s.text('last-action'), 'value: ["2026-10-14","2026-10-21"] (item-press)', 'the last action after Enter, ArrowDown and Enter');
    },
  },
  {
    name: 'RangeCalendar keeps to its fewest and most days and to unavailable dates, keeping its start through an end they refuse',
    async run(s) {
      await open(s, 'mode=range;minDays=3;maxDays=5');
      await s.tap(day('2026-10-12'));
      s.equal([await selected(s.evaluate), await s.text('last-action')], [['2026-10-12'], ''], 'the range start alone selected, and nothing reported, after the first press');
      const disabled = async (dates) => Promise.all(dates.map((date) => s.attribute(day(date), 'aria-disabled')));
      s.equal(await disabled(['2026-10-11', '2026-10-13', '2026-10-17', '2026-10-07', '2026-10-12', '2026-10-14', '2026-10-16', '2026-10-08', '2026-10-10']), ['true', 'true', 'true', 'true', 'false', 'false', 'false', 'false', 'false'], 'aria-disabled on October 11, 13, 17 and 7, which can\'t end the range, and on 12, 14, 16, 8 and 10, which can');
      await s.tap(day('2026-10-13'));
      await s.tap(day('2026-10-19'));
      s.equal(await s.text('last-action'), '', 'the last action after presses on October 13 and 19');
      await s.tap(day('2026-10-15'));
      s.equal(await s.text('last-action'), 'value: ["2026-10-12","2026-10-15"] (item-press)', 'the last action after a press on October 15');
      await s.tap('calendar-back');
      await s.tap('page-calendar-range-rules');
      await s.tap(day('2026-10-16'));
      s.equal(await disabled(['2026-10-16', '2026-10-18', '2026-10-20', '2026-10-15', '2026-10-17', '2026-10-22']), ['false', 'false', 'false', 'true', 'true', 'true'], 'aria-disabled with an unavailable October 21 after a press on October 16');
      await s.tap(day('2026-10-23'));
      s.equal(await s.text('last-action'), '', 'the last action after a press on October 23, past October 21');
      await s.tap(day('2026-10-18'));
      s.equal([await s.text('last-action'), await s.attribute(day('2026-10-17'), 'aria-disabled')], ['value: ["2026-10-16","2026-10-18"] (item-press)', 'false'], 'the last action after a press on October 18, and aria-disabled on October 17 once the range is picked');
    },
  },
  {
    name: 'RangeCalendar with allowUnavailable takes a range over an unavailable date',
    async run(s) {
      await open(s, 'mode=range;unavailable=2026-10-20;allowUnavailable');
      await s.tap(day('2026-10-16'));
      await s.tap(day('2026-10-22'));
      s.equal(await s.text('last-action'), 'value: ["2026-10-16","2026-10-22"] (item-press)', 'the last action');
      await s.tap('calendar-back');
      await open(s, 'mode=range;unavailable=2026-10-20');
      await s.tap(day('2026-10-16'));
      await s.tap(day('2026-10-22'));
      s.equal(await s.text('last-action'), '', 'the last action without allowUnavailable');
    },
  },
  {
    name: 'Calendar shows two months side by side, with outside days only at the edges, and focus moves between them without turning',
    async run(s) {
      await s.tap('page-calendar-two');
      s.equal([await s.text('cal-heading'), await s.count('[role="grid"]'), await s.count(`[data-testid="${day('2026-10-31')}"]`), await s.count(`[data-testid="${day('2026-11-01')}"]`)], ['October 2026 – November 2026', 2, 1, 1], 'the heading, the grids, and the days shown for October 31 and November 1');
      s.equal([await s.attribute('cal-grid-0', 'aria-label'), await s.attribute('cal-grid-1', 'aria-label'), await s.text(day('2026-09-27')), await s.text(day('2026-12-05'))], ['October 2026', 'November 2026', '27', '5'], 'each grid\'s name and the outside days at the outer edges');
      await s.focus(day('2026-10-31'));
      await s.keyAtPage('ArrowRight');
      s.equal([await focusedDate(s.focusedId), await s.text('cal-heading')], ['2026-11-01', 'October 2026 – November 2026'], 'the focus and heading after ArrowRight');
      await s.keyAtPage('PageDown');
      s.equal([await focusedDate(s.focusedId), await s.text('cal-heading')], ['2026-12-01', 'November 2026 – December 2026'], 'the focus and heading after Page Down');
    },
  },
  {
    name: 'Calendar with two months paged turns both months at once',
    async run(s) {
      await s.tap('page-calendar-two-paged');
      await s.tap('cal-next');
      s.equal([await s.text('cal-heading'), await s.text('last-action')], ['December 2026 – January 2027', 'month: "2026-12" (next-press)'], 'the heading and last action after Next');
      await s.focus(day('2026-12-01'));
      await s.keyAtPage('ArrowLeft');
      s.equal([await focusedDate(s.focusedId), await s.text('cal-heading')], ['2026-11-30', 'October 2026 – November 2026'], 'the focus and heading after ArrowLeft from December 1');
    },
  },
  {
    name: 'Calendar press on a day of the next month selects it, shows its month and focuses it',
    async run(s) {
      await open(s, 'mode=single;month=2026-09');
      await s.tap(day('2026-10-01'));
      s.equal([await s.text('last-action'), await s.text('cal-heading'), await focusedDate(s.focusedId), await selected(s.evaluate)], ['month: "2026-10" (item-press)', 'October 2026', '2026-10-01', ['2026-10-01']], 'the last action, heading, focus and selection');
    },
  },
  {
    name: 'Calendar press on another month\'s day before min keeps the month and leaves focus on the day that had it',
    async run(s) {
      await open(s, 'mode=single;min=2026-10-01');
      s.equal(await s.attribute(day('2026-09-28'), 'aria-disabled'), 'true', 'aria-disabled on September 28');
      await s.focus(day('2026-10-16'));
      await s.mouseClickOn(day('2026-09-28'));
      s.equal([await s.text('cal-heading'), await s.text('last-action'), await focusedDate(s.focusedId)], ['October 2026', '', '2026-10-16'], 'the heading, last action and focus');
      await s.keyAtPage('ArrowRight');
      s.equal(await focusedDate(s.focusedId), '2026-10-17', 'the focus after ArrowRight');
      await s.tap('calendar-back');
      await open(s, 'mode=single;min=2026-09-29');
      await s.tap(day('2026-09-28'));
      s.equal(await s.text('cal-heading'), 'October 2026', 'the heading after a press on September 28 with min September 29');
      await s.tap('calendar-back');
      await open(s, 'mode=single;month=2026-11;max=2026-11-30');
      await s.tap(day('2026-12-02'));
      s.equal(await s.text('cal-heading'), 'November 2026', 'the heading after a press on December 2 with max November 30');
    },
  },
  {
    name: 'Calendar press on another month\'s unavailable day still shows its month, picking nothing',
    async run(s) {
      await open(s, 'mode=single;unavailable=2026-09-28');
      await s.tap(day('2026-09-28'));
      s.equal([await s.text('cal-heading'), await s.text('last-action'), await selected(s.evaluate)], ['September 2026', 'month: "2026-09" (item-press)', []], 'the heading, last action and selection');
    },
  },
  {
    name: 'Calendar whose caller holds the value shows what the caller passes',
    async run(s) {
      await s.tap('page-calendar-oct31');
      await s.focus(day('2026-10-31'));
      await s.keyAtPage('ArrowRight');
      await s.keyAtPage('Enter');
      s.equal([await s.text('last-action'), await selected(s.evaluate), await focusedDate(s.focusedId)], ['value: "2026-11-01" (item-press)', ['2026-11-01'], '2026-11-01'], 'the last action, selection and focus');
    },
  },
  {
    name: 'Calendar whose caller refuses a month keeps it, asks again on the next key, and focus follows once the caller turns',
    async run(s) {
      await open(s, 'mode=single;value=2026-10-31;month=2026-10;refuseOnce');
      await s.focus(day('2026-10-31'));
      await s.keyAtPage('ArrowRight');
      s.equal([await s.text('cal-heading'), await s.text('last-action'), await focusedDate(s.focusedId), await stops(s.evaluate)], ['October 2026', 'month: "2026-11" (list-navigation)', '2026-10-31', ['2026-10-31']], 'the heading, last action, focus and Tab stop after a refused turn');
      await s.keyAtPage('ArrowRight');
      s.equal([await s.text('cal-heading'), await focusedDate(s.focusedId)], ['November 2026', '2026-11-01'], 'the heading and focus once the caller accepts');
      await s.tap('calendar-back');
      await s.tap('page-calendar-refuse-month');
      await s.tap('cal-next');
      await s.tap('cal-next');
      s.equal([await s.text('cal-heading'), await s.text('last-action')], ['October 2026', 'month: "2026-11" (next-press)'], 'the heading and the last action after two refused presses on Next');
    },
  },
  {
    name: 'Calendar caller turns to a date and focuses it',
    async run(s) {
      await s.tap('page-calendar');
      await s.tap('calendar-jump');
      s.equal([await s.text('cal-heading'), await focusedDate(s.focusedId)], ['January 2027', '2027-01-05'], 'the heading and the focus');
    },
  },
  {
    name: 'Calendar disabled has no Tab stop, selects nothing and turns no month',
    async run(s) {
      await s.tap('page-calendar-disabled');
      s.equal([await stops(s.evaluate), await s.attribute('cal-next', 'aria-disabled'), await s.attribute('cal-previous', 'aria-disabled'), await s.attribute(day('2026-10-20'), 'aria-disabled'), await s.attribute('cal-grid-0', 'aria-disabled')], [[], 'true', 'true', 'true', 'true'], 'the Tab stops and aria-disabled on Next, Previous, October 20 and the grid');
      await s.tap(day('2026-10-20'));
      await s.tap('cal-next');
      s.equal([await s.text('last-action'), await s.text('cal-heading')], ['', 'October 2026'], 'the last action and heading after presses');
    },
  },
  {
    name: 'Calendar read-only moves focus but selects nothing',
    async run(s) {
      await s.tap('page-calendar-readonly');
      await s.focus(day('2026-10-16'));
      await s.keyAtPage('ArrowRight');
      await s.keyAtPage('Enter');
      await s.tap(day('2026-10-20'));
      s.equal([await focusedDate(s.focusedId), await s.text('last-action'), await stops(s.evaluate)], ['2026-10-20', '', ['2026-10-20']], 'the focus, last action and Tab stop');
    },
  },
  {
    name: 'Calendar right to left swaps ArrowLeft and ArrowRight, puts the first day of the week on the right, and moves past the month\'s edge',
    async run(s) {
      await s.tap('page-calendar-rtl');
      await s.focus(day('2026-10-16'));
      await s.keyAtPage('ArrowLeft');
      s.equal(await focusedDate(s.focusedId), '2026-10-17', 'the focus after ArrowLeft');
      const xs = await s.evaluate(`['2026-10-11', '2026-10-17'].map((date) => document.querySelector('[data-testid="cal-day-' + date + '"]').getBoundingClientRect().x)`);
      s.equal(xs[0] > xs[1], true, 'Sunday October 11 lies right of Saturday October 17');
      await s.focus(day('2026-10-31'));
      await s.keyAtPage('ArrowLeft');
      s.equal([await focusedDate(s.focusedId), await s.text('cal-heading')], ['2026-11-01', 'November 2026'], 'the focus and heading after ArrowLeft from October 31');
    },
  },
  {
    name: 'Calendar keys pressed without waiting still land on the right day, also across a month',
    async run(s) {
      await s.tap('page-calendar');
      await s.focus(day('2026-10-16'));
      await s.rawKeys(['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowLeft']);
      s.equal([await focusedDate(s.focusedId), await s.text('cal-heading')], ['2026-11-07', 'November 2026'], 'the focus and heading after six keys sent at once');
    },
  },
  {
    name: 'Calendar without outside days shows empty cells at the month\'s edges, and fixed weeks keep six weeks',
    async run(s) {
      await s.tap('page-calendar-hide-outside');
      s.equal([await s.count(`[data-testid="${day('2026-09-27')}"]`), await s.count('[data-testid="cal-grid-0"] [role="gridcell"]')], [0, 31], 'September 27 and the day cells shown');
      await s.tap('calendar-back');
      await s.tap('page-calendar-fixed');
      s.equal([await s.count('[data-testid="cal-grid-0"] [role="row"]'), await s.count('[data-testid="cal-grid-0"] [role="gridcell"]')], [7, 42], 'the rows and days of February 2026 with fixed weeks');
    },
  },
  {
    name: 'UncontrolledCalendar keeps its own value and month',
    async run(s) {
      await s.tap('page-calendar-uncontrolled');
      await s.tap(day('2026-10-20'));
      s.equal([await s.text('last-action'), await selected(s.evaluate)], ['value: "2026-10-20" (item-press)', ['2026-10-20']], 'the last action and selection after a press');
      await s.tap('cal-next');
      s.equal([await s.text('cal-heading'), await s.text('last-action')], ['November 2026', 'month: "2026-11" (next-press)'], 'the heading and last action after Next');
    },
  },
  {
    name: 'UncontrolledRangeCalendar and UncontrolledMultipleCalendar keep their own values',
    async run(s) {
      await s.tap('page-calendar-range-uncontrolled');
      await s.tap(day('2026-10-16'));
      await s.tap(day('2026-10-18'));
      s.equal([await s.text('last-action'), await selected(s.evaluate)], ['value: ["2026-10-16","2026-10-18"] (item-press)', ['2026-10-16', '2026-10-17', '2026-10-18']], 'the range\'s last action and selection');
      await s.tap('calendar-back');
      await s.tap('page-calendar-multiple-uncontrolled');
      await s.tap(day('2026-10-16'));
      await s.tap(day('2026-10-01'));
      s.equal([await s.text('last-action'), await selected(s.evaluate)], ['value: ["2026-10-01","2026-10-16"] (item-press)', ['2026-10-01', '2026-10-16']], 'the multiple calendar\'s last action and selection');
    },
  },
  {
    name: 'CalendarMonthSelect and CalendarYearSelect show the month shown, turn the calendar with the select-change reason, and follow Previous and Next',
    async run(s) {
      await s.tap('page-calendar-selects');
      s.equal([await s.value('cal-month'), await s.value('cal-year')], ['10', '2026'], 'the month and year selects');
      await s.type('cal-month', '2');
      s.equal([await s.text('cal-heading'), await s.text('last-action')], ['February 2026', 'month: "2026-02" (select-change)'], 'the heading and last action after choosing February');
      await s.type('cal-year', '2018');
      s.equal([await s.text('cal-heading'), await s.value('cal-month')], ['February 2018', '2'], 'the heading and the month select after choosing 2018');
      await s.tap('cal-next');
      s.equal([await s.value('cal-month'), await s.value('cal-year')], ['3', '2018'], 'the selects after Next');
      s.equal([await s.attribute('cal-month', 'aria-labelledby'), await s.text('cal-month-label')], ['cal-month-label', 'Month'], 'what names the month select');
    },
  },
  {
    name: 'CalendarYearSelect runs from min to max, and CalendarMonthSelect turns off the months past them, keeping a choice between them',
    async run(s) {
      await open(s, 'mode=single;month=2026-10;selects;min=2024-03-10;max=2026-11-02');
      const options = (id) => s.evaluate(`[...document.querySelectorAll('[data-testid="${id}"] option')].map((o) => o.textContent + (o.disabled ? ' off' : ''))`);
      s.equal(await options('cal-year'), ['2024', '2025', '2026'], 'the years offered');
      s.equal((await options('cal-month')).filter((o) => o.endsWith(' off')), ['December off'], 'the months turned off in 2026');
      await s.type('cal-year', '2024');
      s.equal(await s.text('cal-heading'), 'October 2024', 'the heading after choosing 2024');
      await s.type('cal-month', '3');
      s.equal(await s.text('cal-heading'), 'March 2024', 'the heading after choosing March');
      await s.tap('calendar-back');
      await open(s, 'mode=single;month=2026-10;selects;max=2027-03-31');
      await s.type('cal-year', '2027');
      await s.evaluate(`((el) => { el.value = '8'; el.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('[data-testid="cal-month"]'))`);
      s.equal(await s.text('cal-heading'), 'March 2027', 'the heading after a script chooses August, past max, once 2027 is chosen');
      await s.tap('calendar-back');
      await open(s, 'mode=single;month=1990-06;selects');
      const years = await options('cal-year');
      s.equal([years[0], years.at(-1)], ['1980', '2000'], 'the first and last years offered ten years either side of 1990 without bounds');
    },
  },
  {
    name: 'CalendarYearSelect labels a year below 100 as that year, and CalendarMonthSelect shows the names its caller passes',
    async run(s) {
      await open(s, 'mode=single;month=0050-06;selects');
      s.equal(await s.evaluate(`[...document.querySelectorAll('[data-testid="cal-year"] option')].map((o) => o.textContent).includes('50')`), true, 'whether year 50 is offered as 50');
      await s.tap('calendar-back');
      await open(s, 'mode=single;month=2026-10;selects;lang=de');
      s.equal(await s.evaluate(`document.querySelector('[data-testid="cal-month"]').selectedOptions[0].textContent`), 'Oktober', 'the month shown in German names');
    },
  },
  {
    name: 'Calendar key onto a day of the next month keeps focus where it was while the caller refuses the month, and the arrows still work',
    async run(s) {
      await open(s, 'mode=single;value=2026-09-30;month=2026-09;refuseMonth');
      await s.focus(day('2026-09-30'));
      await s.keyAtPage('ArrowRight');
      s.equal([await focusedDate(s.focusedId), await s.text('cal-heading'), await s.text('last-action')], ['2026-09-30', 'September 2026', 'month: "2026-10" (list-navigation)'], 'the focus, heading and last action after ArrowRight onto a refused October 1');
      await s.keyAtPage('ArrowLeft');
      s.equal(await focusedDate(s.focusedId), '2026-09-29', 'the focus after ArrowLeft');
    },
  },
  {
    name: 'Calendar press on a day of the next month while the caller refuses the month selects it and leaves no day focused, as upstream',
    async run(s) {
      await open(s, 'mode=single;month=2026-09;refuseMonth');
      await s.focus(day('2026-09-16'));
      await s.mouseClickOn(day('2026-10-02'));
      s.equal([await s.focusedId(), await s.text('cal-heading'), await s.text('last-action'), await selected(s.evaluate)], [null, 'September 2026', 'month: "2026-10" (item-press)', []], 'the focus, heading, last action and selection');
    },
  },
  {
    name: 'Calendar days of the months around it write no aria-selected, also past min and in a disabled calendar',
    async run(s) {
      await open(s, 'mode=single;min=2026-10-01');
      const pastMin = await s.attribute(day('2026-09-28'), 'aria-selected');
      await s.tap('calendar-back');
      await open(s, 'mode=single;disabled');
      s.equal([pastMin, await s.attribute(day('2026-09-27'), 'aria-selected'), await s.attribute(day('2026-10-20'), 'aria-selected')], [null, null, 'false'], 'aria-selected on an outside day before min, an outside day of a disabled calendar, and a day of its own month');
    },
  },
  {
    name: 'Calendar press on a day of a disabled calendar moves focus off what had it, as upstream',
    async run(s) {
      await s.tap('page-calendar-disabled');
      await s.focus('calendar-before');
      await s.mouseClickOn(day('2026-10-20'));
      s.equal([await s.focusedId(), await s.text('last-action')], [null, ''], 'the focus and last action after a press on a disabled day');
    },
  },
  {
    name: 'Calendar with months that aren\'t a whole positive number shows one month',
    async run(s) {
      for (const months of ['nan', 'inf', '-2', '0']) {
        await open(s, `mode=single;months=${months}`);
        s.equal([await s.count('[role="grid"]'), await s.text('cal-heading')], [1, 'October 2026'], `the grids and heading with months=${months}`);
        await s.tap('calendar-back');
      }
    },
  },
  {
    name: 'CalendarMonthSelect and CalendarYearSelect follow the month a calendar shows when its caller holds the month as ""',
    async run(s) {
      await open(s, 'mode=single;selects;month=');
      const years = await s.evaluate(`[...document.querySelectorAll('[data-testid="cal-year"] option')].map((o) => o.textContent)`);
      s.equal([await s.text('cal-heading'), await s.value('cal-month'), await s.value('cal-year'), years[0], years.at(-1)], ['October 2026', '10', '2026', '2016', '2036'], 'the heading, the selects and the years offered');
      await s.type('cal-month', '3');
      s.equal([await s.text('cal-heading'), await s.text('last-action')], ['March 2026', 'month: "2026-03" (select-change)'], 'the heading and last action after choosing March');
    },
  },
  {
    name: 'Calendar names its days by their dates, and Previous and Next by their labels, with no findings',
    async run({ tap, elements, findings, equal }) {
      await tap('page-calendar-value');
      const found = (await elements()).filter((element) => element.via === 'self' && ['grid', 'button', 'heading', 'columnheader'].includes(element.role) && (element.testId?.startsWith('cal-') ?? false)).map((element) => `${element.role} ${element.name}`);
      equal(found, ['button Previous month', 'heading October 2026', 'button Next month', 'grid October 2026', 'columnheader Sunday', 'columnheader Monday', 'columnheader Tuesday', 'columnheader Wednesday', 'columnheader Thursday', 'columnheader Friday', 'columnheader Saturday'], 'the buttons, heading, grid and column headers');
      const cells = (await elements()).filter((element) => element.via === 'self' && element.role === 'gridcell').map((element) => element.name);
      equal([cells.length, cells[0], cells.at(-1)], [35, 'Sep 27, 2026', 'Oct 31, 2026'], 'the day cells and their names');
      equal(await findings(), [], 'tree --ax findings');
      for (const page of ['page-calendar-range-rules', 'page-calendar-disabled', 'page-calendar-readonly', 'page-calendar-two', 'page-calendar-weekends']) {
        await tap('calendar-back');
        await tap(page);
        equal(await findings(), [], `tree --ax findings on ${page}`);
      }
    },
  },
  {
    name: 'Calendar has no layout finding at the largest text size, with one month, two months and a range',
    async run({ tap, focus, largestText, equal }) {
      await tap('page-calendar-value');
      await focus(day('2026-10-20'));
      equal(await largestText('the calendar page'), [], 'largest text size findings on the calendar page');
      await tap('calendar-back');
      await tap('page-calendar-two');
      equal(await largestText('the two-month calendar page'), [], 'largest text size findings with two months');
      await tap('calendar-back');
      await tap('page-calendar-range');
      await tap(day('2026-10-16'));
      equal(await largestText('the range calendar page with a start picked'), [], 'largest text size findings while a range is picked');
    },
  },
  {
    name: 'Calendar IDs are unique, and no page of the calendar app holds a fragment link without a target',
    async run(s) {
      const pages = await s.evaluate(`[...document.querySelectorAll('[data-testid^="page-calendar"]')].map((el) => el.dataset.testid).filter((id) => id !== 'page-calendar-custom' && id !== 'page-calendar-corpus')`);
      const found = [];
      for (const page of pages) {
        await s.tap(page);
        const [dupes, links] = await s.evaluate(`(() => { const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); return [ids.filter((v, i) => ids.indexOf(v) < i), [...document.querySelectorAll('a[href^="#"]')].map((a) => a.hash).filter((h) => !document.getElementById(decodeURIComponent(h.slice(1))))]; })()`);
        if (dupes.length || links.length) found.push([page, dupes, links]);
        await s.tap('calendar-back');
      }
      s.equal([pages.length > 20, found], [true, []], 'pages read, and pages with an ID used twice or a fragment link without a target');
    },
  },
  {
    name: 'Calendar takes Tab to its stop, moves with the arrows, and a click focuses the day it selects in WebKit',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt('page-calendar');
      await w.focus(page, 'cal-next');
      await w.key(page, 'Tab');
      w.equal(await w.focusedId(page), day('2026-10-16'), 'the focus after Tab from Next');
      await w.key(page, 'ArrowRight');
      await w.key(page, 'PageDown');
      w.equal(await w.focusedId(page), day('2026-11-17'), 'the focus after ArrowRight and Page Down');
      await w.click(page, day('2026-11-20'));
      w.equal([await w.focusedId(page), await page.locator('[data-testid="last-action"]').textContent()], [day('2026-11-20'), 'value: "2026-11-20" (item-press)'], 'the focus and last action after a click on November 20');
    },
  },
  {
    name: 'RangeCalendar choosing a one-day range twice keeps it selected and reports it once, also uncontrolled',
    async run(s) {
      const out = [];
      for (const flag of ['', ';uncontrolled']) {
        await open(s, `mode=range;month=2026-10${flag}`);
        for (let i = 0; i < 4; i += 1) await s.mouseClickOn(day('2026-10-12'));
        out.push([await selected(s.evaluate), await s.text('calendar-calls'), await s.text('last-action')]);
        await s.tap('calendar-back');
      }
      s.equal(out, Array(2).fill([['2026-10-12'], '1', 'value: ["2026-10-12","2026-10-12"] (item-press)']), 'the selection, the changes reported and the last one, controlled and uncontrolled');
    },
  },
  {
    name: 'Calendar arrow onto a month the caller refuses keeps focus and the Tab stop on the day it left, in every mode',
    async run(s) {
      const out = [];
      for (const mode of ['single', 'multiple', 'range']) {
        await open(s, `mode=${mode};fixed;month=2026-10;refuseMonth`);
        await s.focus(day('2026-10-31'));
        await s.keyAtPage('ArrowRight');
        out.push([await s.focusedId(), await stops(s.evaluate)]);
        await s.tap('calendar-back');
      }
      s.equal(out, Array(3).fill([day('2026-10-31'), ['2026-10-31']]), 'the focus and the Tab stop after ArrowRight in each mode');
    },
  },
  {
    name: 'RangeCalendar previews a range up to a day past max under the pointer, and a press there keeps the start',
    async run(s) {
      await open(s, 'mode=range;month=2026-10;max=2026-10-20');
      await s.tap(day('2026-10-18'));
      await s.hover(day('2026-10-19'));
      await s.hover(day('2026-10-21'));
      const preview = await selected(s.evaluate);
      await s.mouseClickOn(day('2026-10-21'));
      s.equal([preview, await s.text('calendar-calls')], [['2026-10-18', '2026-10-19', '2026-10-20', '2026-10-21'], '0'], 'the days previewed, and the changes reported after a press on October 21');
    },
  },
  {
    name: 'CalendarMonthSelect and CalendarYearSelect beside a MultipleCalendar or a RangeCalendar show the month of its first date',
    async run(s) {
      const out = [];
      for (const mode of ['multiple', 'range']) {
        await open(s, `mode=${mode};selects;value=2027-04-01,2027-04-05`);
        out.push([await s.text('cal-heading'), await s.value('cal-month'), await s.value('cal-year')]);
        await s.tap('calendar-back');
      }
      s.equal(out, Array(2).fill(['April 2027', '4', '2027']), 'the heading and the selects in each mode');
    },
  },
  {
    name: 'CalendarMonthSelect whose month is turned down keeps showing the month picked, and picking it again asks nothing, as upstream\'s native select',
    async run(s) {
      await open(s, 'mode=single;selects;month=2026-10;refuseOnce');
      await s.focus('cal-month');
      await s.keyAtPage('End');
      const first = [await s.value('cal-month'), await s.text('cal-heading'), await s.text('calendar-turns')];
      await s.focus('cal-month');
      await s.keyAtPage('End');
      s.equal([first, [await s.value('cal-month'), await s.text('cal-heading'), await s.text('calendar-turns')]], [['12', 'October 2026', '1'], ['12', 'October 2026', '1']], 'the select, the heading and the changes asked after End, and after End again');
    },
  },
  {
    name: 'Calendar disabled keeps Previous and Next in the Tab order with aria-disabled, as upstream',
    async run(s) {
      await open(s, 'mode=single;disabled');
      await s.focus('calendar-before');
      await s.keyAtPage('Tab');
      const first = await s.focusedId();
      await s.keyAtPage('Tab');
      s.equal([first, await s.focusedId(), await s.attribute('cal-previous', 'aria-disabled'), await s.attribute('cal-next', 'aria-disabled')], ['cal-previous', 'cal-next', 'true', 'true'], 'the two Tab stops after Before, and their aria-disabled');
    },
  },
  {
    name: 'Calendar with 2.5 months shows two, as upstream rounds the count down',
    async run(s) {
      await open(s, 'mode=single;months=2.5');
      s.equal(await s.count('[role="grid"]'), 2, 'the grids shown');
    },
  },
];
