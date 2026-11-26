const seg = (type) => `start-${type}`;
const shown = (evaluate, id = 'start') => evaluate(`[...document.querySelector('[data-testid="${id}"]').children].map((el) => el instanceof HTMLInputElement ? (el.value || el.placeholder) : el.textContent).join('').replace(/\\s/g, ' ')`);
const open = async (s, config) => {
  await s.forceInput('date-input-config', config);
  await s.tap('page-date-input-custom');
};
const type = async (s, text) => { for (const ch of text) await s.insertText(ch); };
const spinbuttons = (evaluate) => evaluate(`[...document.querySelectorAll('[data-testid="start"] [role="spinbutton"]')].map((el) => el.dataset.testid.slice('start-'.length))`);
const attrs = (s, type, names) => Promise.all(names.map((name) => s.attribute(seg(type), name)));

export default [
  {
    name: 'DateInput shows each unit as a spinbutton in its format\'s order, with its value, range and name',
    async run(s) {
      await s.tap('page-date-input-value');
      s.equal([await spinbuttons(s.evaluate), await shown(s.evaluate)], [['month', 'day', 'year'], '11/02/2026'], 'the spinbuttons and what the group shows');
      s.equal(await attrs(s, 'month', ['role', 'aria-label', 'aria-valuenow', 'aria-valuemin', 'aria-valuemax', 'aria-valuetext', 'inputmode']), ['spinbutton', 'month', '11', '1', '12', '11', 'numeric'], 'the month segment\'s role, name, value and range');
      s.equal([await s.attribute(seg('day'), 'aria-valuemax'), await s.attribute(seg('year'), 'aria-valuemax'), await s.attribute(seg('year'), 'inputmode')], ['30', '9999', 'numeric'], 'the day\'s and year\'s largest values, and the year\'s input mode');
      s.equal([await s.attribute('start', 'role'), await s.attribute('start', 'aria-label')], ['group', 'Start date'], 'the group\'s role and name');
    },
  },
  {
    name: 'DateInput empty segments read as empty and show placeholders',
    async run(s) {
      await s.tap('page-date-input');
      s.equal([await shown(s.evaluate), await attrs(s, 'month', ['aria-valuenow', 'aria-valuetext', 'placeholder']), await s.attribute(seg('year'), 'placeholder')], ['––/––/––––', ['1', 'Empty', '––'], '––––'], 'what the group shows, the empty month\'s value, value text and placeholder, and the year\'s placeholder');
    },
  },
  {
    name: 'DateInput orders its segments by the app\'s language: day first in British English, with points in German',
    async run(s) {
      await s.tap('page-date-input-british');
      s.equal([await shown(s.evaluate), await spinbuttons(s.evaluate)], ['02/11/2026', ['day', 'month', 'year']], 'the British date and its segments');
      await s.tap('date-input-back');
      await s.tap('page-date-input-german');
      s.equal(await shown(s.evaluate), '02.11.2026', 'the German date');
    },
  },
  {
    name: 'DateInput reads its format from the app\'s language: order, separators, clock and AM and PM',
    async run(s) {
      await s.tap('page-date-input-locales');
      const seen = {};
      for (const locale of ['en', 'en-GB', 'de', 'ja', 'ko', 'zh-TW']) {
        await s.tap(`locale-${locale}`);
        seen[locale] = await s.text('locale-layout');
      }
      s.equal(seen, { en: 'mdy|/|:|12|AM,PM|false| ', 'en-GB': 'dmy|/|:|24|AM,PM|false| ', de: 'dmy|.|:|24|AM,PM|false| ', ja: 'ymd|/|:|24|AM,PM|false| ', ko: 'ymd|. |:|12|오전,오후|true| ', 'zh-TW': 'ymd|/|:|12|上午,下午|true|' }, 'the order, date separator, time separator, clock, day periods, whether the period comes first and what follows or precedes it, by language');
    },
  },
  {
    name: 'DateInput typing fills each segment, moves on, and reports the date once',
    async run(s) {
      await s.tap('page-date-input');
      await s.focus(seg('month'));
      await type(s, '1');
      const first = await s.focusedId();
      await type(s, '1');
      const second = await s.focusedId();
      await type(s, '4');
      const third = await s.focusedId();
      await type(s, '2026');
      s.equal([first, second, third, await shown(s.evaluate), await s.text('last-action'), await s.text('date-input-changes')], [seg('month'), seg('day'), seg('year'), '11/04/2026', 'date: 2026-11-04 (input-change)', '1'], 'the focus after each digit, what the group shows, the last action and the changes reported');
    },
  },
  {
    name: 'DateInput digit that can\'t start a longer number moves on at once, and a zero waits for the digit after it',
    async run(s) {
      await s.tap('page-date-input');
      await s.focus(seg('month'));
      await type(s, '4');
      s.equal([await s.focusedId(), await s.value(seg('month'))], [seg('day'), '04'], 'the focus and the month after 4');
      await type(s, '0');
      s.equal([await s.focusedId(), await s.value(seg('day'))], [seg('day'), '0'], 'the focus and the day after 0');
      await type(s, '7');
      s.equal([await s.focusedId(), await s.value(seg('day'))], [seg('year'), '07'], 'the focus and the day after 7');
      await s.focus(seg('month'));
      await type(s, '1');
      await type(s, '5');
      s.equal(await s.value(seg('month')), '05', 'the month after 1 and then 5, which doesn\'t fit after 1');
    },
  },
  {
    name: 'DateInput separator moves on from a segment with a digit in it, and is skipped after a segment that finished itself',
    async run(s) {
      await s.tap('page-date-input');
      await s.focus(seg('month'));
      await type(s, '1/');
      s.equal([await s.focusedId(), await s.value(seg('month'))], [seg('day'), '01'], 'the focus and month after 1 and a slash');
      await type(s, '/');
      s.equal(await s.focusedId(), seg('day'), 'the focus after a slash in an empty day');
      await type(s, '25/');
      s.equal([await s.focusedId(), await s.value(seg('day'))], [seg('year'), '25'], 'the focus and day after 25 and a slash');
    },
  },
  {
    name: 'DateInput typing with separators over a filled date keeps every segment',
    async run(s) {
      await s.tap('page-date-input-value');
      await s.focus(seg('month'));
      await type(s, '12/25/2027');
      s.equal([await shown(s.evaluate), await s.text('last-action')], ['12/25/2027', 'date: 2027-12-25 (input-change)'], 'what the group shows and the last action');
    },
  },
  {
    name: 'DateInput ArrowUp and ArrowDown step a segment and wrap around, leaving the others alone',
    async run(s) {
      await open(s, 'date=2026-12-02');
      await s.focus(seg('month'));
      await s.keyAtPage('ArrowUp');
      const up = await shown(s.evaluate);
      await s.keyAtPage('ArrowDown');
      s.equal([up, await shown(s.evaluate), await s.text('last-action')], ['01/02/2026', '12/02/2026', 'date: 2026-12-02 (step-key)'], 'what the group shows after ArrowUp and ArrowDown, and the last action');
    },
  },
  {
    name: 'DateInput Page Up and Page Down take bigger steps, and Home and End go to a segment\'s first and last values',
    async run(s) {
      await open(s, 'date=2026-01-02');
      await s.focus(seg('month'));
      await s.keyAtPage('PageUp');
      await s.focus(seg('year'));
      await s.keyAtPage('PageDown');
      await s.focus(seg('day'));
      await s.keyAtPage('PageUp');
      s.equal([await s.value(seg('month')), await s.value(seg('year')), await s.value(seg('day'))], ['04', '2021', '09'], 'the month after Page Up, the year after Page Down and the day after Page Up');
      await s.tap('date-input-back');
      await open(s, 'date=2026-02-10');
      await s.focus(seg('day'));
      await s.keyAtPage('End');
      const end = await s.value(seg('day'));
      await s.keyAtPage('Home');
      s.equal([end, await s.value(seg('day'))], ['28', '01'], 'the day after End and Home in February 2026');
    },
  },
  {
    name: 'DateInput day past the end of a new month moves back to that month\'s last day',
    async run(s) {
      await open(s, 'date=2026-01-31');
      await s.focus(seg('month'));
      await s.keyAtPage('ArrowUp');
      s.equal([await shown(s.evaluate), await s.text('last-action')], ['02/28/2026', 'date: 2026-02-28 (step-key)'], 'what the group shows and the last action');
    },
  },
  {
    name: 'DateInput empty segment starts from today\'s date or the first or last value on ArrowUp and ArrowDown',
    async run(s) {
      await s.tap('page-date-input');
      await s.focus(seg('month'));
      await s.keyAtPage('ArrowUp');
      await s.focus(seg('day'));
      await s.keyAtPage('ArrowDown');
      await s.focus(seg('year'));
      await s.keyAtPage('ArrowUp');
      s.equal(await shown(s.evaluate), '10/16/2026', 'what the group shows with today October 16, 2026');
    },
  },
  {
    name: 'DateInput ArrowLeft and ArrowRight move between segments, swapped right to left',
    async run(s) {
      await s.tap('page-date-input-value');
      await s.focus(seg('month'));
      await s.keyAtPage('ArrowRight');
      const right = await s.focusedId();
      await s.keyAtPage('ArrowLeft');
      const left = await s.focusedId();
      await s.keyAtPage('ArrowLeft');
      s.equal([right, left, await s.focusedId()], [seg('day'), seg('month'), seg('month')], 'the focus after ArrowRight, ArrowLeft and ArrowLeft on the first segment');
      await s.tap('date-input-back');
      await s.tap('page-date-input-rtl');
      await s.focus(seg('day'));
      await s.keyAtPage('ArrowLeft');
      s.equal(await s.focusedId(), seg('year'), 'the focus after ArrowLeft from the day, right to left');
    },
  },
  {
    name: 'DateInput Tab moves through the segments, then out',
    async run(s) {
      await s.tap('page-date-input');
      await s.focus('date-input-before');
      const seen = [];
      for (let i = 0; i < 4; i += 1) {
        await s.keyAtPage('Tab');
        seen.push(await s.focusedId());
      }
      s.equal(seen, [seg('month'), seg('day'), seg('year'), 'date-input-set'], 'the focus after each Tab');
    },
  },
  {
    name: 'DateInput Backspace removes the last digit typed, then empties the segment, then moves back, and the value goes once',
    async run(s) {
      await s.tap('page-date-input-value');
      await s.focus(seg('day'));
      await s.rawKey('Backspace');
      s.equal([await s.value(seg('day')), await s.text('last-action'), await s.attribute(seg('day'), 'aria-valuetext')], ['', 'date: empty (input-change)', 'Empty'], 'the day, the last action and the day\'s value text after Backspace');
      await s.rawKey('Backspace');
      s.equal([await s.focusedId(), await s.text('date-input-changes')], [seg('month'), '1'], 'the focus after a second Backspace, and the changes reported');
      await s.focus(seg('year'));
      await type(s, '20');
      await s.rawKey('Backspace');
      s.equal(await s.value(seg('year')), '2', 'the year after typing 20 and Backspace');
    },
  },
  {
    name: 'DateInput Delete empties a segment without moving',
    async run(s) {
      await s.tap('page-date-input-value');
      await s.focus(seg('day'));
      for (let i = 0; i < 2; i += 1) await s.evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }))`);
      s.equal([await s.value(seg('day')), await s.focusedId()], ['', seg('day')], 'the day and the focus after Delete twice');
    },
  },
  {
    name: 'DateInput paste of a whole date sets it, in ISO form or in the format\'s order',
    async run(s) {
      await s.tap('page-date-input');
      await s.focus(seg('month'));
      await s.scriptPaste('2026-07-14');
      s.equal([await shown(s.evaluate), await s.text('last-action')], ['07/14/2026', 'date: 2026-07-14 (paste)'], 'what the group shows and the last action after pasting 2026-07-14');
      await s.focus(seg('day'));
      await s.scriptPaste('12/25/2026');
      s.equal(await shown(s.evaluate), '12/25/2026', 'what the group shows after pasting 12/25/2026');
      await s.scriptPaste('tomorrow');
      s.equal(await shown(s.evaluate), '12/25/2026', 'what the group shows after pasting text that isn\'t a date');
      await s.tap('date-input-back');
      await s.tap('page-date-input-british');
      await s.focus(seg('day'));
      await s.scriptPaste('25/12/2026');
      s.equal(await s.text('date-input-value'), '2026-12-25', 'the value after pasting 25/12/2026 in British English');
    },
  },
  {
    name: 'DateInput keeps February 29 while its leap year is typed',
    async run(s) {
      for (const [config, first, digits, value] of [['', 'month', '02292028', '2028-02-29'], ['order=dmy', 'day', '29022028', '2028-02-29'], ['', 'month', '02292027', '2027-02-28']]) {
        await open(s, config);
        await s.focus(seg(first));
        await type(s, digits);
        s.equal(await s.text('date-input-value'), value, `the value after typing ${digits}`);
        await s.tap('date-input-back');
      }
      await open(s, 'date=2028-02-29');
      await s.focus(seg('year'));
      await type(s, '2032');
      s.equal(await s.text('date-input-value'), '2032-02-29', 'the value after typing 2032 over 2028-02-29');
    },
  },
  {
    name: 'DateInput whose caller turns a value down puts the segments back, and a later accepted change still lands',
    async run(s) {
      await open(s, 'date=2026-11-02;cancel=2026-11-05');
      await s.focus(seg('day'));
      await type(s, '05');
      s.equal([await shown(s.evaluate), await s.text('last-action')], ['11/02/2026', 'date: 2026-11-05 (input-change)'], 'what the group shows and the last action after typing 05');
      await s.focus(seg('day'));
      await type(s, '06');
      s.equal(await shown(s.evaluate), '11/06/2026', 'what the group shows after typing 06');
      await s.focus(seg('day'));
      await s.keyAtPage('ArrowUp');
      s.equal(await s.text('date-input-value'), '2026-11-07', 'the value after ArrowUp');
    },
  },
  {
    name: 'DateInput caller sets and clears the date, and a refused set keeps it',
    async run(s) {
      await s.tap('page-date-input');
      await s.tap('date-input-set');
      s.equal([await shown(s.evaluate), await s.text('last-action')], ['12/25/2026', 'date: 2026-12-25 (imperative)'], 'what the group shows and the last action after Set date');
      await s.tap('date-input-clear');
      s.equal(await s.value(seg('month')), '', 'the month after Clear date');
      await s.tap('date-input-back');
      await open(s, 'cancel=2026-12-25');
      await s.tap('date-input-set');
      s.equal(await s.value(seg('month')), '', 'the month after a refused Set date');
    },
  },
  {
    name: 'DateInput with a time adds hour, minute and AM or PM, and a letter picks the period',
    async run(s) {
      await s.tap('page-date-input-minute');
      s.equal([await shown(s.evaluate), await spinbuttons(s.evaluate), await s.value(seg('hour')), await s.value(seg('minute'))], ['11/02/2026, 02:05 PM', ['month', 'day', 'year', 'hour', 'minute', 'dayPeriod'], '02', '05'], 'what the group shows, its spinbuttons, and the hour and minute');
      s.equal([await s.attribute(seg('dayPeriod'), 'aria-label'), await s.attribute(seg('dayPeriod'), 'inputmode'), await s.attribute(seg('dayPeriod'), 'aria-valuenow')], ['AM/PM', 'text', '1'], 'AM/PM\'s name, input mode and value');
      await s.focus(seg('dayPeriod'));
      await type(s, 'a');
      s.equal([await s.text('date-input-value'), await s.text('last-action')], ['2026-11-02T02:05', 'date: 2026-11-02T02:05 (input-change)'], 'the value and last action after typing a');
      await s.tap('date-input-back');
      await open(s, 'granularity=second;date=2026-11-02');
      s.equal(await shown(s.evaluate), '11/02/2026, 12:00:00 AM', 'a date alone shown down to seconds');
    },
  },
  {
    name: 'DateInput value outside its bounds or on an unavailable date is invalid',
    async run(s) {
      await open(s, 'date=2026-11-02;max=2026-11-30');
      s.equal(await s.attribute(seg('month'), 'aria-invalid'), 'false', 'aria-invalid on the month within max');
      await s.focus(seg('month'));
      await s.keyAtPage('ArrowUp');
      s.equal([await s.attribute(seg('month'), 'aria-invalid'), await s.attribute(seg('year'), 'aria-invalid')], ['true', 'true'], 'aria-invalid on the month and year after ArrowUp past max');
      await s.tap('date-input-back');
      await open(s, 'date=2026-11-02;min=2026-11-05');
      s.equal(await s.attribute(seg('day'), 'aria-invalid'), 'true', 'aria-invalid before min');
      await s.focus(seg('day'));
      await type(s, '06');
      s.equal(await s.attribute(seg('day'), 'aria-invalid'), 'false', 'aria-invalid after typing a day within min');
      await s.tap('date-input-back');
      await open(s, 'date=2026-11-02;weekdays');
      s.equal(await s.attribute(seg('day'), 'aria-invalid'), 'false', 'aria-invalid on Monday with weekends unavailable');
      await s.focus(seg('day'));
      await s.keyAtPage('ArrowDown');
      s.equal(await s.attribute(seg('day'), 'aria-invalid'), 'true', 'aria-invalid on Sunday November 1');
    },
  },
  {
    name: 'DateInput read-only takes focus but doesn\'t change',
    async run(s) {
      await s.tap('page-date-input-readonly');
      await s.focus(seg('month'));
      await s.keyAtPage('ArrowUp');
      await type(s, '4');
      await s.rawKey('Backspace');
      s.equal([await shown(s.evaluate), await s.focusedId(), await s.text('last-action'), await s.attribute(seg('month'), 'readonly')], ['11/02/2026', seg('month'), '', ''], 'what the group shows, the focus, the last action and the readonly attribute');
    },
  },
  {
    name: 'DateInput disabled can\'t be focused',
    async run(s) {
      await s.tap('page-date-input-disabled');
      await s.focus(seg('month'));
      s.equal([await s.attribute(seg('month'), 'disabled'), await s.evaluate(`document.activeElement?.dataset?.testid?.startsWith('start-') ?? false`)], ['', false], 'the month\'s disabled attribute, and whether a segment took focus');
    },
  },
  {
    name: 'DateInput press on the box or between segments focuses the nearest segment',
    async run(s) {
      await s.tap('page-date-input-value');
      const box = await s.boxOf('start');
      const day = await s.boxOf(seg('day'));
      await s.mouseAt(box.x + 2, box.y + box.height / 2);
      const first = await s.focusedId();
      await s.mouseAt(day.x + day.width / 2, box.y + 1);
      const second = await s.focusedId();
      await s.mouseAt(box.x + box.width - 2, box.y + box.height / 2);
      s.equal([first, second, await s.focusedId()], [seg('month'), seg('day'), seg('year')], 'the focus after presses at the box\'s left edge, above the day and at its right edge');
    },
  },
  {
    name: 'DateInput label focuses the first segment',
    async run(s) {
      await s.tap('page-date-input');
      await s.tap('start-label');
      s.equal(await s.focusedId(), seg('month'), 'the focus after a press on Start date');
    },
  },
  {
    name: 'DateInput keys typed without waiting still fill the segments in order',
    async run(s) {
      await s.tap('page-date-input');
      await s.focus(seg('month'));
      await s.rawType('11042026');
      s.equal([await shown(s.evaluate), await s.text('date-input-value')], ['11/04/2026', '2026-11-04'], 'what the group shows and the value');
    },
  },
  {
    name: 'DateInput takes digits an input method writes in one go, full-width ones included',
    async run(s) {
      await s.tap('page-date-input');
      await s.focus(seg('month'));
      await s.insertText('11');
      await s.focus(seg('year'));
      await s.insertText('２０２６');
      await s.focus(seg('day'));
      await s.insertText('4');
      s.equal([await shown(s.evaluate), await s.text('last-action')], ['11/04/2026', 'date: 2026-11-04 (input-change)'], 'what the group shows and the last action');
    },
  },
  {
    name: 'DateInput press between segments focuses the nearest one, and a press on a read-only input\'s box focuses none',
    async run(s) {
      await open(s, 'granularity=minute;date=2026-11-02T14:05');
      const year = await s.boxOf(seg('year'));
      const hour = await s.boxOf(seg('hour'));
      const right = year.x + year.width;
      await s.mouseAt(right + 0.8 * (hour.x - right), hour.y + hour.height / 2);
      const near = await s.focusedId();
      await s.mouseAt(right + 0.2 * (hour.x - right), hour.y + hour.height / 2);
      s.equal([near, await s.focusedId()], [seg('hour'), seg('year')], 'the focus after presses 80% and 20% of the way from the year to the hour');
      await s.tap('date-input-back');
      await s.tap('page-date-input-readonly');
      await s.focus('date-input-before');
      const box = await s.boxOf('start');
      await s.mouseAt(box.x + 2, box.y + box.height / 2);
      s.equal(String(await s.focusedId()).startsWith('start-'), false, 'whether a segment took focus from a press on a read-only box');
    },
  },
  {
    name: 'DateInput day 3 waits for another digit in a month of 30 or 31 days and while the month is unknown, and moves on in February',
    async run(s) {
      for (const [config, focus] of [['date=2026-04-01', 'day'], ['date=2026-03-01', 'day'], ['', 'day'], ['date=2026-02-01', 'year']]) {
        await open(s, config);
        await s.focus(seg('day'));
        await type(s, '3');
        s.equal([await s.focusedId(), await s.value(seg('day'))], [seg(focus), focus === 'day' ? '3' : '03'], `the focus and day after 3 with ${config || 'nothing'}`);
        await s.tap('date-input-back');
      }
      await open(s, '');
      await s.focus(seg('month'));
      await type(s, '1');
      const one = await s.focusedId();
      await type(s, '');
      await s.tap('date-input-back');
      await open(s, '');
      await s.focus(seg('month'));
      await type(s, '2');
      s.equal([one, await s.focusedId()], [seg('month'), seg('day')], 'the focus after 1, which may become 10 to 12, and after 2, which can\'t');
    },
  },
  {
    name: 'DateInput with no today starts an empty year, month and day at their first value on ArrowUp',
    async run(s) {
      await open(s, 'noToday');
      for (const type of ['year', 'month', 'day']) {
        await s.focus(seg(type));
        await s.keyAtPage('ArrowUp');
      }
      await s.focus(seg('month'));
      await s.keyAtPage('ArrowDown');
      s.equal(await shown(s.evaluate), '12/01/0001', 'what the group shows');
    },
  },
  {
    name: 'DateInput paste of digits alone or a date without its year leaves the value, a documented gap',
    async run(s) {
      await s.tap('page-date-input');
      await s.focus(seg('month'));
      await s.scriptPaste('11022026');
      const digits = await s.text('date-input-value');
      await s.scriptPaste('12/25');
      const noYear = await s.text('date-input-value');
      await s.scriptPaste('11/02/2026');
      s.equal([digits, noYear, await s.text('date-input-value')], ['', '', '2026-11-02'], 'the value after pasting 11022026, 12/25 and then 11/02/2026');
    },
  },
  {
    name: 'DateInput segment holding a lone 0 writes no aria-valuenow below its smallest value',
    async run(s) {
      await s.tap('page-date-input');
      await s.focus(seg('month'));
      await type(s, '0');
      s.equal([await s.attribute(seg('month'), 'aria-valuenow'), await s.attribute(seg('month'), 'aria-valuemin'), await s.attribute(seg('month'), 'aria-valuetext'), await s.findings()], ['1', '1', '0', []], 'aria-valuenow, aria-valuemin, aria-valuetext and findings');
    },
  },
  {
    name: 'DateInput first segment ID follows the format, so a label reaches the day in British English',
    async run(s) {
      await s.tap('page-date-input-british');
      await s.tap('start-label');
      s.equal(await s.focusedId(), seg('day'), 'the focus after a press on Start date');
    },
  },
  {
    name: 'UncontrolledDateInput keeps its own value',
    async run(s) {
      await s.tap('page-date-input-uncontrolled');
      await s.focus(seg('day'));
      await s.keyAtPage('ArrowUp');
      s.equal([await shown(s.evaluate), await s.text('last-action')], ['11/03/2026', 'date: 2026-11-03 (step-key)'], 'what the group shows and the last action');
    },
  },
  {
    name: 'DateInput exposes a group of named spinbuttons with no findings, at rest, while typing and invalid or disabled',
    async run(s) {
      await s.tap('page-date-input-value');
      const found = (await s.elements()).filter((e) => e.via === 'self' && ['group', 'spinbutton'].includes(e.role) && (e.testId?.startsWith('start') ?? false)).map((e) => `${e.role} ${e.name}`);
      s.equal(found, ['group Start date', 'spinbutton month', 'spinbutton day', 'spinbutton year'], 'the group and its spinbuttons');
      s.equal(await s.findings(), [], 'tree --ax findings at rest');
      await s.focus(seg('month'));
      await type(s, '1');
      s.equal(await s.findings(), [], 'tree --ax findings while typing');
      for (const page of ['page-date-input-disabled', 'page-date-input-minute']) {
        await s.tap('date-input-back');
        await s.tap(page);
        s.equal(await s.findings(), [], `tree --ax findings on ${page}`);
      }
      await s.tap('date-input-back');
      await open(s, 'date=2026-11-02;min=2026-11-05');
      s.equal(await s.findings(), [], 'tree --ax findings when invalid');
    },
  },
  {
    name: 'DateInput has no layout finding at the largest text size, with a date and with a date and time',
    async run(s) {
      await s.tap('page-date-input-value');
      await s.focus(seg('day'));
      s.equal(await s.largestText('the date input page'), [], 'largest text size findings with a date');
      await s.tap('date-input-back');
      await s.tap('page-date-input-minute');
      s.equal(await s.largestText('the date and time input page'), [], 'largest text size findings with a date and time');
    },
  },
  {
    name: 'DateInput IDs are unique, and its page holds no fragment link without a target',
    async run(s) {
      await s.tap('page-date-input-minute');
      const found = await s.evaluate(`(() => { const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); return [ids.filter((v, i) => ids.indexOf(v) < i), [...document.querySelectorAll('a[href^="#"]')].map((a) => a.hash).filter((h) => !document.getElementById(decodeURIComponent(h.slice(1))))]; })()`);
      s.equal(found, [[], []], 'IDs used twice, and fragment links whose target is missing');
    },
  },
  {
    name: 'DateInput types, steps and moves back with Backspace in WebKit',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt('page-date-input');
      await w.focus(page, seg('month'));
      await page.keyboard.type('11042026');
      await w.key(page, 'Shift+Tab');
      await w.key(page, 'ArrowUp');
      const text = () => page.locator('[data-testid="date-input-value"]').textContent();
      const after = await text();
      await w.key(page, 'Backspace');
      await w.key(page, 'Backspace');
      w.equal([after, await text(), await w.focusedId(page)], ['2026-11-05', '', seg('month')], 'the value after typing and ArrowUp on the day, the value after Backspace, and the focus after a second Backspace');
    },
  },
  {
    name: 'DateInput press on its box that leaves before the release moves no focus and keeps a waiting digit unfinished, as upstream',
    async run(s) {
      await open(s, 'date=2026-11-02');
      await s.focus(seg('year'));
      await type(s, '2');
      const box = await s.boxOf('start');
      await s.mouseAt(box.x + 2, box.y + box.height / 2, { steps: 6, to: [box.x + box.width + 30, box.y + box.height + 40] });
      s.equal([await s.focusedId(), await s.text('date-input-value'), await s.text('date-input-changes')], [seg('year'), '2026-11-02', '0'], 'the focus, the value and the changes reported after the press is dragged off');
    },
  },
  {
    name: 'DateTimeInput is invalid by the value at the precision it shows: seconds past a max of that minute are not, and a date alone before a min that day is',
    async run(s) {
      const out = [];
      for (const config of ['granularity=minute;date=2026-11-02T14:30:45;max=2026-11-02T14:30', 'granularity=minute;date=2026-11-02;min=2026-11-02T14:30']) {
        await open(s, config);
        out.push(await s.attribute(seg('hour'), 'aria-invalid'));
        await s.tap('date-input-back');
      }
      s.equal(out, ['false', 'true'], 'aria-invalid of each value');
    },
  },
  {
    name: 'DateTimeInput paste takes an ISO date and time, and a date alone as midnight, and refuses a date with a time after a space, in the format\'s order or ISO, as upstream',
    async run(s) {
      await open(s, 'granularity=minute');
      await s.focus(seg('month'));
      const out = [];
      for (const text of ['11/02/2026 14:30', '11/02/2026', '2026-11-03T14:30', '2026-11-04 14:30']) {
        await s.scriptPaste(text);
        out.push(await s.text('date-input-value'));
      }
      s.equal(out, ['', '2026-11-02T00:00', '2026-11-03T14:30', '2026-11-03T14:30'], 'the value after each paste');
    },
  },
  {
    name: 'DateInput reads the date of a value with a time and seconds',
    async run(s) {
      await open(s, 'date=2026-11-02T14:30:15');
      s.equal([await shown(s.evaluate), await s.value(seg('day'))], ['11/02/2026', '02'], 'what the group shows, and the day');
    },
  },
];
