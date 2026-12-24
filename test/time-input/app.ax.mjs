import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./date-input-corpus.json', import.meta.url), 'utf8'));
const seg = (type) => `time-${type}`;
const shown = (evaluate) => evaluate(`[...document.querySelector('[data-testid="time"]').children].map((el) => el instanceof HTMLInputElement ? (el.value || el.placeholder) : el.textContent).join('').replace(/\\s/g, ' ')`);
const open = async (s, config) => {
  await s.forceInput('time-input-config', config);
  await s.tap('page-time-input-custom');
};
const type = async (s, text) => { for (const ch of text) await s.insertText(ch); };
const spinbuttons = (evaluate) => evaluate(`[...document.querySelectorAll('[data-testid="time"] [role="spinbutton"]')].map((el) => el.dataset.testid.slice('time-'.length))`);

export default [
  {
    name: 'DateInput and TimeInput typing, keys, focus and paste follow upstream\'s dateInput and timeInput over every sequence in the recorded corpus: segments shown, value, focus, changes reported and validity',
    async run({ tap, evaluate, equal }) {
      await tap('page-replay');
      const mismatches = [];
      for (const c of CORPUS.cases) {
        const got = await evaluate(`((reset, steps) => {
          const area = document.querySelector('[data-testid="replay-setup"]');
          for (const value of ['', reset]) {
            area.value = value;
            area.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true }));
          }
          const group = document.querySelector('[data-testid="replay"]');
          const read = () => {
            const shown = [...group.children].map((el) => el instanceof HTMLInputElement ? (el.value || el.placeholder) : el.textContent).join('').replace(/\\s/g, ' ');
            const active = document.activeElement?.dataset?.testid ?? '';
            const at = active.startsWith('replay-') && group.contains(document.activeElement) ? active.slice('replay-'.length) : '-';
            const invalid = [...group.querySelectorAll('[role="spinbutton"]')].some((el) => el.getAttribute('aria-invalid') === 'true') ? 1 : 0;
            const text = (id) => document.querySelector('[data-testid="' + id + '"]').textContent;
            return [shown, text('replay-value'), at, text('replay-changes'), text('replay-last'), invalid].join('/');
          };
          return steps.map((step) => {
            const [kind, ...rest] = step.split(' ');
            const arg = rest.join(' ');
            const target = document.activeElement;
            if (kind === 'focus') document.querySelector('[data-testid="replay-' + arg + '"]').focus();
            else if (kind === 'type') target.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: arg, bubbles: true, cancelable: true }));
            else if (kind === 'key') target.dispatchEvent(new KeyboardEvent('keydown', { key: arg, bubbles: true, cancelable: true }));
            else if (kind === 'paste') { const data = new DataTransfer(); data.setData('text/plain', arg); target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); }
            return read();
          });
        })(${JSON.stringify(c.reset)}, ${JSON.stringify(c.steps.map(([step]) => step))})`);
        const want = c.steps.map(([, answer]) => answer);
        if (JSON.stringify(got) !== JSON.stringify(want)) mismatches.push(`${c.reset} ${c.steps.map(([step]) => step).join(', ')}: ${got.join(' ')}, expected ${want.join(' ')}`);
      }
      equal(mismatches.slice(0, 4), [], `sequences that differ from upstream's, ${mismatches.length} of ${CORPUS.cases.length}`);
    },
  },
  {
    name: 'TimeInput shows hours and minutes on its clock, with seconds when asked',
    async run(s) {
      await s.tap('page-time-input-value');
      s.equal([await shown(s.evaluate), await spinbuttons(s.evaluate)], ['02:30 PM', ['hour', 'minute', 'dayPeriod']], 'a 12 hour time and its spinbuttons');
      await s.tap('time-input-back');
      await s.tap('page-time-input-24');
      s.equal([await shown(s.evaluate), await spinbuttons(s.evaluate)], ['14:30', ['hour', 'minute']], 'a 24 hour time, with no AM or PM');
      await s.tap('time-input-back');
      await s.tap('page-time-input-seconds');
      s.equal(await shown(s.evaluate), '14:30:15', 'a time with seconds');
      await s.tap('time-input-back');
      await open(s, 'time=14:30;hourCycle=12;granularity=hour');
      s.equal([await shown(s.evaluate), await spinbuttons(s.evaluate)], ['02 PM', ['hour', 'dayPeriod']], 'a time shown to the hour');
    },
  },
  {
    name: 'TimeInput follows the app\'s language: its clock, and AM or PM before the hour in Korean, which its label reaches first',
    async run(s) {
      await s.tap('page-time-input-british');
      s.equal(await shown(s.evaluate), '14:30', 'the time in British English');
      await s.tap('time-input-back');
      await s.tap('page-time-input-korean');
      s.equal([await shown(s.evaluate), await spinbuttons(s.evaluate)], ['오후 02:30', ['dayPeriod', 'hour', 'minute']], 'the time in Korean and its spinbuttons');
      await s.tap('time-label');
      s.equal(await s.focusedId(), 'time-dayPeriod', 'the segment a press on the label focuses in Korean');
    },
  },
  {
    name: 'TimeInput on a 12 hour clock keeps AM and PM apart from the hour',
    async run(s) {
      await open(s, 'time=00:30;hourCycle=12');
      s.equal([await shown(s.evaluate), await s.attribute(seg('hour'), 'aria-valuenow'), await s.attribute(seg('dayPeriod'), 'aria-valuenow')], ['12:30 AM', '12', '0'], 'half past midnight');
      await s.tap('time-input-back');
      await open(s, 'time=12:30;hourCycle=12');
      s.equal(await shown(s.evaluate), '12:30 PM', 'half past noon');
      await s.focus(seg('dayPeriod'));
      await type(s, 'a');
      s.equal(await s.text('time-input-value'), '00:30', 'the value after typing a');
    },
  },
  {
    name: 'TimeInput typing a time on a 24 hour clock moves on and reports it once',
    async run(s) {
      await open(s, 'hourCycle=24');
      await s.focus(seg('hour'));
      await type(s, '930');
      s.equal([await s.text('time-input-value'), await s.text('time-input-changes'), await s.focusedId()], ['09:30', '1', seg('minute')], 'the value, the changes reported and the focus');
    },
  },
  {
    name: 'TimeInput takes hours, minutes and AM or PM, with separators',
    async run(s) {
      await s.tap('page-time-input');
      await s.focus(seg('hour'));
      await type(s, '230p');
      s.equal([await shown(s.evaluate), await s.text('last-action')], ['02:30 PM', 'time: 14:30 (input-change)'], 'what the group shows and the last action after 230p');
      await s.focus(seg('hour'));
      await type(s, '2:45p');
      s.equal([await shown(s.evaluate), await s.text('last-action')], ['02:45 PM', 'time: 14:45 (input-change)'], 'what the group shows and the last action after 2:45p over it');
    },
  },
  {
    name: 'TimeInput Enter keeps a digit still waiting for the next',
    async run(s) {
      await open(s, 'time=09:30;hourCycle=24');
      await s.focus(seg('minute'));
      await type(s, '4');
      const waiting = await s.text('time-input-value');
      await s.keyAtPage('Enter');
      s.equal([waiting, await s.text('time-input-value')], ['09:30', '09:04'], 'the value while 4 waits, and after Enter');
    },
  },
  {
    name: 'TimeInput leaving a segment keeps a digit still waiting for the next',
    async run(s) {
      await open(s, 'time=09:30;hourCycle=24');
      await s.focus(seg('minute'));
      await type(s, '4');
      await s.keyAtPage('Tab');
      s.equal(await s.text('time-input-value'), '09:04', 'the value after Tab');
    },
  },
  {
    name: 'TimeInput arrow keys wrap minutes without moving the hour, and Page keys step by 15 minutes',
    async run(s) {
      await open(s, 'time=09:59;hourCycle=24');
      await s.focus(seg('minute'));
      await s.keyAtPage('ArrowUp');
      const up = await s.text('time-input-value');
      await s.keyAtPage('PageDown');
      s.equal([up, await s.text('time-input-value'), await s.text('last-action')], ['09:00', '09:45', 'time: 09:45 (step-key)'], 'the value after ArrowUp, after Page Down, and the last action');
      await s.focus(seg('hour'));
      await s.keyAtPage('PageUp');
      s.equal(await s.text('time-input-value'), '12:45', 'the value after Page Up on the hour');
    },
  },
  {
    name: 'TimeInput empty segment starts at its first value on ArrowUp and its last on ArrowDown',
    async run(s) {
      await open(s, 'hourCycle=24');
      await s.focus(seg('minute'));
      await s.keyAtPage('ArrowDown');
      await s.focus(seg('hour'));
      await s.keyAtPage('ArrowUp');
      s.equal([await s.value(seg('minute')), await s.value(seg('hour'))], ['59', '00'], 'the minute after ArrowDown and the hour after ArrowUp');
      await s.tap('time-input-back');
      await s.tap('page-time-input');
      await s.focus(seg('hour'));
      await s.keyAtPage('ArrowDown');
      await s.focus(seg('dayPeriod'));
      await s.keyAtPage('ArrowUp');
      s.equal([await s.value(seg('hour')), await s.value(seg('dayPeriod'))], ['12', 'AM'], 'the hour after ArrowDown and AM/PM after ArrowUp on a 12 hour clock');
    },
  },
  {
    name: 'TimeInput time before min or after max is invalid',
    async run(s) {
      await open(s, 'time=18:00;max=17:30;hourCycle=24');
      s.equal(await s.attribute(seg('hour'), 'aria-invalid'), 'true', 'aria-invalid at 18:00 with max 17:30');
      await s.focus(seg('hour'));
      await s.keyAtPage('ArrowDown');
      s.equal(await s.attribute(seg('hour'), 'aria-invalid'), 'false', 'aria-invalid at 17:00');
      await s.tap('time-input-back');
      await open(s, 'time=09:00;min=09:30:00;hourCycle=24');
      s.equal(await s.attribute(seg('minute'), 'aria-invalid'), 'true', 'aria-invalid at 09:00 with min 09:30:00');
    },
  },
  {
    name: 'TimeInput seconds wrap and step like minutes',
    async run(s) {
      await s.tap('page-time-input-seconds');
      await s.focus(seg('second'));
      await s.keyAtPage('PageUp');
      const page = await s.text('time-input-value');
      await s.keyAtPage('End');
      await s.keyAtPage('ArrowUp');
      s.equal([page, await s.text('time-input-value')], ['14:30:30', '14:30:00'], 'the value after Page Up, then End and ArrowUp');
    },
  },
  {
    name: 'TimeInput Backspace empties the minute, then moves back to the hour',
    async run(s) {
      await s.tap('page-time-input-24');
      await s.focus(seg('minute'));
      await s.rawKey('Backspace');
      await s.rawKey('Backspace');
      s.equal([await s.value(seg('minute')), await s.text('last-action'), await s.focusedId()], ['', 'time: empty (input-change)', seg('hour')], 'the minute, the last action and the focus');
    },
  },
  {
    name: 'TimeInput label focuses the hour, and Tab moves through the segments then out',
    async run(s) {
      await s.tap('page-time-input-value');
      await s.tap('time-label');
      const first = await s.focusedId();
      await s.keyAtPage('Tab');
      await s.keyAtPage('Tab');
      const third = await s.focusedId();
      await s.keyAtPage('Tab');
      s.equal([first, third, await s.focusedId()], [seg('hour'), seg('dayPeriod'), 'time-input-after'], 'the focus after the label, two Tabs and a third');
    },
  },
  {
    name: 'TimeInput whose caller turns a time down puts the segments back',
    async run(s) {
      await open(s, 'time=09:30;hourCycle=24;cancel=09:45');
      await s.focus(seg('minute'));
      await type(s, '45');
      s.equal([await shown(s.evaluate), await s.text('last-action')], ['09:30', 'time: 09:45 (input-change)'], 'what the group shows and the last action');
    },
  },
  {
    name: 'TimeInput paste of a whole time sets it',
    async run(s) {
      await open(s, 'hourCycle=24');
      await s.focus(seg('minute'));
      await s.scriptPaste('07:15');
      s.equal([await shown(s.evaluate), await s.text('last-action')], ['07:15', 'time: 07:15 (paste)'], 'what the group shows and the last action');
    },
  },
  {
    name: 'UncontrolledTimeInput keeps its own value',
    async run(s) {
      await s.tap('page-time-input-uncontrolled');
      await s.focus(seg('hour'));
      await s.keyAtPage('ArrowDown');
      s.equal([await shown(s.evaluate), await s.text('last-action')], ['08:30', 'time: 08:30 (step-key)'], 'what the group shows and the last action');
    },
  },
  {
    name: 'TimeInput exposes a group of named spinbuttons with no findings',
    async run(s) {
      await s.tap('page-time-input-value');
      const found = (await s.elements()).filter((e) => e.via === 'self' && ['group', 'spinbutton'].includes(e.role) && (e.testId?.startsWith('time') ?? false)).map((e) => `${e.role} ${e.name}`);
      s.equal(found, ['group Meeting time', 'spinbutton hour', 'spinbutton minute', 'spinbutton AM/PM'], 'the group and its spinbuttons');
      s.equal(await s.findings(), [], 'tree --ax findings');
    },
  },
  {
    name: 'TimeInput has no layout finding at the largest text size, on a 12 hour clock and with seconds',
    async run(s) {
      await s.tap('page-time-input-value');
      await s.focus(seg('minute'));
      s.equal(await s.largestText('the time input page'), [], 'largest text size findings on a 12 hour clock');
      await s.tap('time-input-back');
      await s.tap('page-time-input-seconds');
      s.equal(await s.largestText('the time input page with seconds'), [], 'largest text size findings with seconds');
    },
  },
  {
    name: 'TimeInput IDs are unique, and its page holds no fragment link without a target',
    async run(s) {
      await s.tap('page-time-input-value');
      const found = await s.evaluate(`(() => { const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); return [ids.filter((v, i) => ids.indexOf(v) < i), [...document.querySelectorAll('a[href^="#"]')].map((a) => a.hash).filter((h) => !document.getElementById(decodeURIComponent(h.slice(1))))]; })()`);
      s.equal(found, [[], []], 'IDs used twice, and fragment links whose target is missing');
    },
  },
  {
    name: 'TimeInput types a time with AM or PM and steps the minute in WebKit',
    engine: 'webkit',
    async run(w) {
      const page = await w.pageAt('page-time-input');
      await w.focus(page, seg('hour'));
      await page.keyboard.type('230p');
      const text = () => page.locator('[data-testid="time-input-value"]').textContent();
      const typed = await text();
      await w.focus(page, seg('minute'));
      await w.key(page, 'ArrowUp');
      w.equal([typed, await text()], ['14:30', '14:31'], 'the value after typing 230p, and after ArrowUp on the minute');
    },
  },
  {
    name: 'TimeInput is invalid by the time at the precision it shows, so seconds past a max of that minute are not',
    async run(s) {
      await open(s, 'time=14:30:45;max=14:30');
      s.equal([await shown(s.evaluate), await s.attribute(seg('hour'), 'aria-invalid')], ['02:30 PM', 'false'], 'what the group shows, and aria-invalid');
    },
  },
  {
    name: 'TimeInput paste takes the time of an ISO date and time, and a locale-formatted time with AM or PM',
    async run(s) {
      await open(s, 'time=09:00');
      await s.focus(seg('hour'));
      await s.scriptPaste('02:30 PM');
      const pm = await s.text('time-input-value');
      await s.scriptPaste('12:00 AM');
      const midnight = await s.text('time-input-value');
      await s.scriptPaste('13:00 PM');
      const refused = await s.text('time-input-value');
      await s.scriptPaste('2026-11-02T14:30');
      s.equal([pm, midnight, refused, await s.text('time-input-value')], ['14:30', '00:00', '00:00', '14:30'], 'the values after pasting 02:30 PM, 12:00 AM, invalid 13:00 PM, and 2026-11-02T14:30');
    },
  },
];
