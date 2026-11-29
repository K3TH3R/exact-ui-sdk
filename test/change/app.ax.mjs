import { readFileSync } from 'node:fs';

const CORPUS = JSON.parse(readFileSync(new URL('./change-corpus.json', import.meta.url), 'utf8'));
const feed = (evaluate, testId, text) => evaluate(`((el, value) => { el.value = value; el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); })(document.querySelector('[data-testid="${testId}"]'), ${JSON.stringify(text)})`);
const answers = (evaluate, prefix) => evaluate(`[...document.querySelectorAll('[data-testid^="${prefix}"]')].map((el) => el.textContent)`);
const penClick = async (evaluate, carrierCall, testId) => {
  const [x, y] = await evaluate(`(({ left, top, width, height }) => [left + width / 2, top + height / 2])(document.querySelector('[data-testid="${testId}"]').getBoundingClientRect())`);
  await carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1, pointerType: 'pen' });
  await carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1, pointerType: 'pen' });
};

export default [
  {
    name: 'Change recipe: a controlled button asks its caller for the next value with the reason and source, and shows what the caller passes back',
    async run({ tap, key, text, equal }) {
      await tap('page-change');
      await tap('mute');
      equal([await text('mute'), await text('change-heard')], ['Unmute', 'muted true press mouse'], 'the button and what its caller heard after a click');
      await key('mute', 'Enter');
      equal([await text('mute'), await text('change-heard')], ['Mute', 'muted false press keyboard'], 'the button and what its caller heard after Enter');
    },
  },
  {
    name: 'Change recipe: a caller refuses a change by keeping its value, and the component asks once, not again by itself',
    async run({ tap, wait, text, equal }) {
      await tap('page-change');
      await tap('lock');
      await tap('mute');
      equal([await text('mute'), await text('change-heard')], ['Mute', 'muted true press mouse'], 'the button and what its caller heard while locked');
      await tap('confirm');
      equal([await text('confirm'), await text('change-asks')], ['Delete', '1'], 'the confirm button and the asks after a refused press');
      await wait(5000);
      equal(await text('change-asks'), '1', 'the asks 5 s after the refused press');
    },
  },
  {
    name: 'Change recipe: a change asks with its reason, a press and a timeout told apart, and a timeout reports a programmatic source',
    async run({ tap, wait, key, text, equal }) {
      await tap('page-change');
      await tap('confirm');
      equal([await text('confirm'), await text('change-heard')], ['Press again to delete', 'armed true press mouse'], 'after the first press');
      await wait(2100);
      equal([await text('confirm'), await text('change-heard')], ['Delete', 'armed false timeout programmatic'], 'after the timeout');
      await key('confirm', 'Enter');
      await key('confirm', 'Enter');
      equal([await text('change-heard'), await text('change-deleted')], ['confirmed press keyboard', '1'], 'after two presses of Enter');
    },
  },
  {
    name: 'Change recipe: a change the caller makes in its own callback stands, a clamp, a value kept and a second key alike, and asking for the value already held asks nothing',
    async run({ tap, text, equal }) {
      await tap('page-change-counter');
      await tap('clamped-50');
      equal(await text('clamped-value'), '10', 'the clamped value after asking for 50');
      await tap('kept-50');
      equal(await text('kept-value'), '10', 'the value kept at 10 after asking for 50');
      await tap('echoed-5');
      await tap('echoed-5');
      equal([await text('echoed-value'), await text('echoed-seen')], ['5', '5'], 'the echoed value and every value its caller heard after asking for 5 twice');
      await tap('paired-5');
      equal(await text('paired-both'), '5 10', 'the value and the other key its caller set');
    },
  },
  {
    name: 'Change recipe: a change made from a change or a commit callback reports the source of the interaction behind it',
    async run({ tap, key, text, equal }) {
      await tap('page-change-counter');
      await key('stepper', 'ArrowRight');
      equal(await text('stepper-target'), '101 keyboard;keyboard;', 'the target and the source of each change made from the step and its commit');
    },
  },
  {
    name: 'Commit recipe: a drag changes the value at each move and commits once on release, with the reason, the source and what else the component gives',
    async run({ tap, boxOf, mouseAt, key, text, equal }) {
      await tap('page-change-volume');
      const box = await boxOf('dial');
      await mouseAt(box.x + 20, box.y + 12, { to: [box.x + 120, box.y + 12], steps: 5 });
      equal([await text('volume-value'), await text('volume-saved')], ['Volume 60', 'Saved 60 drag mouse outer'], 'the value and the commit after a drag');
      const [steps, commits] = (await text('volume-counts')).split(' ');
      equal([Number(steps) > 1, commits], [true, '1'], 'more than one change, and one commit');
      await key('dial', 'ArrowRight');
      equal([await text('volume-saved'), (await text('volume-counts')).split(' ')[1]], ['Saved 61 step-key keyboard outer', '2'], 'an arrow key commits as it is released');
    },
  },
  {
    name: 'Commit recipe: a step its caller refuses commits the value the caller holds, not the one asked for',
    async run({ tap, key, text, equal }) {
      await tap('page-change-volume');
      await tap('volume-hold');
      await key('dial', 'ArrowRight');
      equal([await text('volume-value'), await text('volume-saved'), await text('volume-counts')], ['Volume 0', 'Saved 0 step-key keyboard outer', '1 1'], 'the value, the commit and the counts after a refused ArrowRight');
    },
  },
  {
    name: 'Dispatch recipe: an event that isn\'t state reaches its caller with the value and the change details, and a caller that refuses it keeps its data',
    async run({ tap, key, text, equal }) {
      await tap('page-change-files');
      await tap('delete-1');
      equal([await text('files-heard'), await text('files-left')], ['notes.txt delete-press mouse', 'README.md, todo list.txt'], 'what the caller heard and the files left after deleting notes.txt with a click');
      await key('delete-0', 'Enter');
      equal([await text('files-heard'), await text('files-left')], ['README.md delete-press keyboard', 'README.md, todo list.txt'], 'the files left after the caller refused to delete the readme, asked with Enter');
    },
  },
  {
    name: 'Dispatch recipe: a pointer pressed on one row and released outside it leaves another row\'s press with nothing behind it virtual',
    async run({ tap, boxOf, carrierCall, evaluate, text, equal }) {
      await tap('page-change-files');
      const row = await boxOf('delete-0');
      const outside = await boxOf('files-heard');
      await carrierCall('Input.dispatchMouseEvent', { type: 'mousePressed', x: row.x + 4, y: row.y + 4, button: 'left', buttons: 1, clickCount: 1 });
      await carrierCall('Input.dispatchMouseEvent', { type: 'mouseMoved', x: row.x + 4, y: outside.y + 5, buttons: 1 });
      await carrierCall('Input.dispatchMouseEvent', { type: 'mouseReleased', x: row.x + 4, y: outside.y + 5, button: 'left', clickCount: 1 });
      equal(await text('files-heard'), '', 'what the caller heard after the pointer left the row before its release');
      await evaluate(`document.querySelector('[data-testid="delete-1"]').click()`);
      await evaluate(`new Promise((resolve) => requestAnimationFrame(() => resolve()))`);
      equal(await text('files-heard'), 'notes.txt delete-press virtual', 'what the caller heard from a press of another row with no pointer or key behind it');
    },
  },
  {
    name: 'Controller recipe: buttons outside a countdown start and stop it, and a read answers what it holds, through the caller\'s own state',
    async run({ tap, wait, text, equal }) {
      await tap('page-change-timer');
      await tap('timer-start');
      equal([await text('countdown'), await text('timer-reason')], ['30 seconds left', 'imperative programmatic'], 'the countdown and its reason after start(30)');
      await wait(3000);
      equal(await text('countdown'), '27 seconds left', 'the countdown 3 s later');
      await tap('timer-stop');
      await wait(2000);
      await tap('timer-read');
      equal([await text('countdown'), await text('timer-read-out')], ['Stopped at 27', 'left() is 27'], 'the countdown and a read after stop');
      await tap('timer-start-2');
      await wait(2000);
      equal([await text('countdown'), await text('timer-reason')], ['Stopped at 0', 'timeout programmatic'], 'the countdown and its reason once it runs out');
    },
  },
  {
    name: 'Source recipe: a press tells a mouse, a finger, a pen, the keyboard and a press with no pointer or key behind it apart',
    async run({ tap, touchTap, key, evaluate, carrierCall, text, equal }) {
      await tap('page-change-source');
      await tap('source-save');
      equal(await text('source-pressed'), 'mouse', 'a click');
      await key('source-save', 'Enter');
      equal(await text('source-pressed'), 'keyboard', 'Enter');
      await key('source-save', ' ');
      equal(await text('source-pressed'), 'keyboard', 'Space');
      await touchTap('source-save');
      equal(await text('source-pressed'), 'touch', 'a tap');
      await penClick(evaluate, carrierCall, 'source-save');
      await evaluate(`new Promise((resolve) => requestAnimationFrame(() => resolve()))`);
      equal(await text('source-pressed'), 'pen', 'a pen');
      await evaluate(`document.querySelector('[data-testid="source-save"]').click()`);
      await evaluate(`new Promise((resolve) => requestAnimationFrame(() => resolve()))`);
      equal(await text('source-pressed'), 'virtual', 'a press with no pointer or key behind it');
    },
  },
  {
    name: 'Source recipe: focus that arrives from the keyboard shows the hint, and focus from a pointer or from the window coming back does not',
    async run({ tap, key, prefer, wait, evaluate, text, equal }) {
      await tap('page-change-source');
      await key('source-before', 'Tab');
      equal([await evaluate(`document.activeElement?.dataset.testid`), await text('source-hint'), await text('source-now')], ['source-save', 'Press Enter to save', 'keyboard'], 'focus, the hint and the input now after Tab');
      await tap('source-before');
      await tap('source-save');
      equal([await text('source-hint'), await text('source-now')], ['', 'mouse'], 'the hint and the input now after a click');
      await key('source-save', 'Shift+Tab');
      await key('source-before', 'Tab');
      equal(await text('source-hint'), 'Press Enter to save', 'the hint after Shift+Tab and Tab back');
      await prefer({ 'has-focus': 'false' });
      await wait(20);
      await evaluate(`document.querySelector('[data-testid="source-before"]').focus()`);
      await prefer({ 'has-focus': 'true' });
      await evaluate(`document.querySelector('[data-testid="source-save"]').focus()`);
      await evaluate(`new Promise((resolve) => requestAnimationFrame(() => resolve()))`);
      equal(await text('source-hint'), '', 'the hint for focus that came back with the window');
    },
  },
  {
    name: 'Change sources answer as upstream\'s for every reason, event source and cause in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-change-corpus');
      await feed(evaluate, 'change-sources', CORPUS.sources.map((row) => row.slice(0, 3).join('\u001f')).join('\u001c'));
      const got = await answers(evaluate, 'change-source-');
      equal(got.length, CORPUS.sources.length, 'the number of answers');
      equal(CORPUS.sources.filter((row, i) => got[i] !== row[3]).map((row) => row.slice(0, 3).join(' ')), [], `reasons, event sources and causes whose source differs from upstream's, of ${CORPUS.sources.length}`);
    },
  },
  {
    name: 'isDismissal answers as upstream\'s for every reason in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-change-corpus');
      await feed(evaluate, 'change-dismissals', CORPUS.dismissals.map(([reason]) => reason).join('\u001c'));
      const got = await answers(evaluate, 'change-dismissal-');
      equal(got.length, CORPUS.dismissals.length, 'the number of answers');
      equal(CORPUS.dismissals.filter(([, want], i) => got[i] !== String(want)).map(([reason]) => reason), [], `reasons whose answer differs from upstream's, of ${CORPUS.dismissals.length}`);
    },
  },
  {
    name: 'Press sources, the input now and focus from the keyboard follow upstream\'s sourceOf and isFocusFromKeyboard over every sequence of presses, keys, pointers and window blurs in the recorded corpus',
    async run({ tap, evaluate, equal }) {
      await tap('page-change-corpus');
      await feed(evaluate, 'change-runs', CORPUS.runs.map(([steps]) => steps).join('\u001c'));
      const got = await answers(evaluate, 'change-run-');
      equal(got.length, CORPUS.runs.length, 'the number of answers');
      equal(CORPUS.runs.filter(([, want], i) => got[i] !== want).map(([steps], i) => `${steps}: ${got[i]}`), [], `sequences that differ from upstream's, of ${CORPUS.runs.length}`);
    },
  },
  {
    name: 'Change pages have no findings, and no layout finding at the largest text size',
    async run({ tap, findings, largestText, equal }) {
      for (const page of ['page-change', 'page-change-counter', 'page-change-volume', 'page-change-files', 'page-change-timer', 'page-change-source']) {
        await tap(page);
        equal(await findings(), [], `findings on ${page}`);
        equal(await largestText(page), [], `largest text size findings on ${page}`);
        await tap('page-back');
      }
    },
  },
  {
    name: 'WebKit: a press tells a click, a key and a script\'s press apart, and focus from Tab shows the hint',
    engine: 'webkit',
    async run({ pageAt, click, focus, key, scriptClick, equal }) {
      const page = await pageAt('page-change-source');
      const text = (testId) => page.locator(`[data-testid="${testId}"]`).textContent();
      await click(page, 'source-save');
      equal(await text('source-pressed'), 'mouse', 'a click');
      await key(page, 'Enter');
      equal(await text('source-pressed'), 'keyboard', 'Enter');
      await scriptClick(page, 'source-save');
      equal(await text('source-pressed'), 'virtual', 'a script\'s press');
      await focus(page, 'source-before');
      await key(page, 'Tab');
      equal(await text('source-hint'), 'Press Enter to save', 'the hint after Tab');
    },
  },
];
